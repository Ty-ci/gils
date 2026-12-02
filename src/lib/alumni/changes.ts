// What a save does to the alumni sheet: a batch of row changes. Free of server
// imports: the browser applies them optimistically with `applyChanges`, the
// server plans sheet writes from them and the demo store applies them in memory.

import {
  type AlumniData,
  blankRow,
  columnsOf,
  type Row,
  type TabName,
  tabNames,
} from '@/lib/alumni/schema'

export type Change =
  | { op: 'upsert'; tab: TabName; row: Record<string, string> }
  | { op: 'delete'; tab: TabName; id: string }

const MAX_VALUE = 20_000

/** Only the schema's own columns, every value a trimmed string - as the sheet will hold it. */
export const cleanRow = <T extends TabName>(tab: T, values: Record<string, string>): Row<T> => {
  const picked: Record<string, string> = {}
  columnsOf(tab).forEach(([key]) => {
    const value = values[key]
    picked[key] = typeof value === 'string' ? value.slice(0, MAX_VALUE) : ''
  })

  return blankRow(tab, picked as Partial<Row<T>>)
}

type AnyRow = Record<string, string> & { id: string }

/** The data after `changes`, in order - the same result the sheet will have. */
export const applyChanges = (data: AlumniData, changes: Change[]): AlumniData => {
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

  return next as unknown as AlumniData
}

// ── Checking what the browser sends ─────────────────────────────────────────

const isTab = (value: unknown): value is TabName =>
  typeof value === 'string' && tabNames.includes(value as TabName)

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= 200

const isRowValues = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length <= 60 &&
  Object.entries(value).every(
    ([key, text]) => key.length <= 100 && typeof text === 'string' && text.length <= MAX_VALUE,
  )

/** Changes as they come from the browser, checked; `null` if anything is off. */
export const toChanges = (input: unknown): Change[] | null => {
  if (!Array.isArray(input) || input.length === 0 || input.length > 500) {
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
