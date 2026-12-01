// Reads and writes the family spreadsheet (server-only). Every tab has the
// header on row 3; columns are found by header, so people can reorder and add
// their own columns — a write keeps cells of columns the site doesn't know.
//
// With `RODINA_DEMO=1` nothing touches Google: the sample family from
// `seed.json` is served from memory, edits last until the server restarts.

import 'server-only'

import { cell, columnFinder, columnLetter, normalize } from '@/lib/google-sheets/cells'
import {
  appendValues,
  batchUpdate,
  cleanEnv,
  getTabIds,
  getValues,
  updateRanges,
} from '@/lib/google-sheets/client'
import { spreadsheetId } from '@/lib/google-sheets/spreadsheet'
import {
  blankRow,
  columnsOf,
  type FamilyData,
  HEADER_ROW,
  type Row,
  type TabName,
  tabNames,
} from '@/lib/rodina/schema'
import seed from '@/lib/rodina/seed.json'

export const isDemo = (): boolean => cleanEnv(process.env.RODINA_DEMO) === '1'

const RANGE_COLS = 'A1:AZ'

// ── Demo store ───────────────────────────────────────────────────────────────

let memory: FamilyData | undefined
const demoData = (): FamilyData => {
  memory ??= Object.fromEntries(
    tabNames.map((tab) => [
      tab,
      ((seed as unknown as Record<string, Record<string, string>[]>)[tab] ?? []).map((values) =>
        blankRow(tab, values as never),
      ),
    ]),
  ) as unknown as FamilyData

  return memory
}

// ── Sheet helpers ────────────────────────────────────────────────────────────

/** Column index of each schema key in a header row (-1 when the column is missing). */
const indexesFor = <T extends TabName>(tab: T, header: string[]) => {
  const find = columnFinder(header)

  return columnsOf(tab).map(([key, title]) => {
    const wanted = normalize(title)

    return [key, find((value) => value === wanted, -1)] as const
  })
}

const parseTab = <T extends TabName>(tab: T, rows: string[][]): Row<T>[] => {
  const header = rows.at(HEADER_ROW - 1) ?? []
  const indexes = indexesFor(tab, header)

  return rows
    .slice(HEADER_ROW)
    .map((values) => {
      const row = blankRow(tab)
      indexes.forEach(([key, index]) => {
        row[key] = index === -1 ? '' : cell(values, index)
      })

      return row
    })
    .filter((row) => (row as { id: string }).id !== '')
}

/** Every tab in one API call. A missing tab reads as empty. */
export const readFamily = async (): Promise<FamilyData> => {
  if (isDemo()) {
    return structuredClone(demoData())
  }

  const id = spreadsheetId()
  const existing = await getTabIds(id)
  const present = tabNames.filter((tab) => existing.has(tab))
  const values = await getValues(
    id,
    present.map((tab) => `${tab}!${RANGE_COLS}`),
  )

  const data = Object.fromEntries(tabNames.map((tab) => [tab, []])) as unknown as Record<
    TabName,
    unknown[]
  >
  present.forEach((tab, index) => {
    data[tab] = parseTab(tab, values[index])
  })

  return data as unknown as FamilyData
}

/** Text as typed, never turned into a date or number by Sheets: a leading apostrophe. */
const asText = (value: string) => (value === '' ? '' : `'${value}`)

const readTab = async (tab: TabName) => {
  const [rows] = await getValues(spreadsheetId(), [`${tab}!${RANGE_COLS}`])
  const header = rows.at(HEADER_ROW - 1) ?? []
  if (header.length === 0) {
    throw new Error(
      `Karta „${tab}“ nemá hlavičku v riadku ${HEADER_ROW}. Spustite npm run setup:sheet.`,
    )
  }

  return { rows, header }
}

/**
 * Writes a row by its ID: overwrites the row with that ID, or appends a new
 * one. Only the schema's columns are written; others keep what they hold.
 */
export const upsertRow = async <T extends TabName>(
  tab: T,
  values: Row<T>,
): Promise<'created' | 'updated'> => {
  const rowId = (values as { id: string }).id
  if (!rowId) {
    throw new Error('Riadok nemá ID.')
  }

  if (isDemo()) {
    const list = demoData()[tab] as Row<T>[]
    const index = list.findIndex((row) => (row as { id: string }).id === rowId)
    if (index === -1) {
      list.push({ ...values })

      return 'created'
    }
    list[index] = { ...values }

    return 'updated'
  }

  const { rows, header } = await readTab(tab)
  const indexes = indexesFor(tab, header)
  const idIndex = indexes.find(([key]) => key === 'id')?.[1] ?? 0
  const at = rows.findIndex((row, index) => index >= HEADER_ROW && cell(row, idIndex) === rowId)
  const width = Math.max(header.length, ...indexes.map(([, index]) => index + 1))

  if (at === -1) {
    const line = Array.from({ length: width }, () => '')
    indexes.forEach(([key, index]) => {
      if (index !== -1) {
        line[index] = asText(values[key])
      }
    })
    await appendValues(spreadsheetId(), `${tab}!A${HEADER_ROW}:${columnLetter(width - 1)}`, [line])

    return 'created'
  }

  // Only the site's own columns are written; anything else in the row stays as it is.
  await updateRanges(
    spreadsheetId(),
    indexes
      .filter(([, index]) => index !== -1)
      .map(([key, index]) => ({
        range: `${tab}!${columnLetter(index)}${at + 1}`,
        values: [[asText(values[key])]],
      })),
  )

  return 'updated'
}

/** Removes the row with this ID, if there is one. */
export const deleteRow = async (tab: TabName, rowId: string): Promise<boolean> => {
  if (isDemo()) {
    const list = demoData()[tab] as { id: string }[]
    const index = list.findIndex((row) => row.id === rowId)
    if (index !== -1) {
      list.splice(index, 1)
    }

    return index !== -1
  }

  const { rows, header } = await readTab(tab)
  const idIndex = indexesFor(tab, header).find(([key]) => key === 'id')?.[1] ?? 0
  const at = rows.findIndex((row, index) => index >= HEADER_ROW && cell(row, idIndex) === rowId)
  if (at === -1) {
    return false
  }
  const sheetId = (await getTabIds(spreadsheetId())).get(tab)
  if (sheetId === undefined) {
    return false
  }
  await batchUpdate(spreadsheetId(), [
    {
      deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: at, endIndex: at + 1 } },
    },
  ])

  return true
}

/** A line in the `changelog` tab: `Timestamp | Route | Change | Note (manual)`. */
export const logChange = async (route: string, change: string): Promise<void> => {
  if (isDemo()) {
    return
  }
  const stamp = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Bratislava',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date())
  try {
    await appendValues(spreadsheetId(), 'changelog!A3:D', [[stamp, route, `[web] ${change}`, '']])
  } catch (error) {
    // A missing changelog tab must not lose the edit itself.
    // eslint-disable-next-line no-console
    console.error('Failed to write the changelog:', error)
  }
}

/** The last changes for the „História zmien“ list, newest first. */
export const readChangelog = async (
  limit = 30,
): Promise<{ at: string; change: string; note: string }[]> => {
  if (isDemo()) {
    return []
  }
  try {
    const [rows] = await getValues(spreadsheetId(), ['changelog!A1:D'])

    return rows
      .slice(HEADER_ROW)
      .filter((row) => cell(row, 1).startsWith('/rodina'))
      .map((row) => ({ at: cell(row, 0), change: cell(row, 2), note: cell(row, 3) }))
      .reverse()
      .slice(0, limit)
  } catch {
    return []
  }
}
