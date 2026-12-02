// Reads and writes the alumni spreadsheet (server-only). It is its own
// spreadsheet (`ALUMNI_SHEET_ID`), apart from the site's main one: the
// passwords stay in the main sheet's `keys` tab, the alumni sheet only holds
// alumni data and its own `changelog`.
//
// Same rules as the family chronicle's store (`src/lib/rodina/store.ts`):
// header on row 3, columns found by header (people may reorder them and add
// their own), writes by row ID touching only the cells that changed, one save
// at a time, a short shared cache for page loads.
//
// With `ALUMNI_DEMO=1` nothing touches Google: the sample troop from
// `seed.json` is served from memory, edits last until the server restarts.

import 'server-only'

import { applyChanges, type Change, cleanRow } from '@/lib/alumni/changes'
import {
  type AlumniData,
  blankRow,
  columnsOf,
  HEADER_ROW,
  type Row,
  type TabName,
  tabNames,
} from '@/lib/alumni/schema'
import seed from '@/lib/alumni/seed.json'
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

/** The troop's alumni spreadsheet; `ALUMNI_SHEET_ID` points elsewhere (a copy for development). */
const DEFAULT_SHEET_ID = '129cLCXPBX7DJ-dysA8Og-7VGf0zgluQaMTf9dOWdQco'

export const alumniSheetId = (): string =>
  cleanEnv(process.env.ALUMNI_SHEET_ID) || DEFAULT_SHEET_ID

export const isDemo = (): boolean => cleanEnv(process.env.ALUMNI_DEMO) === '1'

const RANGE_COLS = 'A1:AZ'

/** A change to the sheet that can't be made as asked - its message is for people. */
export class SheetError extends Error {}

// ── Demo store ───────────────────────────────────────────────────────────────

let memory: AlumniData | undefined
const demoData = (): AlumniData => {
  memory ??= Object.fromEntries(
    tabNames.map((tab) => [
      tab,
      ((seed as unknown as Record<string, Record<string, string>[]>)[tab] ?? []).map((values) =>
        blankRow(tab, values as never),
      ),
    ]),
  ) as unknown as AlumniData

  return memory
}

// ── Reading ──────────────────────────────────────────────────────────────────

export type Sheet = { data: AlumniData; raw: Map<TabName, Rows>; readAt: number }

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

const TAB_IDS_TTL_MS = 10 * 60_000
let tabIds: { at: number; ids: Promise<Map<string, number>> } | undefined

const knownTabs = (refresh = false): Promise<Map<string, number>> => {
  if (refresh || !tabIds || Date.now() - tabIds.at > TAB_IDS_TTL_MS) {
    const ids = getTabIds(alumniSheetId()).catch((error: unknown) => {
      tabIds = undefined
      throw error
    })
    tabIds = { at: Date.now(), ids }
  }

  return tabIds.ids
}

let writes = 0
let cached: { sheet: Sheet; writes: number } | undefined
let inFlight: Promise<Sheet> | undefined

const CACHE_TTL_MS = 20_000

const readOnce = async (refreshTabs: boolean): Promise<Sheet> => {
  const existing = await knownTabs(refreshTabs)
  const present = tabNames.filter((tab) => existing.has(tab))
  if (present.length === 0) {
    throw new SheetError(
      'Tabuľka alumni ešte nemá karty. Spustite node scripts/setup-alumni.mjs (a zdieľajte ju so service accountom).',
    )
  }
  const readAt = Date.now()
  const values = await getValues(
    alumniSheetId(),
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

  return { data: data as unknown as AlumniData, raw, readAt }
}

/** Every tab, now. A missing tab reads as empty. */
export const readSheet = async (): Promise<Sheet> => {
  if (isDemo()) {
    return { data: structuredClone(demoData()), raw: new Map(), readAt: Date.now() }
  }

  const writesBefore = writes
  const sheet = await readOnce(false).catch((error: unknown) => {
    if (error instanceof SheetError) {
      throw error
    }

    return readOnce(true)
  })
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
  rows: Map<string, { rowNumber: number; values: string[] }>
  appends: Map<string, string[]>
  cells: Map<number, Map<number, string>>
  removals: Set<number>
}

const planTab = (tab: TabName, rows: Rows | undefined): TabPlan => {
  const header = rows?.at(HEADER_ROW - 1) ?? []
  if (header.every((name) => name.trim() === '')) {
    throw new SheetError(
      `Karta „${tab}“ nemá hlavičku v riadku ${HEADER_ROW}. Spustite node scripts/setup-alumni.mjs`,
    )
  }
  const indexes = indexesFor(tab, header)
  const idIndex = indexes.find(([key]) => key === 'id')?.[1] ?? 0
  const existing = new Map<string, { rowNumber: number; values: string[] }>()
  ;(rows ?? []).forEach((values, position) => {
    const id = cell(values, idIndex)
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

const commit = async (plans: Map<TabName, TabPlan>) => {
  const id = alumniSheetId()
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

let queue: Promise<unknown> = Promise.resolve()

/** Applies a batch of changes, in order, and answers with the data as it is afterwards. */
export const writeChanges = (changes: Change[]): Promise<Sheet> => {
  const run = async () => {
    if (isDemo()) {
      memory = applyChanges(demoData(), changes)
    } else {
      const before = await readSheet()
      await commit(planChanges(before.raw, changes))
    }

    return readSheet()
  }
  const result = queue.then(run, run)
  queue = result.catch(() => undefined)

  return result
}

/** A line in the alumni sheet's `changelog` tab: `Timestamp | Route | Change | Note (manual)`. */
export const logChange = async (change: string): Promise<void> => {
  if (isDemo()) {
    return
  }
  const stamp = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Bratislava',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date())
  try {
    await appendValues(alumniSheetId(), 'changelog!A3:D', [
      [stamp, '/jednotka/alumni', `[web] ${change}`, ''],
    ])
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to write the alumni changelog:', error)
  }
}

/** Opens the alumni spreadsheet on a tab - for people who edit it by hand. */
export const alumniTabUrl = async (title: TabName): Promise<string> => {
  const base = `https://docs.google.com/spreadsheets/d/${alumniSheetId()}/edit`
  const gid = await knownTabs()
    .then((ids) => ids.get(title))
    .catch(() => undefined)

  return gid === undefined ? base : `${base}#gid=${gid}`
}
