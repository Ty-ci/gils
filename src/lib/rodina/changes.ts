// What a save does to the family, in terms both sides understand: a batch of
// row changes (`Change`), and what it did to each row (`RowPatch`) - the undo
// record. Free of server imports: the browser applies changes optimistically
// with `applyChanges`, the server plans sheet writes from them and the demo
// store applies them in memory.

import { spaceDottedDates } from '@/lib/rodina/fuzzyDate'
import {
  blankRow,
  columnsOf,
  type FamilyData,
  type Row,
  type TabName,
  tabNames,
} from '@/lib/rodina/schema'

export type Change =
  | { op: 'upsert'; tab: TabName; row: Record<string, string> }
  | { op: 'delete'; tab: TabName; id: string }

/** A row as {schema key: value}. */
export type RowValues = Record<string, string>

/**
 * What one save did to one row: as it was before and after (`null` = no such
 * row). Undo writes `before` back, redo `after` - each only if the row still
 * looks like the other side, so nobody's later edit is overwritten.
 */
export type RowPatch = { tab: TabName; id: string; before: RowValues | null; after: RowValues | null }

export type HistoryDirection = 'undo' | 'redo'

const MAX_VALUE = 20_000

/** Columns holding a date as typed by hand (not the ISO `from` / `to` of events). */
const HAND_TYPED_DATES = new Set(['date', 'dateText'])

/**
 * A cell as the site keeps it: hand-typed dates in any of `1.12.2000`,
 * `01.12.2000`, `1. 12. 2000` get Slovak spacing (`1. 12. 2000`). Applied on
 * save and on read, so dates typed straight into the sheet read the same.
 */
export const cleanCell = (key: string, value: string): string =>
  HAND_TYPED_DATES.has(key) ? spaceDottedDates(value) : value

/** Only the schema's own columns, every value a trimmed string - as the sheet will hold it. */
export const cleanRow = <T extends TabName>(tab: T, values: Record<string, string>): Row<T> => {
  const picked: Record<string, string> = {}
  columnsOf(tab).forEach(([key]) => {
    const value = values[key]
    picked[key] = cleanCell(key, typeof value === 'string' ? value.slice(0, MAX_VALUE) : '')
  })

  return blankRow(tab, picked as Partial<Row<T>>)
}

type AnyRow = RowValues & { id: string }

const rowsOf = (data: FamilyData, tab: TabName) => data[tab] as unknown as AnyRow[]

/** The family after `changes`, in order - the same result the sheet will have. */
export const applyChanges = (data: FamilyData, changes: Change[]): FamilyData => {
  const next = { ...data } as unknown as Record<TabName, AnyRow[]>
  changes.forEach((change) => {
    const rows = next[change.tab]
    if (change.op === 'delete') {
      next[change.tab] = rows.filter((row) => row.id !== change.id)

      return
    }
    const row = cleanRow(change.tab, change.row) as unknown as AnyRow
    const at = rows.findIndex((each) => each.id === row.id)
    next[change.tab] = at === -1 ? [...rows, row] : rows.map((each, i) => (i === at ? row : each))
  })

  return next as unknown as FamilyData
}

const findRow = (data: FamilyData, tab: TabName, id: string) =>
  rowsOf(data, tab).find((row) => row.id === id)

const sameRow = (a: RowValues, b: RowValues) =>
  Object.keys({ ...a, ...b }).every((key) => (a[key] ?? '') === (b[key] ?? ''))

/** The rows `changes` touched, as they were before and are after - the step's undo record. */
export const patchesFor = (changes: Change[], before: FamilyData, after: FamilyData): RowPatch[] => {
  const seen = new Set<string>()

  return changes.flatMap((change): RowPatch[] => {
    const id = change.op === 'delete' ? change.id : (change.row.id ?? '').trim()
    const key = `${change.tab}\u0000${id}`
    if (!id || seen.has(key)) {
      return []
    }
    seen.add(key)
    const was = findRow(before, change.tab, id) ?? null
    const is = findRow(after, change.tab, id) ?? null

    return (was && is && sameRow(was, is)) || (!was && !is)
      ? []
      : [{ tab: change.tab, id, before: was && { ...was }, after: is && { ...is } }]
  })
}

/** Whether a row no longer looks as the step left it (someone changed it since). */
export const isStale = (patch: RowPatch, direction: HistoryDirection, current: FamilyData) => {
  const expected = direction === 'undo' ? patch.after : patch.before
  const row = findRow(current, patch.tab, patch.id)

  return expected === null ? row !== undefined : !row || !sameRow(expected, row)
}

/** The changes that write one side of a step back. */
export const replayChanges = (patches: RowPatch[], direction: HistoryDirection): Change[] =>
  patches.map((patch): Change => {
    const target = direction === 'undo' ? patch.before : patch.after

    return target === null
      ? { op: 'delete', tab: patch.tab, id: patch.id }
      : { op: 'upsert', tab: patch.tab, row: target }
  })

// ── Checking what the browser sends ─────────────────────────────────────────

const isTab = (value: unknown): value is TabName =>
  typeof value === 'string' && tabNames.includes(value as TabName)

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= 200

const isRowValues = (value: unknown): value is RowValues =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length <= 60 &&
  Object.entries(value).every(
    ([key, text]) => key.length <= 100 && typeof text === 'string' && text.length <= MAX_VALUE,
  )

/** Changes as they come from the browser, checked; `null` if anything is off. */
export const toChanges = (input: unknown): Change[] | null => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 200) {
    return null
  }
  const valid = input.every((item: unknown) => {
    if (typeof item !== 'object' || item === null) {
      return false
    }
    const { op, tab, id, row } = item as Record<string, unknown>
    if (!isTab(tab)) {
      return false
    }

    return op === 'delete' ? isId(id) : op === 'upsert' && isRowValues(row) && isId(row.id)
  })

  return valid ? (input as Change[]) : null
}

/** Undo records as they come back from the browser, checked; `null` if anything is off. */
export const toPatches = (input: unknown): RowPatch[] | null => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 200) {
    return null
  }
  const valid = input.every((item: unknown) => {
    if (typeof item !== 'object' || item === null) {
      return false
    }
    const { tab, id, before, after } = item as Record<string, unknown>

    return (
      isTab(tab) &&
      isId(id) &&
      (before === null || isRowValues(before)) &&
      (after === null || isRowValues(after)) &&
      !(before === null && after === null)
    )
  })

  return valid ? (input as RowPatch[]) : null
}
