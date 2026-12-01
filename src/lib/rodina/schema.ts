// The tabs of the family spreadsheet and their columns, shared by the server
// (reading and writing the sheet), the browser (types) and
// `scripts/setup-sheet.mjs` (which creates the tabs). The single source is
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

export const tabNote = (tab: TabName): string => schema[tab].note

export type PersonRow = Row<'osoby'>
export type RelationRow = Row<'vztahy'>
export type EventRow = Row<'udalosti'>
export type PlaceRow = Row<'miesta'>
export type MediaRow = Row<'media'>
export type SourceRow = Row<'zdroje'>
export type InterviewRow = Row<'rozhovory'>
export type EntryRow = Row<'zaznamy'>
export type QuestionRow = Row<'otazky'>

/** Everything in the spreadsheet, as read in one go. */
export type FamilyData = {
  osoby: PersonRow[]
  vztahy: RelationRow[]
  udalosti: EventRow[]
  miesta: PlaceRow[]
  media: MediaRow[]
  zdroje: SourceRow[]
  rozhovory: InterviewRow[]
  zaznamy: EntryRow[]
  otazky: QuestionRow[]
}

/** An empty row of `tab` with the given values filled in. */
export const blankRow = <T extends TabName>(tab: T, values: Partial<Row<T>> = {}): Row<T> => {
  const row = {} as Row<T>
  columnsOf(tab).forEach(([key]) => {
    row[key] = (values[key] ?? '').trim()
  })

  return row
}

/** IDs in a cell are comma-separated: `p-jan, p-maria`. */
export const splitIds = (value: string): string[] =>
  value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean)

export const joinIds = (ids: string[]): string => [...new Set(ids.filter(Boolean))].join(', ')
