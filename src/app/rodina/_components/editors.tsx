'use client'

// The edit drawers: a person, an event, a photo or recording, and adding a
// relative. Each composes a batch of row changes and hands it to `save()`;
// the sheet is the only source of truth, the page re-reads it afterwards.

import { useState } from 'react'

import {
  CertaintyPicker,
  FuzzyDateField,
  PeoplePicker,
  PersonPicker,
  type PlaceChoice,
  PlacePicker,
  type SourceChoice,
  SourcePicker,
} from '@/app/rodina/_components/fields'
import {
  Btn,
  CenterDialog,
  Drawer,
  ErrorNote,
  SectionLabel,
  Segmented,
  Select,
  TextArea,
  TextInput,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { type Change, checkDriveLink } from '@/app/rodina/actions'
import { type FuzzyDate, toPrecision } from '@/lib/rodina/fuzzyDate'
import {
  type Certainty,
  type EventType,
  eventTypeInfo,
  eventTypes,
  type FamilyEvent,
  type Media,
  newId,
  parentsOf,
  partnersOf,
  type Person,
  plain,
  toCertainty,
} from '@/lib/rodina/graph'
import {
  blankRow,
  type EventRow,
  joinIds,
  type MediaRow,
  type PersonRow,
} from '@/lib/rodina/schema'

const certaintyWord: Record<Certainty, string> = {
  iste: 'isté',
  asi: 'asi',
  neiste: 'neisté',
  '': '',
}

const placeChanges = (choice: PlaceChoice): Change[] =>
  choice.created ? [{ op: 'upsert', tab: 'miesta', row: choice.created }] : []
const sourceChanges = (choice: SourceChoice): Change[] =>
  choice.created ? [{ op: 'upsert', tab: 'zdroje', row: choice.created }] : []

const dateOf = (row: EventRow | undefined): FuzzyDate => ({
  from: row?.from ?? '',
  to: row?.to ?? '',
  precision: toPrecision(row?.precision ?? ''),
})

const useSaving = () => {
  const { save } = useFamilyContext()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (changes: Change[], summary: string, onDone: () => void) => {
    setBusy(true)
    setError(null)
    const message = await save(changes, summary)
    setBusy(false)
    if (message) {
      setError(message)
    } else {
      onDone()
    }
  }

  return { busy, error, run }
}

// ── Event ────────────────────────────────────────────────────────────────────

export const EventEditor = ({
  event,
  initial,
  onClose,
}: {
  /** The event to change; absent = a new one. */
  event?: FamilyEvent | null
  /** Prefill for a new event (people, type…). */
  initial?: Partial<EventRow>
  onClose: () => void
}) => {
  const family = useFamily()
  const { busy, error, run } = useSaving()
  const base = event?.row ?? blankRow('udalosti', initial)
  const [type, setType] = useState<EventType>(
    event?.type ?? (initial?.type as EventType | undefined) ?? 'byvanie',
  )
  const [title, setTitle] = useState(base.title)
  const [people, setPeople] = useState<string[]>(
    event?.people ?? (initial?.people ? initial.people.split(',') : []),
  )
  const [date, setDate] = useState<FuzzyDate>(dateOf(base))
  const [place, setPlace] = useState<PlaceChoice>({ id: base.place, created: null })
  const [description, setDescription] = useState(base.description)
  const [source, setSource] = useState<SourceChoice>({ id: base.source, created: null })
  const [certainty, setCertainty] = useState<Certainty>(toCertainty(base.certainty))
  const stay = eventTypeInfo[type].stay

  const rowNow = (): EventRow => ({
    ...base,
    id: base.id || newId('e', `${type}-${title || people[0] || ''}`, family.eventsById.keys()),
    type: eventTypeInfo[type].sheet,
    title,
    people: joinIds(people),
    from: date.from,
    to: date.to,
    precision: date.precision === 'presne' ? '' : date.precision,
    place: place.id,
    description,
    source: source.id,
    certainty: certaintyWord[certainty],
  })

  const label = (row: EventRow) =>
    [
      `${people.map((id) => family.people.get(id)?.name ?? id).join(', ') || 'Dejiny'}: ${eventTypeInfo[type].label}`,
      row.title && `„${row.title}“`,
    ]
      .filter(Boolean)
      .join(' ')

  const save = () => {
    const row = rowNow()
    void run(
      [...placeChanges(place), ...sourceChanges(source), { op: 'upsert', tab: 'udalosti', row }],
      `${label(row)} ${event ? 'upravené' : 'pridané'}`,
      onClose,
    )
  }

  /** A second account of the same event, to be decided later. */
  const addVersion = () => {
    const row = rowNow()
    const version =
      row.version ||
      newId(
        'v',
        `${type}-${people[0] ?? ''}`,
        family.events.map((e) => e.row.version),
      )
    const copy: EventRow = {
      ...row,
      id: newId('e', `${row.id}-verzia`, family.eventsById.keys()),
      version,
      valid: '',
      source: '',
      certainty: '',
    }
    void run(
      [
        ...placeChanges(place),
        ...sourceChanges(source),
        { op: 'upsert', tab: 'udalosti', row: { ...row, version } },
        { op: 'upsert', tab: 'udalosti', row: copy },
      ],
      `${label(row)}: pridaná druhá verzia`,
      onClose,
    )
  }

  return (
    <Drawer
      isOpen
      onClose={onClose}
      eyebrow={event ? 'Upraviť udalosť' : 'Nová udalosť'}
      title={title || eventTypeInfo[type].label}
      footer={
        <>
          {event ? (
            <Btn
              variant="danger"
              icon="trash"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Naozaj zmazať túto udalosť?')) {
                  void run(
                    [{ op: 'delete', tab: 'udalosti', id: event.id }],
                    `${label(event.row)} zmazané`,
                    onClose,
                  )
                }
              }}
            >
              Zmazať
            </Btn>
          ) : null}
          {event ? (
            <Btn variant="ghost" disabled={busy} onClick={addVersion}>
              Iná verzia
            </Btn>
          ) : null}
          <Btn className="ml-auto" onClick={onClose}>
            Zrušiť
          </Btn>
          <Btn
            variant="primary"
            disabled={busy || (people.length === 0 && type !== 'dejiny')}
            onClick={save}
          >
            {busy ? 'Ukladám…' : 'Uložiť'}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-kr-body">Druh</span>
          <Segmented
            size="sm"
            label="Druh udalosti"
            value={type}
            onChange={setType}
            options={eventTypes.map((value) => ({ value, label: eventTypeInfo[value].label }))}
          />
        </div>
        <TextInput
          label="Názov"
          hint={stay ? 'napr. „Učiteľka v Sučanoch“, „Detstvo v Martine“' : 'nepovinné'}
          value={title}
          onChange={setTitle}
        />
        {type === 'dejiny' ? null : (
          <PeoplePicker label="Koho sa týka" value={people} onChange={setPeople} />
        )}
        <FuzzyDateField
          key={type}
          label="Kedy"
          value={date}
          onChange={setDate}
          toLabel={stay ? 'Do (prázdne = do ďalšieho miesta / doteraz)' : undefined}
        />
        {type === 'dejiny' ? null : <PlacePicker label="Kde" value={place} onChange={setPlace} />}
        <TextArea label="Popis" value={description} onChange={setDescription} />
        <SectionLabel>Odkiaľ to vieme</SectionLabel>
        <SourcePicker value={source} onChange={setSource} />
        <CertaintyPicker value={certainty} onChange={setCertainty} />
      </div>
    </Drawer>
  )
}

// ── Person ───────────────────────────────────────────────────────────────────

const lifeEvent = (person: Person | null, type: 'narodenie' | 'umrtie') =>
  person ? (type === 'narodenie' ? person.birth : person.death) : null

export const PersonEditor = ({
  person,
  onClose,
}: {
  person: Person | null
  onClose: () => void
}) => {
  const family = useFamily()
  const { busy, error, run } = useSaving()
  const [row, setRow] = useState<PersonRow>(person?.row ?? blankRow('osoby', { living: 'áno' }))
  const birthEvent = lifeEvent(person, 'narodenie')
  const deathEvent = lifeEvent(person, 'umrtie')
  const [birth, setBirth] = useState<FuzzyDate>(dateOf(birthEvent?.row))
  const [birthPlace, setBirthPlace] = useState<PlaceChoice>({
    id: birthEvent?.row.place ?? '',
    created: null,
  })
  const [death, setDeath] = useState<FuzzyDate>(dateOf(deathEvent?.row))
  const [deathPlace, setDeathPlace] = useState<PlaceChoice>({
    id: deathEvent?.row.place ?? '',
    created: null,
  })
  const [source, setSource] = useState<SourceChoice>({ id: '', created: null })
  const set = (patch: Partial<PersonRow>) =>
    setRow((current) => ({ ...current, ...patch }) as PersonRow)
  const living = plain(row.living).startsWith('a')
  const photos = person
    ? family.media.filter((item) => item.kind === 'foto' && item.people.includes(person.id))
    : []

  const save = () => {
    const name = [row.givenName, row.surname].filter(Boolean).join(' ') || 'Osoba'
    const id = row.id || newId('p', name, family.people.keys())
    const changes: Change[] = [
      ...placeChanges(birthPlace),
      ...placeChanges(deathPlace),
      ...sourceChanges(source),
    ]
    changes.push({ op: 'upsert', tab: 'osoby', row: { ...row, id } })

    const lifeChange = (
      existing: FamilyEvent | null,
      type: 'narodenie' | 'umrtie',
      date: FuzzyDate,
      place: PlaceChoice,
    ) => {
      const empty = !date.from && date.precision !== 'nevieme' && !place.id
      if (empty && !existing) {
        return
      }
      const base = existing?.row ?? blankRow('udalosti')
      changes.push({
        op: 'upsert',
        tab: 'udalosti',
        row: {
          ...base,
          id: base.id || newId('e', `${type}-${name}`, family.eventsById.keys()),
          people: base.people || id,
          type: eventTypeInfo[type].sheet,
          from: date.from,
          to: date.to,
          precision: date.precision === 'presne' ? '' : date.precision,
          place: place.id,
          source: source.id || base.source,
        },
      })
    }
    lifeChange(birthEvent, 'narodenie', birth, birthPlace)
    if (!living) {
      lifeChange(deathEvent, 'umrtie', death, deathPlace)
    }

    void run(changes, `${name}: ${person ? 'údaje upravené' : 'nová osoba'}`, onClose)
  }

  return (
    <Drawer
      isOpen
      onClose={onClose}
      eyebrow={person ? 'Upraviť osobu' : 'Nová osoba'}
      title={[row.givenName, row.surname].filter(Boolean).join(' ') || 'Nová osoba'}
      footer={
        <>
          {person ? (
            <Btn
              variant="danger"
              icon="trash"
              disabled={busy}
              onClick={() => {
                if (
                  !window.confirm(
                    `Zmazať ${person.name} aj s väzbami na rodinu? Udalosti a médiá ostanú.`,
                  )
                ) {
                  return
                }
                void run(
                  [
                    { op: 'delete', tab: 'osoby', id: person.id },
                    ...family.relations
                      .filter((relation) => relation.a === person.id || relation.b === person.id)
                      .map(
                        (relation): Change => ({ op: 'delete', tab: 'vztahy', id: relation.id }),
                      ),
                  ],
                  `${person.name}: zmazaná`,
                  onClose,
                )
              }}
            >
              Zmazať
            </Btn>
          ) : null}
          <span className="text-xs text-kr-muted max-sm:hidden">Zmena sa zapíše do histórie</span>
          <Btn className="ml-auto" onClick={onClose}>
            Zrušiť
          </Btn>
          <Btn variant="primary" disabled={busy || !(row.givenName || row.surname)} onClick={save}>
            {busy ? 'Ukladám…' : 'Uložiť zmeny'}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <SectionLabel>Meno</SectionLabel>
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Krstné meno"
            value={row.givenName}
            onChange={(givenName) => set({ givenName })}
          />
          <TextInput
            label="Priezvisko"
            value={row.surname}
            onChange={(surname) => set({ surname })}
          />
          <TextInput
            label="Rodné priezvisko"
            value={row.birthSurname}
            onChange={(birthSurname) => set({ birthSurname })}
          />
          <TextInput
            label="Ako ho/ju volali"
            value={row.nickname}
            onChange={(nickname) => set({ nickname })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Pohlavie"
            value={plain(row.sex).slice(0, 1)}
            onChange={(sex) => set({ sex: sex === 'm' ? 'm' : sex === 'z' ? 'ž' : '' })}
            options={[
              { value: '', label: '—' },
              { value: 'm', label: 'muž' },
              { value: 'z', label: 'žena' },
            ]}
          />
          <TextInput
            label="Vetva rodiny"
            value={row.branch}
            onChange={(branch) => set({ branch })}
            hint={family.branches.length ? `Existujúce: ${family.branches.join(', ')}` : undefined}
          />
        </div>
        <SectionLabel>Narodenie</SectionLabel>
        <FuzzyDateField label="Dátum narodenia" value={birth} onChange={setBirth} />
        <PlacePicker label="Miesto narodenia" value={birthPlace} onChange={setBirthPlace} />
        <SectionLabel>Úmrtie</SectionLabel>
        <Segmented
          size="sm"
          label="Žije?"
          value={living ? 'a' : 'n'}
          onChange={(value) => set({ living: value === 'a' ? 'áno' : 'nie' })}
          options={[
            { value: 'a', label: 'Žije' },
            { value: 'n', label: 'Nežije' },
          ]}
        />
        {living ? null : (
          <>
            <FuzzyDateField label="Dátum úmrtia" value={death} onChange={setDeath} />
            <PlacePicker label="Miesto úmrtia" value={deathPlace} onChange={setDeathPlace} />
          </>
        )}
        <SectionLabel>Príbeh</SectionLabel>
        <TextInput
          label="Citát / jedna veta o ňom/nej"
          value={row.quote}
          onChange={(quote) => set({ quote })}
        />
        <TextArea
          label="Príbeh"
          hint="Odstavce oddeľte prázdnym riadkom."
          rows={6}
          value={row.story}
          onChange={(story) => set({ story })}
        />
        {photos.length > 0 ? (
          <Select
            label="Portrét"
            value={row.portrait}
            onChange={(portrait) => set({ portrait })}
            options={[
              { value: '', label: '— prvá fotka —' },
              ...photos.map((item) => ({ value: item.id, label: item.title })),
            ]}
          />
        ) : null}
        <TextArea label="Poznámka" value={row.note} onChange={(note) => set({ note })} rows={2} />
        <SectionLabel>Odkiaľ to vieme</SectionLabel>
        <SourcePicker value={source} onChange={setSource} />
      </div>
    </Drawer>
  )
}

// ── Relatives ────────────────────────────────────────────────────────────────

export type RelativeKind = 'rodic' | 'partner' | 'dieta' | 'surodenec'

export const relativeLabels: Record<RelativeKind, string> = {
  rodic: 'Rodič',
  partner: 'Partner',
  dieta: 'Dieťa',
  surodenec: 'Súrodenec',
}

/** Adds a parent, partner, child or sibling to `person`: someone already in the chronicle, or a new person. */
export const AddRelativeDialog = ({
  person,
  kind: initialKind,
  onClose,
}: {
  person: Person
  kind: RelativeKind
  onClose: () => void
}) => {
  const family = useFamily()
  const { busy, error, run } = useSaving()
  const [kind, setKind] = useState<RelativeKind>(initialKind)
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [existing, setExisting] = useState('')
  const [given, setGiven] = useState('')
  const [surname, setSurname] = useState(kind === 'partner' ? '' : person.row.surname)
  const [sex, setSex] = useState<'m' | 'z' | ''>('')
  const [born, setBorn] = useState('')
  const partners = partnersOf(family, person.id)
  const [otherParent, setOtherParent] = useState(partners[0] ?? '')

  const save = () => {
    const changes: Change[] = []
    let relativeId = existing
    if (mode === 'new') {
      const name = [given, surname].filter(Boolean).join(' ')
      relativeId = newId('p', name, family.people.keys())
      changes.push({
        op: 'upsert',
        tab: 'osoby',
        row: blankRow('osoby', {
          id: relativeId,
          givenName: given,
          surname,
          sex: sex === 'm' ? 'm' : sex === 'z' ? 'ž' : '',
          branch: person.branch,
          living: born && Number(born) < 1930 ? 'nie' : 'áno',
        }),
      })
      if (born) {
        changes.push({
          op: 'upsert',
          tab: 'udalosti',
          row: blankRow('udalosti', {
            id: newId('e', `narodenie-${name}`, family.eventsById.keys()),
            people: relativeId,
            type: 'narodenie',
            from: born,
          }),
        })
      }
    }
    if (!relativeId) {
      return
    }
    const taken = new Set(family.relations.map((relation) => relation.id))
    const relation = (a: string, b: string, type: 'rodič' | 'partner') => {
      const id = newId('r', `${a}-${b}`, taken)
      taken.add(id)
      changes.push({ op: 'upsert', tab: 'vztahy', row: blankRow('vztahy', { id, a, b, type }) })
    }
    if (kind === 'rodic') {
      relation(relativeId, person.id, 'rodič')
      // The other parent becomes the new parent's partner.
      const other = parentsOf(family, person.id)[0]
      if (other && mode === 'new') {
        relation(other, relativeId, 'partner')
      }
    } else if (kind === 'partner') {
      relation(person.id, relativeId, 'partner')
    } else if (kind === 'dieta') {
      relation(person.id, relativeId, 'rodič')
      if (otherParent) {
        relation(otherParent, relativeId, 'rodič')
      }
    } else {
      parentsOf(family, person.id).forEach((parent) => relation(parent, relativeId, 'rodič'))
    }
    const relativeName =
      mode === 'new' ? [given, surname].join(' ') : (family.people.get(existing)?.name ?? existing)
    void run(
      changes,
      `${person.name}: pridaný ${relativeLabels[kind].toLowerCase()} ${relativeName}`,
      onClose,
    )
  }

  const siblingBlocked = kind === 'surodenec' && parentsOf(family, person.id).length === 0

  return (
    <CenterDialog isOpen onClose={onClose} title={`Pridať k osobe ${person.name}`}>
      <div className="flex flex-col gap-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <Segmented
          label="Vzťah"
          value={kind}
          onChange={setKind}
          options={(Object.keys(relativeLabels) as RelativeKind[]).map((value) => ({
            value,
            label: relativeLabels[value],
          }))}
        />
        {siblingBlocked ? (
          <ErrorNote>Súrodenca pridáte cez spoločných rodičov – najprv pridajte rodiča.</ErrorNote>
        ) : null}
        <Segmented
          size="sm"
          label="Koho"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'new', label: 'Nová osoba' },
            { value: 'existing', label: 'Už je v kronike' },
          ]}
        />
        {mode === 'existing' ? (
          <PersonPicker
            label="Osoba"
            value={existing}
            onChange={setExisting}
            exclude={[person.id]}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <TextInput label="Krstné meno" value={given} onChange={setGiven} />
            <TextInput label="Priezvisko" value={surname} onChange={setSurname} />
            <Select
              label="Pohlavie"
              value={sex}
              onChange={(value) => setSex(value as 'm' | 'z' | '')}
              options={[
                { value: '', label: '—' },
                { value: 'm', label: 'muž' },
                { value: 'z', label: 'žena' },
              ]}
            />
            <TextInput
              label="Rok narodenia"
              value={born}
              onChange={setBorn}
              placeholder="napr. 1950"
            />
          </div>
        )}
        {kind === 'dieta' && partners.length > 0 ? (
          <Select
            label="Druhý rodič"
            value={otherParent}
            onChange={setOtherParent}
            options={[
              { value: '', label: '— neuvedený —' },
              ...partners.map((id) => ({ value: id, label: family.people.get(id)?.name ?? id })),
            ]}
          />
        ) : null}
        <div className="flex justify-end gap-2">
          <Btn onClick={onClose}>Zrušiť</Btn>
          <Btn
            variant="primary"
            disabled={busy || siblingBlocked || (mode === 'new' ? !given && !surname : !existing)}
            onClick={save}
          >
            {busy ? 'Ukladám…' : 'Pridať'}
          </Btn>
        </div>
      </div>
    </CenterDialog>
  )
}

// ── Media ────────────────────────────────────────────────────────────────────

export const MediaEditor = ({
  media,
  initialPeople = [],
  onClose,
}: {
  media?: Media | null
  initialPeople?: string[]
  onClose: () => void
}) => {
  const family = useFamily()
  const { editPassword } = useFamilyContext()
  const { busy, error, run } = useSaving()
  const [row, setRow] = useState<MediaRow>(
    media?.row ?? blankRow('media', { people: joinIds(initialPeople), type: 'foto' }),
  )
  const [people, setPeople] = useState<string[]>(media?.people ?? initialPeople)
  const [place, setPlace] = useState<PlaceChoice>({ id: row.place, created: null })
  const [check, setCheck] = useState<{
    state: 'idle' | 'checking' | 'ok' | 'error'
    message?: string
  }>({
    state: media ? 'ok' : 'idle',
  })
  const set = (patch: Partial<MediaRow>) =>
    setRow((current) => ({ ...current, ...patch }) as MediaRow)

  const inspect = async (url: string) => {
    if (!url.trim()) {
      setCheck({ state: 'idle' })

      return
    }
    setCheck({ state: 'checking' })
    const result = await checkDriveLink(editPassword(), url).catch(() => null)
    if (!result) {
      setCheck({ state: 'error', message: 'Server neodpovedá.' })

      return
    }
    if (!result.ok) {
      setCheck({ state: 'error', message: result.message })

      return
    }
    setCheck({ state: 'ok', message: `${result.name} · rozpoznané ako ${result.kind}` })
    setRow((current) => ({
      ...current,
      type: current.type && media ? current.type : result.kind,
      title: current.title || result.name.replace(/\.[a-z0-9]+$/i, ''),
      date: current.date || result.date,
    }))
  }

  const save = () => {
    const id =
      row.id ||
      newId(
        row.type === 'audio' ? 'a' : row.type === 'video' ? 'v' : 'f',
        row.title,
        family.media.map((m) => m.id),
      )
    void run(
      [
        ...placeChanges(place),
        {
          op: 'upsert',
          tab: 'media',
          row: { ...row, id, people: joinIds(people), place: place.id },
        },
      ],
      `Médium „${row.title}“ ${media ? 'upravené' : 'pridané'}`,
      onClose,
    )
  }

  return (
    <Drawer
      isOpen
      onClose={onClose}
      eyebrow={media ? 'Upraviť médium' : 'Pridať z Google Drive'}
      title={row.title || 'Fotka, nahrávka alebo video'}
      footer={
        <>
          {media ? (
            <Btn
              variant="danger"
              icon="trash"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Odobrať médium z kroniky? Súbor v Drive ostane.')) {
                  void run(
                    [{ op: 'delete', tab: 'media', id: media.id }],
                    `Médium „${media.title}“ odobrané`,
                    onClose,
                  )
                }
              }}
            >
              Odobrať
            </Btn>
          ) : null}
          <Btn className="ml-auto" onClick={onClose}>
            Zrušiť
          </Btn>
          <Btn variant="primary" disabled={busy || check.state !== 'ok'} onClick={save}>
            {busy ? 'Ukladám…' : 'Uložiť'}
          </Btn>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <TextInput
          label="Odkaz na súbor v Google Drive"
          value={row.url}
          placeholder="https://drive.google.com/file/d/…"
          onChange={(url) => {
            set({ url })
            void inspect(url)
          }}
          hint="Súbor (alebo celý priečinok) musí byť zdieľaný so service accountom webu."
        />
        {check.state === 'checking' ? (
          <p className="text-sm text-kr-muted">Overujem súbor…</p>
        ) : null}
        {check.state === 'error' ? <ErrorNote>{check.message}</ErrorNote> : null}
        {check.state === 'ok' && check.message ? (
          <p className="rounded-[10px] bg-kr-green-tint px-3 py-2.5 text-sm text-kr-green">
            {check.message}
          </p>
        ) : null}
        <Select
          label="Druh"
          value={row.type}
          onChange={(type) => set({ type })}
          options={['foto', 'audio', 'video', 'dokument'].map((value) => ({ value, label: value }))}
        />
        <TextInput label="Názov" value={row.title} onChange={(title) => set({ title })} />
        <TextInput
          label="Dátum"
          value={row.date}
          onChange={(date) => set({ date })}
          placeholder="napr. 1947 alebo 2026-11-03"
        />
        <PeoplePicker label="Kto je na ňom / o kom je" value={people} onChange={setPeople} />
        <PlacePicker label="Kde" value={place} onChange={setPlace} />
        {row.type === 'audio' || row.type === 'video' ? (
          <>
            <PersonPicker
              label="Kto rozpráva"
              value={row.narrator}
              onChange={(narrator) => set({ narrator })}
            />
            <TextArea
              label="Prepis (aspoň začiatok)"
              rows={5}
              value={row.transcript}
              onChange={(transcript) => set({ transcript })}
            />
          </>
        ) : null}
        <TextArea label="Poznámka" rows={2} value={row.note} onChange={(note) => set({ note })} />
      </div>
    </Drawer>
  )
}
