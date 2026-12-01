// The one spreadsheet behind the whole site: the `keys` tab (passwords, see
// `src/lib/access/`), the family chronicle's tabs (`src/lib/rodina/schema.json`)
// and the `changelog`. Set its ID in `GOOGLE_SHEET_ID`.

import 'server-only'

import { cleanEnv, getTabIds } from '@/lib/google-sheets/client'

/** From `GOOGLE_SHEET_ID` — a copy of the sheet can be used in dev. */
export const spreadsheetId = (): string => {
  const id = cleanEnv(process.env.GOOGLE_SHEET_ID)
  if (!id) {
    throw new Error('Missing GOOGLE_SHEET_ID — the ID of the family spreadsheet.')
  }

  return id
}

/** Tab ids only change when a tab is deleted and re-created: looked up once. */
let tabIds: Promise<Map<string, number>> | undefined

/**
 * A link that opens the spreadsheet on the given tab, for people who edit it
 * by hand. Opening it still needs a Google account the sheet is shared with.
 * Without a tab id (lookup failed, tab renamed), it opens the first tab.
 */
export const tabUrl = async (title: string): Promise<string> => {
  const base = `https://docs.google.com/spreadsheets/d/${spreadsheetId()}/edit`

  tabIds ??= getTabIds(spreadsheetId()).catch((error: unknown) => {
    tabIds = undefined
    throw error
  })
  const gid = await tabIds.then((ids) => ids.get(title)).catch(() => undefined)

  return gid === undefined ? base : `${base}#gid=${gid}`
}
