// The family as the pages use it: rows from the spreadsheet joined into
// people with parents, partners, children, events, places, media and sources.
// Pure and browser-safe — built once per load from `FamilyData`.

import {
  formatFuzzy,
  type FuzzyDate,
  isUncertain,
  sortYear,
  toPrecision,
  yearOf,
  yearRange,
} from '@/lib/rodina/fuzzyDate'
import {
  type EntryRow,
  type EventRow,
  type FamilyData,
  type InterviewRow,
  type MediaRow,
  type PersonRow,
  type PlaceRow,
  type QuestionRow,
  type RelationRow,
  type SourceRow,
  splitIds,
} from '@/lib/rodina/schema'

export const plain = (value: string): string =>
  value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll(/\s+/g, ' ')
    .trim()

const truthy = (value: string) => ['1', 'true', 'ano', 'yes', 'x', 'y'].includes(plain(value))

// ── Event types ──────────────────────────────────────────────────────────────

export const eventTypes = [
  'narodenie',
  'umrtie',
  'sobas',
  'byvanie',
  'studium',
  'praca',
  'stahovanie',
  'ine',
  'dejiny',
] as const
export type EventType = (typeof eventTypes)[number]

export const eventTypeInfo: Record<
  EventType,
  { label: string; sheet: string; icon: IconName; stay: boolean }
> = {
  narodenie: { label: 'Narodenie', sheet: 'narodenie', icon: 'baby', stay: false },
  umrtie: { label: 'Úmrtie', sheet: 'úmrtie', icon: 'cross', stay: false },
  sobas: { label: 'Sobáš', sheet: 'sobáš', icon: 'rings', stay: false },
  byvanie: { label: 'Bývanie', sheet: 'bývanie', icon: 'home', stay: true },
  studium: { label: 'Štúdium', sheet: 'štúdium', icon: 'school', stay: true },
  praca: { label: 'Práca', sheet: 'práca', icon: 'work', stay: true },
  stahovanie: { label: 'Sťahovanie', sheet: 'sťahovanie', icon: 'move', stay: false },
  ine: { label: 'Iné', sheet: 'iné', icon: 'book', stay: false },
  dejiny: { label: 'Dejiny', sheet: 'dejiny', icon: 'flag', stay: false },
}

export type IconName =
  | 'baby'
  | 'cross'
  | 'rings'
  | 'home'
  | 'school'
  | 'work'
  | 'move'
  | 'book'
  | 'flag'

export const toEventType = (value: string): EventType => {
  const word = plain(value)
  const found = eventTypes.find((type) => word.startsWith(type.slice(0, 4)))

  return found ?? 'ine'
}

// ── Certainty ────────────────────────────────────────────────────────────────

export type Certainty = 'iste' | 'asi' | 'neiste' | ''

export const toCertainty = (value: string): Certainty => {
  const word = plain(value)
  if (word.startsWith('ist') || word === 'overene') {
    return 'iste'
  }
  if (word.startsWith('asi') || word.startsWith('pravdepodob')) {
    return 'asi'
  }
  if (word.startsWith('neist') || word.startsWith('nevie') || word === '?') {
    return 'neiste'
  }

  return ''
}

export const certaintyLabels: Record<Exclude<Certainty, ''>, string> = {
  iste: 'isté',
  asi: 'asi',
  neiste: 'neisté',
}

// ── Model ────────────────────────────────────────────────────────────────────

export type Place = {
  id: string
  row: PlaceRow
  name: string
  lat: number | null
  lng: number | null
}

export type Source = {
  id: string
  row: SourceRow
  /** „Eva Bartošová, 12. 10. 2026“ or the description. */
  label: string
}

export type FamilyEvent = {
  id: string
  row: EventRow
  type: EventType
  people: string[]
  title: string
  date: FuzzyDate
  dateLabel: string
  year: number
  place: Place | null
  source: Source | null
  certainty: Certainty
  uncertain: boolean
  /** Other versions of the same event, when the family remembers it differently. */
  versions: FamilyEvent[]
  /** True while several versions exist and none is marked as valid. */
  conflict: boolean
  /** A version that lost to the one marked as valid. */
  superseded: boolean
}

export type MediaKind = 'foto' | 'audio' | 'video' | 'dokument'

export type Media = {
  id: string
  row: MediaRow
  kind: MediaKind
  fileId: string | null
  title: string
  people: string[]
}

export type Person = {
  id: string
  row: PersonRow
  name: string
  shortName: string
  initials: string
  living: boolean
  sex: 'm' | 'z' | ''
  branch: string
  birth: FamilyEvent | null
  death: FamilyEvent | null
  lifespan: string
  uncertain: boolean
}

export type Interview = { id: string; row: InterviewRow; narrator: Person | null }
export type Entry = { id: string; row: EntryRow }
export type Question = {
  id: string
  row: QuestionRow
  about: string[]
  open: boolean
  important: boolean
}

export type Family = {
  data: FamilyData
  people: Map<string, Person>
  peopleList: Person[]
  events: FamilyEvent[]
  eventsById: Map<string, FamilyEvent>
  places: Map<string, Place>
  sources: Map<string, Source>
  media: Media[]
  interviews: Interview[]
  entries: Entry[]
  questions: Question[]
  parents: Map<string, string[]>
  children: Map<string, string[]>
  partners: Map<string, string[]>
  relations: RelationRow[]
  branches: string[]
}

const driveIdPatterns = [/\/file\/d\/([\w-]{10,})/, /[?&]id=([\w-]{10,})/, /\/d\/([\w-]{10,})/]

/** The file id in any Google Drive link; a bare id passes through. */
export const driveFileId = (url: string): string | null => {
  const value = url.trim()
  if (/^[\w-]{20,}$/.test(value)) {
    return value
  }
  for (const pattern of driveIdPatterns) {
    const match = pattern.exec(value)
    if (match) {
      return match[1]
    }
  }

  return null
}

export const toMediaKind = (value: string): MediaKind => {
  const word = plain(value)
  if (word.startsWith('aud') || word.startsWith('nahr') || word.startsWith('zvuk')) {
    return 'audio'
  }
  if (word.startsWith('vid')) {
    return 'video'
  }
  if (word.startsWith('dok') || word.startsWith('pdf') || word.startsWith('sken')) {
    return 'dokument'
  }

  return 'foto'
}

const toSex = (value: string): Person['sex'] => {
  if (value.startsWith('m')) {
    return 'm'
  }

  return value.startsWith('z') || value.startsWith('f') ? 'z' : ''
}

const initialsOf = (given: string, surname: string) =>
  `${given.at(0) ?? ''}${surname.at(0) ?? ''}`.toUpperCase() || '?'

const push = (map: Map<string, string[]>, key: string, value: string) => {
  const list = map.get(key)
  if (list) {
    if (!list.includes(value)) {
      list.push(value)
    }
  } else {
    map.set(key, [value])
  }
}

export const buildFamily = (data: FamilyData): Family => {
  const places = new Map<string, Place>(
    data.miesta
      .filter((row) => row.id)
      .map((row) => {
        const lat = Number.parseFloat(row.lat.replace(',', '.'))
        const lng = Number.parseFloat(row.lng.replace(',', '.'))

        return [
          row.id,
          {
            id: row.id,
            row,
            name: row.name || row.municipality || row.id,
            lat: Number.isFinite(lat) ? lat : null,
            lng: Number.isFinite(lng) ? lng : null,
          },
        ]
      }),
  )

  const personNames = new Map(
    data.osoby.map((row) => [row.id, [row.givenName, row.surname].filter(Boolean).join(' ')]),
  )

  const sources = new Map<string, Source>(
    data.zdroje
      .filter((row) => row.id)
      .map((row) => {
        const narrator = personNames.get(row.narrator) || row.narrator
        const parts = [
          narrator,
          row.date ? formatFuzzy({ from: row.date, to: '', precision: 'presne' }) : '',
        ]
          .filter(Boolean)
          .join(', ')

        return [row.id, { id: row.id, row, label: parts || row.description || row.type || row.id }]
      }),
  )

  // Events, then versions grouped.
  const events: FamilyEvent[] = data.udalosti
    .filter((row) => row.id)
    .map((row) => {
      const date: FuzzyDate = {
        from: row.from,
        to: row.to,
        precision: toPrecision(row.precision),
      }
      const certainty = toCertainty(row.certainty)

      return {
        id: row.id,
        row,
        type: toEventType(row.type),
        people: splitIds(row.people),
        title: row.title,
        date,
        dateLabel: formatFuzzy(date),
        year: sortYear(date),
        place: places.get(row.place) ?? null,
        source: sources.get(row.source) ?? null,
        certainty,
        uncertain: isUncertain(date) || certainty === 'neiste',
        versions: [],
        conflict: false,
        superseded: false,
      }
    })

  const byVersion = new Map<string, FamilyEvent[]>()
  events.forEach((event) => {
    if (event.row.version) {
      const group = byVersion.get(event.row.version) ?? []
      group.push(event)
      byVersion.set(event.row.version, group)
    }
  })
  byVersion.forEach((group) => {
    if (group.length < 2) {
      return
    }
    const valid = group.find((event) => truthy(event.row.valid))
    group.forEach((event) => {
      event.versions = group.filter((other) => other !== event)
      event.conflict = !valid
      event.superseded = Boolean(valid) && valid !== event
    })
  })

  events.sort((a, b) => a.year - b.year)
  const eventsById = new Map(events.map((event) => [event.id, event]))

  const visibleEventsOf = (personId: string) =>
    events.filter((event) => !event.superseded && event.people.includes(personId))

  const peopleList: Person[] = data.osoby
    .filter((row) => row.id)
    .map((row) => {
      const own = visibleEventsOf(row.id)
      const birth = own.find((event) => event.type === 'narodenie') ?? null
      const death = own.find((event) => event.type === 'umrtie') ?? null
      const living = row.living ? truthy(row.living) : !death
      const born = birth ? formatFuzzy(birth.date, { short: true }) : '?'
      let lifespan = born
      if (death) {
        lifespan = `${born} – ${formatFuzzy(death.date, { short: true })}`
      } else if (!living) {
        lifespan = `${born} – ?`
      }
      const sex = plain(row.sex)

      return {
        id: row.id,
        row,
        name: [row.givenName, row.surname].filter(Boolean).join(' ') || row.id,
        shortName: row.givenName || row.surname || row.id,
        initials: initialsOf(row.givenName, row.surname),
        living,
        sex: toSex(sex),
        branch: row.branch,
        birth,
        death,
        lifespan: birth || death ? lifespan : '',
        uncertain: Boolean(birth?.uncertain) || Boolean(death?.uncertain),
      }
    })
    .sort((a, b) => (a.birth?.year ?? 9999) - (b.birth?.year ?? 9999))

  const people = new Map(peopleList.map((person) => [person.id, person]))

  const parents = new Map<string, string[]>()
  const children = new Map<string, string[]>()
  const partners = new Map<string, string[]>()
  data.vztahy.forEach((row) => {
    if (!people.has(row.a) || !people.has(row.b) || row.a === row.b) {
      return
    }
    const type = plain(row.type)
    if (type.startsWith('rod')) {
      push(parents, row.b, row.a)
      push(children, row.a, row.b)
    } else if (type.startsWith('part') || type.startsWith('manz') || type.startsWith('sob')) {
      push(partners, row.a, row.b)
      push(partners, row.b, row.a)
    }
  })
  // Children in order of birth.
  children.forEach((list) => {
    list.sort((a, b) => (people.get(a)?.birth?.year ?? 9999) - (people.get(b)?.birth?.year ?? 9999))
  })

  const media: Media[] = data.media
    .filter((row) => row.id)
    .map((row) => ({
      id: row.id,
      row,
      kind: toMediaKind(row.type),
      fileId: driveFileId(row.url),
      title: row.title || row.id,
      people: splitIds(row.people),
    }))

  const questions: Question[] = data.otazky
    .filter((row) => row.id && row.question)
    .map((row) => ({
      id: row.id,
      row,
      about: splitIds(row.about),
      open: !plain(row.status).startsWith('zodpoved') && !plain(row.status).startsWith('hotov'),
      important: plain(row.priority).startsWith('vysok') || plain(row.priority).startsWith('dolez'),
    }))

  const branches = [...new Set(peopleList.map((person) => person.branch).filter(Boolean))]

  return {
    data,
    people,
    peopleList,
    events,
    eventsById,
    places,
    sources,
    media,
    interviews: data.rozhovory
      .filter((row) => row.id)
      .map((row) => ({ id: row.id, row, narrator: people.get(row.narrator) ?? null }))
      .sort((a, b) => b.row.date.localeCompare(a.row.date)),
    entries: data.zaznamy.filter((row) => row.id).map((row) => ({ id: row.id, row })),
    questions,
    parents,
    children,
    partners,
    relations: data.vztahy,
    branches,
  }
}

// ── Queries ──────────────────────────────────────────────────────────────────

export const parentsOf = (family: Family, id: string) => family.parents.get(id) ?? []
export const childrenOf = (family: Family, id: string) => family.children.get(id) ?? []
export const partnersOf = (family: Family, id: string) => family.partners.get(id) ?? []

export const siblingsOf = (family: Family, id: string): string[] => {
  const result = new Set<string>()
  parentsOf(family, id).forEach((parent) =>
    childrenOf(family, parent).forEach((child) => {
      if (child !== id) {
        result.add(child)
      }
    }),
  )

  return [...result].sort(
    (a, b) =>
      (family.people.get(a)?.birth?.year ?? 9999) - (family.people.get(b)?.birth?.year ?? 9999),
  )
}

/**
 * Events of a person, oldest first, without versions that lost. Undecided
 * versions show once, as the earliest of them (it carries the others).
 */
export const eventsOf = (family: Family, id: string): FamilyEvent[] => {
  const shown = new Set<string>()

  return family.events.filter((event) => {
    if (!event.people.includes(id) || event.superseded) {
      return false
    }
    if (event.conflict && event.versions.some((version) => shown.has(version.id))) {
      return false
    }
    shown.add(event.id)

    return true
  })
}

export const mediaOf = (family: Family, id: string): Media[] =>
  family.media.filter((item) => item.people.includes(id))

export const questionsAbout = (family: Family, id: string): Question[] =>
  family.questions.filter((question) => question.about.includes(id))

/** Stays (bývanie, štúdium, práca) of a person with a place, oldest first. */
export type Stay = {
  event: FamilyEvent
  place: Place
  start: number
  end: number
}

export const staysOf = (family: Family, id: string): Stay[] => {
  const person = family.people.get(id)
  const thisYear = new Date().getFullYear() + 1
  const deathYear = person?.death ? (yearRange(person.death.date)?.end ?? thisYear) : thisYear
  const stays = eventsOf(family, id)
    .filter((event) => eventTypeInfo[event.type].stay && event.place?.lat != null)
    .map((event) => {
      const range = yearRange(event.date)

      return range && event.place
        ? { event, place: event.place, start: range.start, end: event.date.to ? range.end : NaN }
        : null
    })
    .filter((stay): stay is Stay => stay !== null)
    .sort((a, b) => a.start - b.start)

  // A stay without an end lasts until the next one starts, or until death / today.
  stays.forEach((stay, index) => {
    if (Number.isNaN(stay.end)) {
      stay.end = stays[index + 1]?.start ?? (person?.living ? thisYear : deathYear)
    }
  })

  return stays
}

/** Birth and death year, for the lifespan lanes; null when unknown. */
export const lifeYears = (person: Person): { start: number; end: number; open: boolean } | null => {
  const birth = person.birth ? yearRange(person.birth.date) : null
  if (!birth) {
    return null
  }
  const death = person.death ? yearRange(person.death.date) : null
  const now = new Date().getFullYear() + new Date().getMonth() / 12

  return {
    start: birth.mid,
    end: death ? death.mid : person.living ? now : Math.min(now, birth.mid + 80),
    open: !death,
  }
}

/** What is still missing about a person, for the gaps list. */
export const gapsOf = (family: Family, person: Person): { missing: string[]; score: number } => {
  const checks: [boolean, string][] = [
    [Boolean(person.birth?.date.from), 'dátum narodenia'],
    [Boolean(person.birth?.place), 'miesto narodenia'],
    [parentsOf(family, person.id).length > 0, 'rodičia'],
    [
      Boolean(person.row.portrait) || mediaOf(family, person.id).some((m) => m.kind === 'foto'),
      'fotka',
    ],
    [person.living || Boolean(person.death?.date.from), 'dátum úmrtia'],
    [staysOf(family, person.id).length > 0, 'kde žil(a)'],
    [eventsOf(family, person.id).some((event) => event.source), 'zdroj'],
  ]
  const missing = checks.filter(([ok]) => !ok).map(([, label]) => label)

  return { missing, score: Math.round(((checks.length - missing.length) / checks.length) * 100) }
}

/** Short label of how `other` relates to `id` (rodič, partner, dieťa, súrodenec), if directly. */
export const relationLabel = (family: Family, id: string, other: string): string | null => {
  const person = family.people.get(other)
  const female = person?.sex === 'z'
  if (parentsOf(family, id).includes(other)) {
    return female ? 'matka' : person?.sex === 'm' ? 'otec' : 'rodič'
  }
  if (childrenOf(family, id).includes(other)) {
    return female ? 'dcéra' : person?.sex === 'm' ? 'syn' : 'dieťa'
  }
  if (partnersOf(family, id).includes(other)) {
    return female ? 'manželka' : person?.sex === 'm' ? 'manžel' : 'partner'
  }
  if (siblingsOf(family, id).includes(other)) {
    return female ? 'sestra' : person?.sex === 'm' ? 'brat' : 'súrodenec'
  }

  return null
}

/** Diacritics-insensitive search over people and places. */
export const searchFamily = (family: Family, query: string) => {
  const words = plain(query).split(' ').filter(Boolean)
  if (words.length === 0) {
    return { people: [] as Person[], places: [] as Place[] }
  }
  const matches = (text: string) => {
    const haystack = plain(text)

    return words.every((word) => haystack.includes(word))
  }

  return {
    people: family.peopleList
      .filter((person) =>
        matches(
          `${person.name} ${person.row.birthSurname} ${person.row.nickname} ${person.birth ? yearOf(person.birth.date.from) : ''}`,
        ),
      )
      .slice(0, 8),
    places: [...family.places.values()]
      .filter((place) => matches(`${place.name} ${place.row.municipality}`))
      .slice(0, 5),
  }
}

/** A stable new ID: prefix + slug of the name, made unique against `taken`. */
export const newId = (prefix: string, name: string, taken: Iterable<string>): string => {
  const used = new Set(taken)
  const slug = plain(name)
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/(^-)|(-$)/g, '')
    .slice(0, 40)
  const base = slug ? `${prefix}-${slug}` : `${prefix}-${Date.now().toString(36)}`
  let candidate = base
  let index = 2
  while (used.has(candidate)) {
    candidate = `${base}-${index}`
    index += 1
  }

  return candidate
}
