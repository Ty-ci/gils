// Reads and writes the family spreadsheet (server-only). Every tab has the
// header on row 3; columns are found by header, so people can reorder and add
// their own columns — a write keeps cells of columns the site doesn't know.
//
// A page load is one read of every tab; loads may take a read up to
// `CACHE_TTL_MS` old from this server's memory, so several people opening the
// chronicle at once cost one read. Any write on this server drops it.
//
// A save is one fresh read, every change of the batch planned from it and
// written in as few calls as possible (one for changed cells, one per tab for
// new rows, one for deleted rows), and one more read - which gives the page
// its new data and the undo record at once. Saves on this server run one at a
// time, so row numbers are current when they are written.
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
  type Rows,
  updateRanges,
} from '@/lib/google-sheets/client'
import { spreadsheetId } from '@/lib/google-sheets/spreadsheet'
import { applyChanges, type Change, cleanCell, cleanRow } from '@/lib/rodina/changes'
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

/** A change to the sheet that can't be made as asked - its message is for people. */
export class SheetError extends Error {}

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

// ── Reading ──────────────────────────────────────────────────────────────────

/** The family as read, the raw rows it came from (for row numbers), and when. */
export type Sheet = { data: FamilyData; raw: Map<TabName, Rows>; readAt: number }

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
        row[key] = index === -1 ? '' : cleanCell(key, cell(values, index))
      })

      return row
    })
    .filter((row) => (row as { id: string }).id !== '')
}

/** Tab title → id. Tabs only appear when someone runs the setup script: looked up now and then. */
const TAB_IDS_TTL_MS = 10 * 60_000
let tabIds: { at: number; ids: Promise<Map<string, number>> } | undefined

const knownTabs = (refresh = false): Promise<Map<string, number>> => {
  if (refresh || !tabIds || Date.now() - tabIds.at > TAB_IDS_TTL_MS) {
    const ids = getTabIds(spreadsheetId()).catch((error: unknown) => {
      tabIds = undefined
      throw error
    })
    tabIds = { at: Date.now(), ids }
  }

  return tabIds.ids
}

/** Bumped by every write of the family's tabs, so a cached read knows it is out of date. */
let writes = 0

let cached: { sheet: Sheet; writes: number } | undefined
let inFlight: Promise<Sheet> | undefined

const CACHE_TTL_MS = 20_000

const readOnce = async (refreshTabs: boolean): Promise<Sheet> => {
  const existing = await knownTabs(refreshTabs)
  const present = tabNames.filter((tab) => existing.has(tab))
  const readAt = Date.now()
  const values = await getValues(
    spreadsheetId(),
    present.map((tab) => `${tab}!${RANGE_COLS}`),
  )

  const raw = new Map<TabName, Rows>()
  const data = Object.fromEntries(tabNames.map((tab) => [tab, []])) as unknown as Record<
    TabName,
    unknown[]
  >
  present.forEach((tab, index) => {
    raw.set(tab, values[index])
    data[tab] = parseTab(tab, values[index])
  })

  return { data: data as unknown as FamilyData, raw, readAt }
}

/** Every tab, now. A missing tab reads as empty. */
export const readSheet = async (): Promise<Sheet> => {
  if (isDemo()) {
    return { data: structuredClone(demoData()), raw: new Map(), readAt: Date.now() }
  }

  const writesBefore = writes
  // A tab deleted since the ids were looked up fails the read: look them up again once.
  const sheet = await readOnce(false).catch(() => readOnce(true))
  // A write that happened while reading may or may not be in it - then don't keep it.
  if (writes === writesBefore) {
    cached = { sheet, writes }
  }

  return sheet
}

/** For page loads: the copy in memory if it is recent and nothing was written since, else a fresh read. */
export const cachedSheet = (): Promise<Sheet> => {
  if (
    !isDemo() &&
    cached &&
    cached.writes === writes &&
    Date.now() - cached.sheet.readAt < CACHE_TTL_MS
  ) {
    return Promise.resolve(cached.sheet)
  }
  // Several loads at the same moment share one read.
  inFlight ??= readSheet().finally(() => {
    inFlight = undefined
  })

  return inFlight
}

// ── Writing ──────────────────────────────────────────────────────────────────

/** Text as typed, never turned into a date or number by Sheets: a leading apostrophe. */
const asText = (value: string) => (value === '' ? '' : `'${value}`)

type TabPlan = {
  indexes: (readonly [string, number])[]
  width: number
  /** Existing rows by ID: their 1-based row number and cells as read. */
  rows: Map<string, { rowNumber: number; values: string[] }>
  /** New rows by ID, in the order they were added. */
  appends: Map<string, string[]>
  /** Cells to write: row number → column index → value. */
  cells: Map<number, Map<number, string>>
  removals: Set<number>
}

const planTab = (tab: TabName, rows: Rows | undefined): TabPlan => {
  const header = rows?.at(HEADER_ROW - 1) ?? []
  if (header.every((name) => name.trim() === '')) {
    throw new SheetError(
      `Karta „${tab}“ nemá hlavičku v riadku ${HEADER_ROW}. Spustite npm run setup:sheet`,
    )
  }
  const indexes = indexesFor(tab, header)
  const idIndex = indexes.find(([key]) => key === 'id')?.[1] ?? 0
  const existing = new Map<string, { rowNumber: number; values: string[] }>()
  ;(rows ?? []).forEach((values, position) => {
    const id = cell(values, idIndex)
    // The first row with an ID wins, as when the family is read.
    if (position >= HEADER_ROW && id !== '' && !existing.has(id)) {
      existing.set(id, { rowNumber: position + 1, values })
    }
  })

  return {
    indexes,
    width: Math.max(header.length, ...indexes.map(([, index]) => index + 1)),
    rows: existing,
    appends: new Map(),
    cells: new Map(),
    removals: new Set(),
  }
}

/** Every change of the batch, in order, as cell writes, new rows and deleted rows. */
const planChanges = (raw: Map<TabName, Rows>, changes: Change[]) => {
  const plans = new Map<TabName, TabPlan>()
  const planOf = (tab: TabName) => {
    let plan = plans.get(tab)
    if (!plan) {
      plan = planTab(tab, raw.get(tab))
      plans.set(tab, plan)
    }

    return plan
  }

  changes.forEach((change) => {
    const plan = planOf(change.tab)
    if (change.op === 'delete') {
      if (!plan.appends.delete(change.id)) {
        const row = plan.rows.get(change.id)
        if (row) {
          plan.removals.add(row.rowNumber)
          plan.cells.delete(row.rowNumber)
          plan.rows.delete(change.id)
        }
      }

      return
    }

    const values = cleanRow(change.tab, change.row) as Record<string, string>
    const existing = plan.rows.get(values.id)
    if (existing) {
      // Only the cells that differ; columns the site doesn't know keep what they hold.
      const cells = plan.cells.get(existing.rowNumber) ?? new Map<number, string>()
      plan.indexes.forEach(([key, index]) => {
        if (index !== -1 && cell(existing.values, index) !== values[key]) {
          cells.set(index, values[key])
        } else if (index !== -1) {
          cells.delete(index)
        }
      })
      plan.cells.set(existing.rowNumber, cells)
    } else {
      const line = Array.from({ length: plan.width }, () => '')
      plan.indexes.forEach(([key, index]) => {
        if (index !== -1) {
          line[index] = asText(values[key])
        }
      })
      plan.appends.set(values.id, line)
    }
  })

  return plans
}

/** Writes a plan: changed cells, then new rows, then deletions bottom-up (so no row shifts under another). */
const commit = async (plans: Map<TabName, TabPlan>) => {
  const id = spreadsheetId()
  const cellWrites = [...plans].flatMap(([tab, plan]) =>
    [...plan.cells].flatMap(([rowNumber, cells]) =>
      [...cells].map(([index, value]) => ({
        range: `${tab}!${columnLetter(index)}${rowNumber}`,
        values: [[asText(value)]],
      })),
    ),
  )
  const appends = [...plans].filter(([, plan]) => plan.appends.size > 0)
  const removals = [...plans].filter(([, plan]) => plan.removals.size > 0)
  if (cellWrites.length + appends.length + removals.length === 0) {
    return
  }

  writes += 1
  if (cellWrites.length > 0) {
    await updateRanges(id, cellWrites)
  }
  await Promise.all(
    appends.map(([tab, plan]) =>
      appendValues(id, `${tab}!A${HEADER_ROW}:${columnLetter(plan.width - 1)}`, [
        ...plan.appends.values(),
      ]),
    ),
  )
  if (removals.length > 0) {
    const ids = await knownTabs()
    await batchUpdate(
      id,
      removals.flatMap(([tab, plan]) => {
        const sheetId = ids.get(tab)
        if (sheetId === undefined) {
          throw new SheetError(`Karta „${tab}“ v tabuľke chýba.`)
        }

        return [...plan.removals]
          .sort((a, b) => b - a)
          .map((rowNumber) => ({
            deleteDimension: {
              range: { sheetId, dimension: 'ROWS', startIndex: rowNumber - 1, endIndex: rowNumber },
            },
          }))
      }),
    )
  }
  writes += 1
}

/** Saves on this server, one at a time. */
let queue: Promise<unknown> = Promise.resolve()

/**
 * Applies a batch of changes, in order, and answers with the family before and
 * after. `check` sees the family right before writing and may refuse with a
 * message (undo does, when someone changed the rows since).
 */
export const writeChanges = (
  changes: Change[],
  check?: (current: FamilyData) => string | null,
): Promise<{ before: Sheet; after: Sheet }> => {
  const run = async () => {
    const before = await readSheet()
    const problem = check?.(before.data)
    if (problem) {
      throw new SheetError(problem)
    }
    if (isDemo()) {
      memory = applyChanges(demoData(), changes)
    } else {
      await commit(planChanges(before.raw, changes))
    }

    return { before, after: await readSheet() }
  }
  const result = queue.then(run, run)
  queue = result.catch(() => undefined)

  return result
}

// ── Changelog ────────────────────────────────────────────────────────────────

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
