'use server'

// Server actions of the family chronicle. Every one checks a password: the
// view key (`rodina-view`) to read, the edit key (`rodina-edit`) to write.
// The browser never gets data it hasn't proven it may see.

import { cookies } from 'next/headers'

import { hasAccess } from '@/lib/access/check'
import { tabUrl } from '@/lib/google-sheets/spreadsheet'
import {
  type Change,
  type HistoryDirection,
  isStale,
  patchesFor,
  replayChanges,
  type RowPatch,
  toChanges,
  toPatches,
} from '@/lib/rodina/changes'
import { DriveError, inspectFile, MEDIA_COOKIE } from '@/lib/rodina/drive'
import { driveFileId } from '@/lib/rodina/graph'
import type { FamilyData } from '@/lib/rodina/schema'
import {
  cachedSheet,
  isDemo,
  logChange,
  readChangelog,
  readSheet,
  SheetError,
  writeChanges,
} from '@/lib/rodina/store'

export type { Change } from '@/lib/rodina/changes'

const FAILURE_DELAY_MS = 800

const deny = async () => {
  await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS))
}

export type LoadResult =
  | {
      ok: true
      data: FamilyData
      demo: boolean
      /** When the data was read from the sheet (ms since epoch); it may come from a short cache. */
      readAt: number
      /** Whether the edit password sent along still allows changes. */
      canEdit: boolean
      /** Opens the spreadsheet - only for those who may edit. */
      sheetUrl: string
    }
  | { ok: false; reason: 'access' | 'sheet'; message?: string }

/**
 * Lets `<img>` / `<audio>` load files from `/rodina/media/…`: they can't send
 * a header, so the view password goes into an httpOnly cookie once it's
 * verified. Set only when it changes - setting a cookie refreshes the route.
 */
const authorizeMedia = async (password: string) => {
  const jar = await cookies()
  if (jar.get(MEDIA_COOKIE)?.value === password) {
    return
  }
  jar.set(MEDIA_COOKIE, password, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/rodina',
    maxAge: 60 * 60 * 24 * 30,
  })
}

/**
 * The whole family, for anyone holding the view password; with the stored
 * edit password too, says whether it still allows changes - one round trip
 * settles both. `fresh` skips the server's short cache (the reload button,
 * after a failed save).
 */
export const loadFamily = async (
  password: string,
  editPassword?: string,
  fresh?: boolean,
): Promise<LoadResult> => {
  if (!(await hasAccess('rodina-view', password))) {
    await deny()

    return { ok: false, reason: 'access' }
  }
  try {
    const [sheet, canEdit] = await Promise.all([
      fresh === true ? readSheet() : cachedSheet(),
      typeof editPassword === 'string' && editPassword !== ''
        ? hasAccess('rodina-edit', editPassword)
        : false,
      authorizeMedia(password),
    ])
    const sheetUrl = canEdit && !isDemo() ? await tabUrl('osoby').catch(() => '') : ''

    return { ok: true, data: sheet.data, demo: isDemo(), readAt: sheet.readAt, canEdit, sheetUrl }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to read the family sheet:', error)

    return {
      ok: false,
      reason: 'sheet',
      message: error instanceof Error ? error.message : undefined,
    }
  }
}

export type SaveResult =
  | {
      ok: true
      data: FamilyData
      readAt: number
      /** What the save did to the sheet's rows - for undo. Absent when nothing changed. */
      undo?: RowPatch[]
    }
  | {
      ok: false
      message: string
      /** The edit password doesn't allow changes (any more). */
      denied?: boolean
      /** Undo / redo: the rows changed since - the step can't be taken any more. */
      stale?: boolean
    }

const editDenied: SaveResult = {
  ok: false,
  message: 'Heslo na úpravy nesedí. Zadajte ho znova.',
  denied: true,
}

const failed = (error: unknown): SaveResult => {
  if (error instanceof SheetError) {
    return { ok: false, message: error.message }
  }
  // eslint-disable-next-line no-console
  console.error('Failed to save changes:', error)

  return {
    ok: false,
    message:
      error instanceof Error
        ? `Zmeny sa nepodarilo uložiť: ${error.message}.`
        : 'Zmeny sa nepodarilo uložiť.',
  }
}

/**
 * Writes a batch of changes in order, logs them and returns the family as it
 * is now, with the undo record. `summary` is the one-line changelog entry
 * („Mária Kováčová: …“).
 */
export const saveChanges = async (
  editPassword: string,
  changes: Change[],
  summary: string,
): Promise<SaveResult> => {
  if (!(await hasAccess('rodina-edit', editPassword))) {
    await deny()

    return editDenied
  }
  const checked = toChanges(changes)
  if (!checked) {
    return { ok: false, message: 'Nie je čo uložiť.' }
  }

  try {
    const { before, after } = await writeChanges(checked)
    await logChange('/rodina', typeof summary === 'string' ? summary.slice(0, 400) : '')
    const undo = patchesFor(checked, before.data, after.data)

    return { ok: true, data: after.data, readAt: after.readAt, undo: undo.length ? undo : undefined }
  } catch (error) {
    return failed(error)
  }
}

/**
 * Takes a recorded step back (`undo`) or again (`redo`) - only if its rows
 * still look as the step left them, so nobody's later change is overwritten.
 */
export const applyHistory = async (
  editPassword: string,
  patches: RowPatch[],
  direction: HistoryDirection,
  label: string,
): Promise<SaveResult> => {
  if (!(await hasAccess('rodina-edit', editPassword))) {
    await deny()

    return editDenied
  }
  const checked = toPatches(patches)
  if (!checked || (direction !== 'undo' && direction !== 'redo')) {
    return { ok: false, message: 'Tento krok sa nedá vrátiť.', stale: true }
  }

  const stale =
    'Tieto údaje medzitým niekto zmenil – vrátením by sa prepísala novšia zmena. Upravte to ručne.'
  try {
    const { after } = await writeChanges(replayChanges(checked, direction), (current) =>
      checked.some((patch) => isStale(patch, direction, current)) ? stale : null,
    )
    await logChange(
      '/rodina',
      `${direction === 'undo' ? 'Späť' : 'Znova'}: ${typeof label === 'string' ? label.slice(0, 380) : ''}`,
    )

    return { ok: true, data: after.data, readAt: after.readAt }
  } catch (error) {
    if (error instanceof SheetError && error.message === stale) {
      return { ok: false, message: stale, stale: true }
    }

    return failed(error)
  }
}

export type DriveCheck =
  | { ok: true; id: string; name: string; kind: string; date: string; mimeType: string }
  | { ok: false; message: string }

/** Reads a pasted Drive link: is it a file the service account can see, and what is it? */
export const checkDriveLink = async (editPassword: string, url: string): Promise<DriveCheck> => {
  if (!(await hasAccess('rodina-edit', editPassword))) {
    await deny()

    return { ok: false, message: 'Heslo na úpravy nesedí.' }
  }
  const id = driveFileId(url)
  if (!id) {
    return { ok: false, message: 'Toto nevyzerá ako odkaz na súbor v Google Drive.' }
  }
  if (isDemo()) {
    return { ok: true, id, name: 'súbor (ukážkový režim)', kind: 'foto', date: '', mimeType: '' }
  }
  try {
    const info = await inspectFile(id)

    return {
      ok: true,
      id,
      name: info.name,
      kind: info.kind,
      date: info.date,
      mimeType: info.mimeType,
    }
  } catch (error) {
    if (error instanceof DriveError && (error.status === 404 || error.status === 403)) {
      return {
        ok: false,
        message:
          'Súbor nie je zdieľaný so service accountom. V Drive ho (alebo celý priečinok) zdieľajte s e-mailom service accountu.',
      }
    }

    return { ok: false, message: 'Drive teraz neodpovedá. Skúste to o chvíľu.' }
  }
}

export type PlaceHit = {
  name: string
  municipality: string
  country: string
  lat: string
  lng: string
  label: string
}

let lastNominatim = 0

/** Place candidates from OpenStreetMap's Nominatim (max. 1 request a second, as its policy asks). */
export const searchPlaces = async (editPassword: string, query: string): Promise<PlaceHit[]> => {
  if (!(await hasAccess('rodina-edit', editPassword)) || query.trim().length < 2) {
    return []
  }
  const wait = lastNominatim + 1100 - Date.now()
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  lastNominatim = Date.now()

  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query.trim())
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('limit', '6')
  url.searchParams.set('accept-language', 'sk')
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': 'rodinna-kronika/1.0 (private family history site)' },
      cache: 'no-store',
    })
    if (!response.ok) {
      return []
    }
    const results = (await response.json()) as {
      lat: string
      lon: string
      name?: string
      display_name: string
      address?: {
        city?: string
        town?: string
        village?: string
        municipality?: string
        country?: string
      }
    }[]

    return results.map((result) => {
      const town =
        result.address?.city ??
        result.address?.town ??
        result.address?.village ??
        result.address?.municipality ??
        ''

      return {
        name: result.name || town || result.display_name.split(',')[0],
        municipality: town,
        country: result.address?.country ?? '',
        lat: Number(result.lat).toFixed(5),
        lng: Number(result.lon).toFixed(5),
        label: result.display_name,
      }
    })
  } catch {
    return []
  }
}

/** Recent changes to the chronicle (website and hand edits), newest first. */
export const loadHistory = async (password: string) => {
  if (!(await hasAccess('rodina-view', password))) {
    return []
  }

  return readChangelog()
}
