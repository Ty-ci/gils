'use server'

// Server actions of the alumni CRM. Every one checks a password: the route's
// view key (`alumni-view`) to read, its edit key (`alumni-edit`) to write -
// see `src/lib/navigation.ts`. The browser never gets data it hasn't proven
// it may see; contacts of ~600 people stay behind the view key.

import { hasAccess } from '@/lib/access/check'
import { type Change, toChanges } from '@/lib/alumni/changes'
import type { AlumniData } from '@/lib/alumni/schema'
import {
  alumniTabUrl,
  cachedSheet,
  isDemo,
  logChange,
  readSheet,
  SheetError,
  writeChanges,
} from '@/lib/alumni/store'
import { accessFor, editAccessFor } from '@/lib/navigation'

export type { Change } from '@/lib/alumni/changes'

const ROUTE = '/jednotka/alumni'
const FAILURE_DELAY_MS = 800

const deny = () => new Promise((resolve) => setTimeout(resolve, FAILURE_DELAY_MS))

const canView = (password: string) => hasAccess(accessFor(ROUTE), password)
const canEdit = (password: string) => hasAccess(editAccessFor(ROUTE), password)

export type LoadResult =
  | {
      ok: true
      data: AlumniData
      demo: boolean
      readAt: number
      canEdit: boolean
      /** Opens the spreadsheet - only for those who may edit. */
      sheetUrl: string
    }
  | { ok: false; reason: 'access' | 'sheet'; message?: string }

/**
 * Everything in the alumni sheet, for anyone holding the view password; with
 * the stored edit password too, says whether it still allows changes. `fresh`
 * skips the server's short cache.
 */
export const loadAlumni = async (
  password: string,
  editPassword?: string,
  fresh?: boolean,
): Promise<LoadResult> => {
  if (!(await canView(password))) {
    await deny()

    return { ok: false, reason: 'access' }
  }
  try {
    const [sheet, mayEdit] = await Promise.all([
      fresh === true ? readSheet() : cachedSheet(),
      typeof editPassword === 'string' && editPassword !== '' ? canEdit(editPassword) : false,
    ])
    const sheetUrl = mayEdit && !isDemo() ? await alumniTabUrl('alumni').catch(() => '') : ''

    return { ok: true, data: sheet.data, demo: isDemo(), readAt: sheet.readAt, canEdit: mayEdit, sheetUrl }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to read the alumni sheet:', error)

    return {
      ok: false,
      reason: 'sheet',
      message: error instanceof Error ? error.message : undefined,
    }
  }
}

export type SaveResult =
  | { ok: true; data: AlumniData; readAt: number }
  | { ok: false; message: string; denied?: boolean }

/** Writes a batch of changes in order, logs them and returns the data as it is now. */
export const saveChanges = async (
  editPassword: string,
  changes: Change[],
  summary: string,
): Promise<SaveResult> => {
  if (!(await canEdit(editPassword))) {
    await deny()

    return { ok: false, message: 'Heslo na úpravy nesedí. Zadajte ho znova.', denied: true }
  }
  const checked = toChanges(changes)
  if (!checked) {
    return { ok: false, message: 'Nie je čo uložiť.' }
  }

  try {
    const after = await writeChanges(checked)
    await logChange(typeof summary === 'string' ? summary.slice(0, 400) : '')

    return { ok: true, data: after.data, readAt: after.readAt }
  } catch (error) {
    if (error instanceof SheetError) {
      return { ok: false, message: error.message }
    }
    // eslint-disable-next-line no-console
    console.error('Failed to save alumni changes:', error)

    return {
      ok: false,
      message:
        error instanceof Error
          ? `Zmeny sa nepodarilo uložiť: ${error.message}.`
          : 'Zmeny sa nepodarilo uložiť.',
    }
  }
}
