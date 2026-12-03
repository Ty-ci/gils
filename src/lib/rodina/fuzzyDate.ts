// Dates as families remember them: „14. 3. 1924“, „okolo 1938“, „1945 – 1952“,
// „pred vojnou“. Stored in the sheet as two partial ISO dates (`1924-03-14`,
// `1924-03` or `1924`) plus a precision word; shown as Slovak text; placed on
// the timeline and the map as a range of decimal years.

export const precisions = ['presne', 'približne', 'medzi', 'pred', 'po', 'nevieme'] as const
export type Precision = (typeof precisions)[number]

export type FuzzyDate = { from: string; to: string; precision: Precision }

export const precisionLabels: Record<Precision, string> = {
  presne: 'Presne',
  približne: 'Približne',
  medzi: 'Medzi',
  pred: 'Pred',
  po: 'Po',
  nevieme: 'Nevieme',
}

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

/** A precision word from the sheet, typed by hand in any case and with or without accents. */
export const toPrecision = (value: string): Precision => {
  const word = plain(value)
  if (
    word.startsWith('pribl') ||
    word === '~' ||
    word.startsWith('cca') ||
    word.startsWith('asi')
  ) {
    return 'približne'
  }
  if (word.startsWith('medzi') || word.startsWith('rozsah')) {
    return 'medzi'
  }
  if (word.startsWith('pred')) {
    return 'pred'
  }
  if (word.startsWith('po')) {
    return 'po'
  }
  if (word.startsWith('nevie') || word === '?') {
    return 'nevieme'
  }

  return 'presne'
}

const pad = (value: number) => String(value).padStart(2, '0')

const validPart = (year: number, month?: number, day?: number): string | null => {
  if (!Number.isInteger(year) || year < 1000 || year > 2200) {
    return null
  }
  if (month === undefined) {
    return String(year)
  }
  if (month < 1 || month > 12) {
    return null
  }
  if (day === undefined) {
    return `${year}-${pad(month)}`
  }
  if (day < 1 || day > 31) {
    return null
  }

  return `${year}-${pad(month)}-${pad(day)}`
}

/**
 * One date as typed — `1924`, `3/1924`, `3. 1924`, `14. 3. 1924`, `14.3.1924`,
 * `1924-03-14` — to a partial ISO date. `''` stays `''`; anything else that
 * can't be read is `null`.
 */
export const parsePartial = (text: string): string | null => {
  const value = text.trim()
  if (value === '') {
    return ''
  }

  let match = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(value)
  if (match) {
    return validPart(
      Number(match[1]),
      match[2] ? Number(match[2]) : undefined,
      match[3] ? Number(match[3]) : undefined,
    )
  }

  match = /^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})$/.exec(value)
  if (match) {
    return validPart(Number(match[3]), Number(match[2]), Number(match[1]))
  }

  match = /^(\d{1,2})\s*[./]\s*(\d{4})$/.exec(value)
  if (match) {
    return validPart(Number(match[2]), Number(match[1]))
  }

  return null
}

/**
 * Dates typed as `14.03.1924` (or with stray spaces, `14 .3 .1924`) written
 * the Slovak way, `14. 03. 1924`, wherever they appear in the text: the
 * digits are kept as typed, only the spacing changes.
 */
export const spaceDottedDates = (text: string): string =>
  text.replaceAll(/(?<!\d)(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})(?!\d)/g, '$1. $2. $3')

/**
 * A whole date as someone says it: „~1924“, „cca 1924“, „1938 – 1942“,
 * „pred 1950“, „po 1950“, „50. roky“, „1950s“, „?“. `null` when unreadable.
 */
export const parseHuman = (text: string): FuzzyDate | null => {
  const value = plain(text).replaceAll('–', '-').replaceAll('—', '-')
  if (value === '') {
    return { from: '', to: '', precision: 'presne' }
  }
  if (value === '?' || value.startsWith('nevie')) {
    return { from: '', to: '', precision: 'nevieme' }
  }

  const decade = /^(\d{2,4})\.?\s*(?:roky|rokov|s)$/.exec(value)
  if (decade) {
    let start = Number(decade[1])
    if (start < 100) {
      start += 1900
    }

    return { from: String(start), to: String(start + 9), precision: 'medzi' }
  }

  const prefixed = /^(~|cca\.?|okolo|asi|priblizne|pred|po)\s*(.+)$/.exec(value)
  if (prefixed) {
    const date = parsePartial(prefixed[2])
    if (!date) {
      return null
    }

    return { from: date, to: '', precision: toPrecision(prefixed[1]) }
  }

  const range = /^(.+?)\s*-\s*(\d.*)$/.exec(value)
  if (range && !/^\d{4}-\d{1,2}(-\d{1,2})?$/.test(value)) {
    const from = parsePartial(range[1])
    const to = parsePartial(range[2])
    if (!from || !to) {
      return null
    }

    return { from, to, precision: 'medzi' }
  }

  const date = parsePartial(value)

  return date === null ? null : { from: date, to: '', precision: 'presne' }
}

/** `1924-03-14` → `14. 3. 1924`, `1924-03` → `3/1924`, `1924` → `1924`. */
export const formatPartial = (value: string): string => {
  const [year, month, day] = value.split('-')
  if (!year) {
    return ''
  }
  if (day) {
    return `${Number(day)}. ${Number(month)}. ${year}`
  }
  if (month) {
    return `${Number(month)}/${year}`
  }

  return year
}

/** A FuzzyDate as text: „~1938“, „1938 – 1942“, „pred 1950“, „od 1952“. */
export const formatFuzzy = (date: FuzzyDate, { short = false } = {}): string => {
  const shown = (value: string) => (short ? value.slice(0, 4) : formatPartial(value))
  const from = shown(date.from)
  const to = shown(date.to)

  switch (date.precision) {
    case 'nevieme':
      return from ? `? ${from}` : '?'
    case 'približne':
      return to ? `~${from} – ${to}` : `~${from}`
    case 'pred':
      return `pred ${from}`
    case 'po':
      return `po ${from}`
    default:
      if (from && to) {
        return `${from} – ${to}`
      }

      return from
  }
}

/** The text a person would type to get this date back through `parseHuman`. */
export const toHumanText = (date: FuzzyDate): string => {
  const from = formatPartial(date.from)
  const to = formatPartial(date.to)
  switch (date.precision) {
    case 'nevieme':
      return '?'
    case 'približne':
      return from ? `~${from}` : ''
    case 'pred':
      return `pred ${from}`
    case 'po':
      return `po ${from}`
    default:
      return to ? `${from} – ${to}` : from
  }
}

/** A partial date as a decimal year: start of the period it names. */
const decimalStart = (value: string): number | null => {
  const [year, month, day] = value.split('-').map(Number)
  if (!year) {
    return null
  }

  return year + ((month ?? 1) - 1) / 12 + ((day ?? 1) - 1) / 365
}

/** A partial date as a decimal year: end of the period it names. */
const decimalEnd = (value: string): number | null => {
  const [year, month, day] = value.split('-').map(Number)
  if (!year) {
    return null
  }
  if (day) {
    return year + (month - 1) / 12 + day / 365
  }
  if (month) {
    return year + month / 12
  }

  return year + 1
}

/** How many years „približne“ / „pred“ / „po“ reach when no second date is given. */
const SLACK = 3

/**
 * The span of years a date may mean, for sorting and placing it. `null` when
 * the date is unknown.
 */
export const yearRange = (date: FuzzyDate): { start: number; end: number; mid: number } | null => {
  const start = decimalStart(date.from)
  if (start === null) {
    return null
  }
  const endOfFrom = decimalEnd(date.from) ?? start
  const explicitEnd = date.to ? decimalEnd(date.to) : null

  let range: [number, number]
  switch (date.precision) {
    case 'približne':
      range = [start - SLACK, explicitEnd ?? endOfFrom + SLACK]
      break
    case 'pred':
      range = [start - SLACK * 3, start]
      break
    case 'po':
      range = [endOfFrom, endOfFrom + SLACK * 3]
      break
    default:
      range = [start, explicitEnd ?? endOfFrom]
  }

  return { start: range[0], end: range[1], mid: (range[0] + range[1]) / 2 }
}

/** The year a date is shown at on a single-point scale (its middle). */
export const sortYear = (date: FuzzyDate): number =>
  yearRange(date)?.mid ?? Number.POSITIVE_INFINITY

export const isUncertain = (date: FuzzyDate): boolean =>
  date.precision !== 'presne' && date.precision !== 'medzi'

/** First four digits of a partial date as a number, if any. */
export const yearOf = (value: string): number | null => {
  const year = Number(value.slice(0, 4))

  return Number.isFinite(year) && year > 0 ? year : null
}
