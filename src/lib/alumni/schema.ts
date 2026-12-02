// The tabs of the alumni spreadsheet and their columns, shared by the server
// (reading and writing the sheet), the browser (types) and
// `scripts/setup-alumni.mjs` (which creates the tabs). The single source is
// `schema.json`; this file only adds types.
//
// Every tab: rows 1–2 are instructions, row 3 is the header, data from row 4.
// Columns are found by their header, so people can reorder them in the sheet.

import schema from './schema.json'

export const HEADER_ROW = 3

export type TabName = keyof typeof schema

export const tabNames = Object.keys(schema) as TabName[]

type ColumnsOf<T extends TabName> = (typeof schema)[T]['columns'][number][0]

/** One row of a tab, every cell a trimmed string ('' when empty). */
export type Row<T extends TabName> = Record<ColumnsOf<T>, string>

export const columnsOf = <T extends TabName>(tab: T) =>
  schema[tab].columns as unknown as [ColumnsOf<T>, string][]

export type AlumnusRow = Row<'alumni'>
export type UnitRow = Row<'jednotky'>
export type MembershipRow = Row<'clenstvo'>
export type RoleRow = Row<'funkcie'>
export type CircleRow = Row<'kruhy'>
export type CircleMemberRow = Row<'kruhy_clenovia'>
export type OutreachRow = Row<'oslovenia'>
export type ContactRow = Row<'kontakty'>

/** Everything in the spreadsheet, as read in one go. */
export type AlumniData = {
  alumni: AlumnusRow[]
  jednotky: UnitRow[]
  clenstvo: MembershipRow[]
  funkcie: RoleRow[]
  kruhy: CircleRow[]
  kruhy_clenovia: CircleMemberRow[]
  oslovenia: OutreachRow[]
  kontakty: ContactRow[]
}

/** An empty row of `tab` with the given values filled in. */
export const blankRow = <T extends TabName>(tab: T, values: Partial<Row<T>> = {}): Row<T> => {
  const row = {} as Row<T>
  columnsOf(tab).forEach(([key]) => {
    row[key] = (values[key] ?? '').trim()
  })

  return row
}

/** Lists in a cell are comma-separated: `a-kuko, a-kapor` or `statika, vodičák C`. */
export const splitList = (value: string): string[] =>
  value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean)

export const joinList = (items: string[]): string => [...new Set(items.filter(Boolean))].join(', ')

/** A new row ID: a readable prefix and a short random tail. */
export const newId = (prefix: string, label = ''): string => {
  const slug = label
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-)|(-$)/g, '')
    .slice(0, 20)
  // Uniqueness, not secrecy: a short random tail so two people adding rows don't collide.
  const tail = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 4)

  return [prefix, slug, tail].filter(Boolean).join('-')
}
