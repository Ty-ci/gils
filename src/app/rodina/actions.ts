'use server'

// Server actions of the family chronicle. Every one checks a password: the
// view key (`rodina-view`) to read, the edit key (`rodina-edit`) to write.
// The browser never gets data it hasn't proven it may see.

import { cookies } from 'next/headers'

import { hasAccess } from '@/lib/access/check'
import { DriveError, inspectFile, MEDIA_COOKIE } from '@/lib/rodina/drive'
import { driveFileId } from '@/lib/rodina/graph'
import {
  blankRow,
  columnsOf,
  type FamilyData,
  type Row,
  type TabName,
  tabNames,
} from '@/lib/rodina/schema'
import {
  deleteRow,
  isDemo,
  logChange,
  readChangelog,
  readFamily,
  upsertRow,
} from '@/lib/rodina/store'

const FAILURE_DELAY_MS = 800

const deny = async () => {
  await new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS))
}

export type LoadResult =
  | { ok: true; data: FamilyData; demo: boolean }
  | { ok: false; reason: 'access' | 'sheet'; message?: string }

/** The whole family, for anyone holding the view password. */
export const loadFamily = async (password: string): Promise<LoadResult> => {
  if (!(await hasAccess('rodina-view', password))) {
    await deny()

    return { ok: false, reason: 'access' }
  }
  try {
    return { ok: true, data: await readFamily(), demo: isDemo() }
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

/**
 * Lets `<img>` / `<audio>` load files from `/rodina/media/…`: they can't send
 * a header, so the view password goes into an httpOnly cookie once it's verified.
 */
export const authorizeMedia = async (password: string): Promise<boolean> => {
  if (!(await hasAccess('rodina-view', password))) {
    return false
  }
  const jar = await cookies()
  jar.set(MEDIA_COOKIE, password, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/rodina',
    maxAge: 60 * 60 * 24 * 30,
  })

  return true
}

export type Change =
  | { op: 'upsert'; tab: TabName; row: Record<string, string> }
  | { op: 'delete'; tab: TabName; id: string }

export type SaveResult = { ok: true; data: FamilyData } | { ok: false; message: string }

/** Only the schema's own columns, every value a trimmed string. */
const cleanRow = <T extends TabName>(tab: T, values: Record<string, string>): Row<T> => {
  const picked: Record<string, string> = {}
  columnsOf(tab).forEach(([key]) => {
    const value = values[key]
    picked[key] = typeof value === 'string' ? value.slice(0, 20_000) : ''
  })

  return blankRow(tab, picked as Partial<Row<T>>)
}

/**
 * Writes a batch of changes in order, logs them and returns the family as it
 * is now. `summary` is the one-line changelog entry („Mária Kováčová: …“).
 */
export const saveChanges = async (
  editPassword: string,
  changes: Change[],
  summary: string,
): Promise<SaveResult> => {
  if (!(await hasAccess('rodina-edit', editPassword))) {
    await deny()

    return { ok: false, message: 'Heslo na úpravy nesedí. Zadajte ho znova.' }
  }
  if (!Array.isArray(changes) || changes.length === 0 || changes.length > 200) {
    return { ok: false, message: 'Nie je čo uložiť.' }
  }

  try {
    // One after another, in order: a new place must exist before the event that names it.
    await changes.reduce(async (previous, change) => {
      await previous
      if (!tabNames.includes(change.tab)) {
        throw new Error(`Neznáma karta ${change.tab}`)
      }
      if (change.op === 'delete') {
        await deleteRow(change.tab, change.id)
      } else {
        await upsertRow(change.tab, cleanRow(change.tab, change.row))
      }
    }, Promise.resolve())
    await logChange('/rodina', summary.slice(0, 400))

    return { ok: true, data: await readFamily() }
  } catch (error) {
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
