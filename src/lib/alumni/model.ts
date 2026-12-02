// The troop's alumni as the pages use them: rows from the spreadsheet joined
// into people with their scouting path, roles (with who handed over to whom),
// circles, contacts and outreaches. Everything that can be derived is derived
// here, never typed twice in the sheet: lineage lanes, who led whom, a year's
// leadership, spojka reliability and the reach plan. Pure and browser-safe.

import {
  type AlumniData,
  type AlumnusRow,
  type CircleRow,
  type ContactRow,
  type OutreachRow,
  splitList,
  type UnitRow,
} from '@/lib/alumni/schema'

export const plain = (value: string): string =>
  value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll(/\s+/g, ' ')
    .trim()

const truthy = (value: string) => ['1', 'true', 'ano', 'yes', 'x', 'y'].includes(plain(value))

// ── Time ─────────────────────────────────────────────────────────────────────

const today = () => new Date()

/** The current moment as a fractional year (2026.92). */
export const nowYear = (): number => {
  const date = today()

  return date.getFullYear() + date.getMonth() / 12
}

/** `2003`, `2003-09`, `2003-09-14` → 2003, 2003.67, … ; '' → null. */
export const parseYear = (value: string): number | null => {
  const match = /^(\d{4})(?:-(\d{1,2}))?/.exec(value.trim())
  if (!match) {
    return null
  }
  const month = match[2] ? Math.min(12, Math.max(1, Number(match[2]))) : 1

  return Number(match[1]) + (month - 1) / 12
}

export type Interval = { from: number; to: number; open: boolean }

/** `from`–`to` as numbers; an empty end is still going (now). Null without a start. */
const interval = (from: string, to: string): Interval | null => {
  const start = parseYear(from)
  if (start === null) {
    return null
  }
  const end = parseYear(to)
  const open = end === null

  return { from: start, to: Math.max(start, end ?? nowYear()), open }
}

export const overlaps = (a: Interval, b: Interval) => a.from < b.to + 0.01 && b.from < a.to + 0.01

const shortYear = (year: number) => `'${String(Math.floor(year)).slice(2)}`

/** `1997 – 2011`, `od 2019` */
export const formatInterval = (span: Interval, short = false): string => {
  const fmt = (year: number) => (short ? shortYear(year) : String(Math.floor(year)))
  if (span.open) {
    return `od ${fmt(span.from)}`
  }
  const from = Math.floor(span.from)
  const to = Math.floor(span.to)

  return from === to ? fmt(from) : `${fmt(span.from)}–${fmt(span.to)}`
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'máj', 'jún', 'júl', 'aug', 'sep', 'okt', 'nov', 'dec']

/** `2026-09-14` → `14. 9. 2026`, `2026-09` → `sep 2026`, `2026` → `2026`. */
export const formatDate = (value: string, style: 'long' | 'month' = 'long'): string => {
  const match = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(value.trim())
  if (!match) {
    return value
  }
  const [, year, month, day] = match
  if (month && (style === 'month' || !day)) {
    return `${MONTHS[Number(month) - 1] ?? month} ${year}`
  }
  if (month && day) {
    return `${Number(day)}. ${Number(month)}. ${year}`
  }

  return year
}

export const isoToday = (): string => {
  const date = today()
  const pad = (n: number) => String(n).padStart(2, '0')

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Days from an ISO date until today (large when unknown). */
const daysAgo = (value: string): number => {
  const time = Date.parse(value.length === 7 ? `${value}-01` : value.length === 4 ? `${value}-01-01` : value)

  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : (today().getTime() - time) / 86_400_000
}

// ── Vocabulary ───────────────────────────────────────────────────────────────

export const statuses = ['aktívny', 'občas', 'spiaci', 'nedohľadateľný'] as const
export type Status = (typeof statuses)[number]

const statusOf = (value: string): Status | null =>
  statuses.find((status) => plain(status) === plain(value)) ?? null

export const contactStates = [
  'napísané',
  'preposlal',
  'odpovedal',
  'príde',
  'nemôže',
  'stretnutie',
  'telefonát',
] as const
export type ContactState = (typeof contactStates)[number]

const stateOf = (value: string): ContactState | null =>
  contactStates.find((state) => plain(state) === plain(value)) ?? null

/** States that mean the person actually answered or showed up. */
const RESPONSES: ContactState[] = ['odpovedal', 'príde', 'nemôže', 'stretnutie', 'telefonát']
export const isResponse = (state: ContactState | null) => state !== null && RESPONSES.includes(state)

export const circleKinds = ['družina', 'vedenie', 'roveri', 'záujem', 'lokalita', 'iný'] as const

export const consentStates = ['čaká', 'áno', 'nie'] as const

// ── Types ────────────────────────────────────────────────────────────────────

export type Unit = {
  id: string
  row: UnitRow
  name: string
  kind: 'zbor' | 'oddiel' | 'družina'
  parent: Unit | null
  /** The oddiel this unit belongs to (itself for an oddiel), null for the zbor. */
  oddiel: Unit | null
  color: string
  order: number
}

/** Someone holding a role: a person from the alumni tab, or just a name. */
export type Holder = { personId: string | null; label: string }

export type RoleHeld = {
  id: string
  /** The lane (unit + role) this bar sits in. */
  laneKey: string
  role: string
  unit: Unit | null
  span: Interval
  holder: Holder
  before: Holder | null
  after: Holder | null
}

export type Membership = { id: string; unit: Unit | null; span: Interval; note: string }

export type Contact = {
  id: string
  row: ContactRow
  personId: string
  date: string
  state: ContactState | null
  stateLabel: string
  outreachId: string
  viaId: string
  note: string
}

export type Person = {
  id: string
  row: AlumnusRow
  nick: string
  name: string
  /** The prezývka if there is one, else the name. */
  display: string
  initials: string
  born: string
  city: string
  /** `Bratislava` for `Bratislava – Petržalka`. */
  baseCity: string
  abroad: boolean
  skills: string[]
  status: Status
  /** The status was written in the sheet, not derived from contacts. */
  statusSet: boolean
  consent: string
  memberships: Membership[]
  roles: RoleHeld[]
  span: Interval | null
  leads: Interval[]
  mainUnit: Unit | null
  circles: { circle: Circle; spojka: boolean }[]
  isSpojka: boolean
  contacts: Contact[]
  lastContact: Contact | null
  /** No contact in two years (and still reachable). */
  neglected: boolean
  hasContact: boolean
  /** How often this person passed outreaches on: forwarded / asked as spojka. */
  relay: { asked: number; forwarded: number }
  search: string
}

export type Circle = {
  id: string
  row: CircleRow
  name: string
  kind: string
  years: string
  description: string
  members: { person: Person; spojka: boolean; linkId: string }[]
  spojky: Person[]
  lastOutreach: string
}

export type Lane = {
  key: string
  label: string
  role: string
  unit: Unit | null
  level: 'zbor' | 'oddiel' | 'družina'
  bars: RoleHeld[]
}

export type LaneGroup = { unit: Unit | null; label: string; color: string; lanes: Lane[] }

export type SpojkaTrack = {
  person: Person
  /** 0 not yet written, 1 written, 2 forwarded, 3 answers came through them. */
  stage: number
  responses: number
  lastNote: string
}

export type Outreach = {
  id: string
  row: OutreachRow
  name: string
  date: string
  message: string
  audience: string
  /** Who the outreach was meant for; empty = everyone with a contact. */
  audienceIds: string[]
  status: string
  spojky: SpojkaTrack[]
  responses: Contact[]
  coming: number
}

export type Alumni = {
  people: Person[]
  byId: Map<string, Person>
  units: Unit[]
  unitById: Map<string, Unit>
  circles: Circle[]
  circleById: Map<string, Circle>
  groups: LaneGroup[]
  outreaches: Outreach[]
  outreachById: Map<string, Outreach>
  allSkills: { skill: string; count: number }[]
  cities: { city: string; count: number }[]
  firstYear: number
  lastYear: number
}

// ── Building ─────────────────────────────────────────────────────────────────

const PALETTE = ['#2F4A3A', '#B5562A', '#3D6A8C', '#8C7A2E', '#6B4C7A', '#4E6E5D']
export const ZBOR_COLOR = '#23251F'

const unitKind = (value: string): Unit['kind'] => {
  const kind = plain(value)
  if (kind === 'zbor') {
    return 'zbor'
  }

  return kind === 'druzina' ? 'družina' : 'oddiel'
}

const buildUnits = (rows: UnitRow[]): Unit[] => {
  const units: Unit[] = rows.map((row, index) => ({
    id: row.id,
    row,
    name: row.name || row.id,
    kind: unitKind(row.kind),
    parent: null,
    oddiel: null,
    color: '',
    order: Number.parseFloat(row.order) || index + 1,
  }))
  const byId = new Map(units.map((unit) => [unit.id, unit]))
  units.forEach((unit) => {
    unit.parent = byId.get(unit.row.parent) ?? null
  })
  let paletteAt = 0
  units
    .filter((unit) => unit.kind === 'oddiel')
    .sort((a, b) => a.order - b.order)
    .forEach((unit) => {
      unit.oddiel = unit
      unit.color = /^#[0-9a-f]{6}$/i.test(unit.row.color)
        ? unit.row.color
        : PALETTE[paletteAt++ % PALETTE.length]
    })
  units.forEach((unit) => {
    if (unit.kind === 'družina') {
      unit.oddiel = unit.parent?.kind === 'oddiel' ? unit.parent : null
      unit.color = unit.oddiel?.color ?? ZBOR_COLOR
    } else if (unit.kind === 'zbor') {
      unit.color = ZBOR_COLOR
    }
  })

  return units.sort((a, b) => a.order - b.order)
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const initialsOf = (first: string, last: string, nick: string) => {
  const letters = [first, last].filter(Boolean).map((part) => part.charAt(0))

  return (letters.length ? letters.join('') : nick.slice(0, 2)).toUpperCase()
}

const holderLabel = (holder: Holder, byId: Map<string, Person>) =>
  (holder.personId && byId.get(holder.personId)?.display) || holder.label

export const buildAlumni = (data: AlumniData): Alumni => {
  const units = buildUnits(data.jednotky)
  const unitById = new Map(units.map((unit) => [unit.id, unit]))

  // People, first without anything joined.
  const people: Person[] = data.alumni.map((row) => {
    const name = [row.firstName, row.lastName].filter(Boolean).join(' ')
    const city = row.city
    const country = row.country.trim()
    const abroad = country !== '' && !['slovensko', 'sk', 'slovakia'].includes(plain(country))

    return {
      id: row.id,
      row,
      nick: row.nick,
      name,
      display: row.nick || name || row.id,
      initials: initialsOf(row.firstName, row.lastName, row.nick || row.id),
      born: row.born,
      city: abroad && city && !city.includes(country) ? `${city} (${country})` : city,
      baseCity: abroad ? 'zahraničie' : city.split(/\s[–-]\s/)[0].trim(),
      abroad,
      skills: splitList(row.skills),
      status: 'spiaci',
      statusSet: false,
      consent: row.consent || 'čaká',
      memberships: [],
      roles: [],
      span: null,
      leads: [],
      mainUnit: null,
      circles: [],
      isSpojka: false,
      contacts: [],
      lastContact: null,
      neglected: false,
      hasContact: row.phone !== '' || row.email !== '',
      relay: { asked: 0, forwarded: 0 },
      search: '',
    }
  })
  const byId = new Map(people.map((person) => [person.id, person]))

  // Memberships.
  data.clenstvo.forEach((row) => {
    const person = byId.get(row.person)
    const span = interval(row.from, row.to)
    if (person && span) {
      person.memberships.push({
        id: row.id,
        unit: unitById.get(row.unit) ?? null,
        span,
        note: row.note,
      })
    }
  })

  // Roles, in lanes per (unit, role); successors follow from the order.
  const laneMap = new Map<string, Lane>()
  data.funkcie.forEach((row) => {
    const span = interval(row.from, row.to)
    if (!span || !row.role) {
      return
    }
    const unit = unitById.get(row.unit) ?? null
    const holder: Holder = byId.has(row.person)
      ? { personId: row.person, label: row.person }
      : { personId: null, label: row.person || '?' }
    const role = row.role.trim().toLowerCase()
    const key = `${unit?.id ?? ''}\u0000${plain(role)}`
    let lane = laneMap.get(key)
    if (!lane) {
      const level = unit?.kind ?? 'zbor'
      lane = {
        key,
        role,
        unit,
        level,
        label:
          level === 'družina' && unit ? `${capitalize(role)} · ${unit.name}` : capitalize(role),
        bars: [],
      }
      laneMap.set(key, lane)
    }
    lane.bars.push({ id: row.id, laneKey: key, role, unit, span, holder, before: null, after: null })
  })
  laneMap.forEach((lane) => {
    lane.bars.sort((a, b) => a.span.from - b.span.from)
    lane.bars.forEach((bar, index) => {
      bar.before = lane.bars[index - 1]?.holder ?? null
      bar.after = lane.bars[index + 1]?.holder ?? null
      if (bar.holder.personId) {
        byId.get(bar.holder.personId)?.roles.push(bar)
      }
    })
  })

  // Lane groups: the zbor, then each oddiel with its own roles and its družiny.
  const lanes = [...laneMap.values()]
  const roleRank = (role: string) => {
    const r = plain(role)
    if (r.startsWith('vodca') || r.startsWith('vodkyna')) {
      return 0
    }

    return r.startsWith('zastup') ? 1 : 2
  }
  const sortLanes = (list: Lane[]) =>
    [...list].sort(
      (a, b) =>
        (a.unit?.kind === 'družina' ? 1 : 0) - (b.unit?.kind === 'družina' ? 1 : 0) ||
        (a.unit?.order ?? 0) - (b.unit?.order ?? 0) ||
        roleRank(a.role) - roleRank(b.role) ||
        a.label.localeCompare(b.label, 'sk'),
    )
  const groups: LaneGroup[] = []
  const zborLanes = lanes.filter((lane) => !lane.unit?.oddiel)
  if (zborLanes.length) {
    groups.push({
      unit: units.find((unit) => unit.kind === 'zbor') ?? null,
      label: units.find((unit) => unit.kind === 'zbor')?.name ?? 'Zbor',
      color: ZBOR_COLOR,
      lanes: sortLanes(zborLanes),
    })
  }
  units
    .filter((unit) => unit.kind === 'oddiel')
    .forEach((oddiel) => {
      const own = lanes.filter((lane) => lane.unit?.oddiel === oddiel)
      if (own.length) {
        groups.push({ unit: oddiel, label: oddiel.name, color: oddiel.color, lanes: sortLanes(own) })
      }
    })

  // Contacts.
  const contacts: Contact[] = data.kontakty
    .filter((row) => byId.has(row.person))
    .map((row) => ({
      id: row.id,
      row,
      personId: row.person,
      date: row.date,
      state: stateOf(row.state),
      stateLabel: row.state,
      outreachId: row.outreach,
      viaId: row.via,
      note: row.note,
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
  contacts.forEach((contact) => byId.get(contact.personId)?.contacts.push(contact))

  // Circles.
  const circles: Circle[] = data.kruhy.map((row) => ({
    id: row.id,
    row,
    name: row.name || row.id,
    kind: row.kind,
    years: row.years,
    description: row.description,
    members: [],
    spojky: [],
    lastOutreach: '',
  }))
  const circleById = new Map(circles.map((circle) => [circle.id, circle]))
  data.kruhy_clenovia.forEach((row) => {
    const circle = circleById.get(row.circle)
    const person = byId.get(row.person)
    if (!circle || !person || circle.members.some((member) => member.person === person)) {
      return
    }
    const spojka = truthy(row.spojka)
    circle.members.push({ person, spojka, linkId: row.id })
    person.circles.push({ circle, spojka })
    if (spojka) {
      circle.spojky.push(person)
      person.isSpojka = true
    }
  })

  // Outreaches and how each spojka passed them on.
  const outreaches: Outreach[] = data.oslovenia
    .map((row) => {
      const own = contacts.filter((contact) => contact.outreachId === row.id)
      const responses = own.filter((contact) => isResponse(contact.state))
      const spojky = splitList(row.spojky)
        .map((id) => byId.get(id))
        .filter((person): person is Person => Boolean(person))
        .map((person): SpojkaTrack => {
          const theirs = own.filter((contact) => contact.personId === person.id)
          const through = responses.filter((contact) => contact.viaId === person.id).length
          let stage = theirs.length > 0 ? 1 : 0
          if (theirs.some((contact) => contact.state === 'preposlal')) {
            stage = 2
          }
          if (through > 0) {
            stage = 3
          }
          person.relay.asked += 1
          if (stage >= 2) {
            person.relay.forwarded += 1
          }

          return { person, stage, responses: through, lastNote: theirs[0]?.note ?? '' }
        })

      return {
        id: row.id,
        row,
        name: row.name || row.id,
        date: row.date,
        message: row.message,
        audience: row.audience,
        audienceIds: splitList(row.audienceIds),
        status: row.status || 'beží',
        spojky,
        responses,
        coming: responses.filter((contact) => contact.state === 'príde').length,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
  const outreachById = new Map(outreaches.map((outreach) => [outreach.id, outreach]))
  outreaches.forEach((outreach) => {
    const reached = new Set(outreach.spojky.map((track) => track.person.id))
    circles.forEach((circle) => {
      if (!circle.lastOutreach && circle.spojky.some((person) => reached.has(person.id))) {
        circle.lastOutreach = outreach.date
      }
    })
  })

  // Per person: span, leads, main unit, status, search text.
  people.forEach((person) => {
    const spans = [...person.memberships.map((m) => m.span), ...person.roles.map((r) => r.span)]
    if (spans.length) {
      person.span = {
        from: Math.min(...spans.map((span) => span.from)),
        to: Math.max(...spans.map((span) => span.to)),
        open: spans.some((span) => span.open),
      }
    }
    person.leads = person.roles.map((role) => role.span).sort((a, b) => a.from - b.from)
    const time = new Map<Unit, number>()
    person.memberships.forEach((membership) => {
      const oddiel = membership.unit?.oddiel
      if (oddiel) {
        time.set(oddiel, (time.get(oddiel) ?? 0) + membership.span.to - membership.span.from + 0.1)
      }
    })
    person.roles.forEach((role) => {
      const oddiel = role.unit?.oddiel
      if (oddiel) {
        time.set(oddiel, (time.get(oddiel) ?? 0) + role.span.to - role.span.from + 0.1)
      }
    })
    person.mainUnit = [...time].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null

    person.lastContact = person.contacts[0] ?? null
    const lastAnswer = person.contacts.find(
      (contact) => isResponse(contact.state) || contact.state === 'preposlal',
    )
    const written = statusOf(person.row.status)
    if (written) {
      person.status = written
      person.statusSet = true
    } else if (!person.hasContact) {
      person.status = 'nedohľadateľný'
    } else if (lastAnswer && daysAgo(lastAnswer.date) < 2 * 365) {
      person.status = 'aktívny'
    } else if (lastAnswer && daysAgo(lastAnswer.date) < 5 * 365) {
      person.status = 'občas'
    } else {
      person.status = 'spiaci'
    }
    person.neglected =
      person.status !== 'nedohľadateľný' &&
      (!person.lastContact || daysAgo(person.lastContact.date) > 2 * 365)
    person.search = plain(
      [
        person.nick,
        person.name,
        person.city,
        person.row.country,
        person.row.profession,
        person.row.employer,
        person.row.skills,
        person.row.note,
      ].join(' '),
    )
  })

  const skillCount = new Map<string, number>()
  const cityCount = new Map<string, number>()
  people.forEach((person) => {
    person.skills.forEach((skill) => skillCount.set(skill, (skillCount.get(skill) ?? 0) + 1))
    if (person.baseCity) {
      cityCount.set(person.baseCity, (cityCount.get(person.baseCity) ?? 0) + 1)
    }
  })
  const allSpans = people.flatMap((person) => (person.span ? [person.span] : []))
  const laneSpans = lanes.flatMap((lane) => lane.bars.map((bar) => bar.span))
  const firstYear = Math.floor(
    Math.min(nowYear() - 10, ...allSpans.map((s) => s.from), ...laneSpans.map((s) => s.from)),
  )

  return {
    people,
    byId,
    units,
    unitById,
    circles,
    circleById,
    groups,
    outreaches,
    outreachById,
    allSkills: [...skillCount]
      .map(([skill, count]) => ({ skill, count }))
      .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill, 'sk')),
    cities: [...cityCount]
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count),
    firstYear,
    lastYear: Math.ceil(nowYear()),
  }
}

// ── Questions the pages ask ─────────────────────────────────────────────────

export const holderName = (alumni: Alumni, holder: Holder | null): string =>
  holder ? holderLabel(holder, alumni.byId) : ''

/** People whose time in the troop covers `year`. */
export const inTroopIn = (alumni: Alumni, year: number): Person[] =>
  alumni.people.filter(
    (person) => person.span && person.span.from <= year + 0.99 && person.span.to >= year,
  )

/** Who held each role in `year`: one line per lane that had someone. */
export const leadershipIn = (alumni: Alumni, year: number) =>
  alumni.groups.flatMap((group) =>
    group.lanes.flatMap((lane) => {
      const bar = lane.bars.find((each) => each.span.from <= year + 0.5 && each.span.to > year + 0.5)

      return bar ? [{ lane, bar }] : []
    }),
  )

/** Who led `person`: radcovia of their družiny and vodcovia of their oddiely, while they were there. */
export const ledBy = (alumni: Alumni, person: Person): Holder[] => {
  const seen = new Set<string>()
  const result: Holder[] = []
  person.memberships.forEach((membership) => {
    alumni.groups.forEach((group) =>
      group.lanes.forEach((lane) => {
        const relevant =
          lane.unit === membership.unit ||
          (lane.unit?.kind === 'oddiel' &&
            lane.unit === membership.unit?.oddiel &&
            plain(lane.role).startsWith('vod'))
        if (!relevant) {
          return
        }
        lane.bars
          .filter((bar) => overlaps(bar.span, membership.span) && bar.holder.personId !== person.id)
          .forEach((bar) => {
            const key = bar.holder.personId ?? bar.holder.label
            if (!seen.has(key)) {
              seen.add(key)
              result.push(bar.holder)
            }
          })
      }),
    )
  })

  return result
}

/** Whom `person` led as radca/radkyňa: the members of their družina while they led it. */
export const ledPeople = (alumni: Alumni, person: Person): Person[] => {
  const led = new Set<Person>()
  person.roles
    .filter((role) => role.unit?.kind === 'družina')
    .forEach((role) => {
      alumni.people.forEach((other) => {
        if (
          other !== person &&
          other.memberships.some(
            (membership) => membership.unit === role.unit && overlaps(membership.span, role.span),
          )
        ) {
          led.add(other)
        }
      })
    })

  return [...led]
}

/** `5/6` - how reliably a spojka passed outreaches on; empty before the first one. */
export const relayLabel = (person: Person) =>
  person.relay.asked > 0 ? `${person.relay.forwarded}/${person.relay.asked}` : ''

/** A member of a circle without a spojka who answers most: a good candidate. */
export const suggestSpojka = (circle: Circle): Person | null => {
  const scored = circle.members
    .map(({ person }) => ({
      person,
      score:
        person.contacts.filter(
          (contact) =>
            (isResponse(contact.state) || contact.state === 'preposlal') &&
            daysAgo(contact.date) < 3 * 365,
        ).length * 2 +
        (person.status === 'aktívny' ? 1 : 0) +
        (person.hasContact ? 0.5 : -5),
    }))
    .sort((a, b) => b.score - a.score)

  return scored[0] && scored[0].score > 0 ? scored[0].person : null
}

export type ReachStep = { spojka: Person; gain: number; circles: Circle[] }

export type ReachPlan = {
  audience: Person[]
  steps: ReachStep[]
  covered: Set<string>
  /** Reachable in the audience, but through no chosen spojka. */
  direct: Person[]
  /** The best spojka left out because they'd add too few: shown as „radšej priamo“. */
  next: ReachStep | null
  minGain: number
}

/**
 * The fewest spojky that reach most of `audience` (greedy set cover): each
 * step takes the spojka who adds the most people not yet covered, and the
 * plan stops once the next one would add fewer than `minGain` - those people
 * are cheaper to write to directly. `excluded` spojky are never picked.
 */
export const planReach = (
  alumni: Alumni,
  audience: Person[],
  excluded: Set<string> = new Set(),
): ReachPlan => {
  const inAudience = new Set(audience.map((person) => person.id))
  const minGain = Math.max(3, Math.ceil(audience.length * 0.02))
  const reachOf = new Map<Person, { ids: Set<string>; circles: Circle[] }>()
  alumni.circles.forEach((circle) =>
    circle.spojky.forEach((spojka) => {
      if (excluded.has(spojka.id) || spojka.status === 'nedohľadateľný') {
        return
      }
      const entry = reachOf.get(spojka) ?? { ids: new Set<string>(), circles: [] }
      entry.circles.push(circle)
      circle.members.forEach(({ person }) => {
        if (inAudience.has(person.id)) {
          entry.ids.add(person.id)
        }
      })
      if (inAudience.has(spojka.id)) {
        entry.ids.add(spojka.id)
      }
      reachOf.set(spojka, entry)
    }),
  )

  const covered = new Set<string>()
  const steps: ReachStep[] = []
  let next: ReachStep | null = null
  for (;;) {
    let best: ReachStep | null = null
    reachOf.forEach((entry, spojka) => {
      const gain = [...entry.ids].filter((id) => !covered.has(id)).length
      if (gain > 0 && (!best || gain > best.gain)) {
        best = { spojka, gain, circles: entry.circles }
      }
    })
    const chosen = best as ReachStep | null
    if (!chosen) {
      break
    }
    if (chosen.gain < minGain) {
      next = chosen
      break
    }
    steps.push(chosen)
    reachOf.get(chosen.spojka)?.ids.forEach((id) => covered.add(id))
    reachOf.delete(chosen.spojka)
  }

  return {
    audience,
    steps,
    covered,
    direct: audience.filter((person) => !covered.has(person.id) && person.hasContact),
    next,
    minGain,
  }
}

/** The message for one spojka: `{prezývka}` and `{kruh}` filled in. */
export const fillMessage = (template: string, spojka: Person, circles: Circle[]) =>
  template
    .replaceAll('{prezývka}', spojka.display)
    .replaceAll('{kruh}', circles.map((circle) => circle.name).join(' a ') || 'tvojej partii')

// ── Directory filters ────────────────────────────────────────────────────────

export type SortKey = 'start' | 'contact' | 'name'

export type Filters = {
  query: string
  from: string
  to: string
  statuses: Status[]
  oddiely: string[]
  skills: string[]
  city: string
  spojky: boolean
  neglected: boolean
  sort: SortKey
}

export const emptyFilters: Filters = {
  query: '',
  from: '',
  to: '',
  statuses: [],
  oddiely: [],
  skills: [],
  city: '',
  spojky: false,
  neglected: false,
  sort: 'start',
}

export const activeFilterCount = (filters: Filters) =>
  [
    filters.from || filters.to,
    filters.statuses.length,
    filters.oddiely.length,
    filters.skills.length,
    filters.city,
    filters.spojky,
    filters.neglected,
  ].filter(Boolean).length

export const filterPeople = (alumni: Alumni, filters: Filters): Person[] => {
  const words = plain(filters.query).split(' ').filter(Boolean)
  const from = Number.parseInt(filters.from, 10)
  const to = Number.parseInt(filters.to, 10)
  const skills = filters.skills.map(plain)

  const result = alumni.people.filter((person) => {
    if (words.length && !words.every((word) => person.search.includes(word))) {
      return false
    }
    if (!Number.isNaN(from) && (!person.span || person.span.from < from)) {
      return false
    }
    if (!Number.isNaN(to) && (!person.span || person.span.from >= to + 1)) {
      return false
    }
    if (filters.statuses.length && !filters.statuses.includes(person.status)) {
      return false
    }
    if (filters.oddiely.length && !filters.oddiely.includes(person.mainUnit?.id ?? '')) {
      return false
    }
    if (skills.length && !skills.every((skill) => person.skills.some((s) => plain(s) === skill))) {
      return false
    }
    if (filters.city && person.baseCity !== filters.city) {
      return false
    }
    if (filters.spojky && !person.isSpojka) {
      return false
    }

    return !(filters.neglected && !person.neglected)
  })

  const byName = (a: Person, b: Person) => a.display.localeCompare(b.display, 'sk')
  if (filters.sort === 'name') {
    return result.sort(byName)
  }
  if (filters.sort === 'contact') {
    return result.sort(
      (a, b) => (b.lastContact?.date ?? '').localeCompare(a.lastContact?.date ?? '') || byName(a, b),
    )
  }

  return result.sort(
    (a, b) => (a.span?.from ?? 9999) - (b.span?.from ?? 9999) || byName(a, b),
  )
}

/** Joining years, for the small histogram over the generation filter. */
export const startHistogram = (alumni: Alumni): { year: number; count: number }[] => {
  const counts = new Map<number, number>()
  alumni.people.forEach((person) => {
    if (person.span) {
      const year = Math.floor(person.span.from)
      counts.set(year, (counts.get(year) ?? 0) + 1)
    }
  })
  const years = [...counts.keys()]
  if (!years.length) {
    return []
  }
  const first = Math.min(...years)
  const last = Math.max(...years)

  return Array.from({ length: last - first + 1 }, (_, i) => ({
    year: first + i,
    count: counts.get(first + i) ?? 0,
  }))
}

/** Links that open a conversation with the person on the channel they prefer. */
export const contactLinks = (person: Person, message = '') => {
  const phone = person.row.phone.replace(/[^\d+]/g, '')
  const channel = plain(person.row.channel)
  const text = encodeURIComponent(message)
  const smsBody = message ? `?&body=${text}` : ''
  const waText = message ? `?text=${text}` : ''
  const mailBody = message ? `?body=${text}` : ''

  return {
    call: phone ? `tel:${phone}` : '',
    sms: phone ? `sms:${phone}${smsBody}` : '',
    whatsapp: phone ? `https://wa.me/${phone.replace(/^\+/, '')}${waText}` : '',
    email: person.row.email ? `mailto:${person.row.email}${mailBody}` : '',
    preferred: channel.includes('whats')
      ? 'whatsapp'
      : channel.includes('mail')
        ? 'email'
        : channel.includes('sms') || channel.includes('signal')
          ? 'sms'
          : phone
            ? 'sms'
            : 'email',
  } as const
}

export type { ContactRow, OutreachRow }
