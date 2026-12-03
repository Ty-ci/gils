'use client'

// Interview mode: capture what a relative says while you talk, every entry
// tagged with who said it and when; after the call, confirm each draft into
// the chronicle (an event, a new person, a line of a story, or a question).

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { type FormEvent, useEffect, useMemo, useState } from 'react'

import {
  CertaintyPicker,
  FuzzyDateField,
  PersonPicker,
  type PlaceChoice,
  PlacePicker,
} from '@/app/rodina/_components/fields'
import { nameOrText, PersonAvatar } from '@/app/rodina/_components/people'
import { QuestionEditor } from '@/app/rodina/_components/questions'
import { TalkTabs } from '@/app/rodina/_components/TalkTabs'
import {
  Avatar,
  Btn,
  BtnLink,
  Card,
  CenterDialog,
  Chip,
  Empty,
  ErrorNote,
  Field,
  Icon,
  type IconKey,
  inputClass,
  PageTitle,
  Segmented,
  Select,
  TextInput,
} from '@/app/rodina/_components/ui'
import { navigatingAway } from '@/app/rodina/_lib/backToClose'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { useFeedback } from '@/app/rodina/_lib/feedback'
import useDraft, { type Restore, useGuardedClose } from '@/app/rodina/_lib/useDraft'
import type { Change } from '@/app/rodina/actions'
import { formatFuzzy, type FuzzyDate, parseHuman } from '@/lib/rodina/fuzzyDate'
import {
  type Certainty,
  type Entry,
  type EventType,
  eventTypeInfo,
  type Interview,
  newId,
  plain,
  toCertainty,
} from '@/lib/rodina/graph'
import { blankRow, type EntryRow } from '@/lib/rodina/schema'

const today = () => new Date().toISOString().slice(0, 10)
const dayLabel = (value: string) =>
  value ? formatFuzzy({ from: value, to: '', precision: 'presne' }) : ''

const entryTypes: { value: string; label: string; icon: IconKey }[] = [
  { value: 'fakt', label: 'Fakt', icon: 'check' },
  { value: 'príbeh', label: 'Príbeh', icon: 'book' },
  { value: 'miesto', label: 'Miesto', icon: 'pin' },
  { value: 'nová osoba', label: 'Nová osoba', icon: 'users' },
  { value: 'otázka', label: 'Otázka na neskôr', icon: 'help' },
]
const entryIcon = (type: string): IconKey =>
  entryTypes.find((item) => plain(item.value) === plain(type))?.icon ?? 'check'

const statusOf = (row: EntryRow) => {
  const word = plain(row.status)
  if (word.startsWith('potvr')) {
    return 'done'
  }
  if (word.startsWith('zamiet')) {
    return 'rejected'
  }

  return 'draft'
}

// ── Starting an interview ────────────────────────────────────────────────────

type NewInterviewDraft = { narrator: string; date: string; form: string }

const NewInterviewDialog = ({
  narrator: initial,
  onClose,
  restore,
}: {
  narrator: string
  onClose: () => void
  /** Reopened after a failed save. */
  restore?: Restore<NewInterviewDraft>
}) => {
  const family = useFamily()
  const { saveFrom } = useFamilyContext()
  const router = useRouter()
  const draft = useDraft<NewInterviewDraft>(
    { narrator: initial, date: today(), form: 'osobne' },
    restore?.draft,
  )
  const [narrator, setNarrator] = draft.field('narrator')
  const [date, setDate] = draft.field('date')
  const [form, setForm] = draft.field('form')
  const close = useGuardedClose(draft.isDirty, onClose)

  const start = () => {
    const name = family.people.get(narrator)?.name ?? narrator
    const interviewId = newId(
      'i',
      `${name} ${date}`,
      family.interviews.map((item) => item.id),
    )
    const sourceId = newId('z', `rozhovor ${name} ${date}`, family.sources.keys())
    saveFrom(
      [
        {
          op: 'upsert',
          tab: 'zdroje',
          row: blankRow('zdroje', {
            id: sourceId,
            type: 'rozhovor',
            narrator,
            date,
            description: `Rozhovor (${form})`,
          }),
        },
        {
          op: 'upsert',
          tab: 'rozhovory',
          row: blankRow('rozhovory', {
            id: interviewId,
            narrator,
            date,
            form,
            status: 'prebieha',
            source: sourceId,
          }),
        },
      ],
      `Rozhovor – ${name} začatý`,
      // The interview is there at once: straight to it, in place of the dialog's history entry.
      () => {
        navigatingAway()
        router.replace(`/rodina/rozhovory/${encodeURIComponent(interviewId)}`)
      },
      (error, closeAgain) => (
        <NewInterviewDialog
          narrator={initial}
          onClose={closeAgain}
          restore={{ draft: draft.value, error }}
        />
      ),
    )
  }

  return (
    <CenterDialog isOpen onClose={close} draft={draft} title="Nový rozhovor">
      <div className="flex flex-col gap-4">
        {restore ? <ErrorNote>{restore.error}</ErrorNote> : null}
        <PersonPicker
          label="S kým sa rozprávate"
          value={narrator}
          onChange={setNarrator}
          allowEmpty={false}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Dátum" value={date} onChange={setDate} />
          <Select
            label="Ako"
            value={form}
            onChange={setForm}
            options={['osobne', 'telefonicky', 'video', 'písomne'].map((value) => ({
              value,
              label: value,
            }))}
          />
        </div>
        <p className="text-sm text-kr-muted">
          Nahrávajte v telefóne alebo diktafóne. Odkaz na nahrávku v Google Drive vložíte počas
          rozhovoru alebo po ňom.
        </p>
        <div className="flex justify-end gap-2">
          <Btn onClick={() => void close()}>Zrušiť</Btn>
          <Btn variant="primary" icon="mic" disabled={!narrator} onClick={start}>
            Začať rozhovor
          </Btn>
        </div>
      </div>
    </CenterDialog>
  )
}

const statusChip = (interview: Interview) => {
  const word = plain(interview.row.status)
  if (word.startsWith('preb')) {
    return <Chip tone="clay">prebieha</Chip>
  }
  if (word.startsWith('na kon')) {
    return <Chip tone="ochre">na kontrolu</Chip>
  }

  return <Chip tone="green">hotový</Chip>
}

export const InterviewList = () => {
  const family = useFamily()
  const { editing, canEdit, setEditing } = useFamilyContext()
  const params = useSearchParams()
  const wanted = params.get('rozpravac') ?? ''
  const [starting, setStarting] = useState<string | null>(wanted && editing ? wanted : null)

  useEffect(() => {
    if (wanted && editing) {
      setStarting(wanted)
    }
  }, [wanted, editing])

  const drafts = (id: string) =>
    family.entries.filter((entry) => entry.row.interview === id && statusOf(entry.row) === 'draft')
      .length
  // Who could tell us the most: living people named in open questions.
  const suggestions = useMemo(() => {
    const counts = new Map<string, number>()
    family.questions
      .filter((question) => question.open && family.people.get(question.row.whoKnows)?.living)
      .forEach((question) =>
        counts.set(question.row.whoKnows, (counts.get(question.row.whoKnows) ?? 0) + 1),
      )

    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [family])

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-6 px-4 pt-4 pb-12 sm:px-8 md:pt-6">
      <TalkTabs current="rozhovory" />
      <PageTitle
        title="Rozhovory"
        sub="Každý rozhovor je zdroj – čo v ňom zapíšete, nesie meno rozprávača a dátum."
        actions={
          <Btn
            variant="primary"
            icon="mic"
            onClick={() =>
              editing
                ? setStarting('')
                : canEdit === 'open'
                  ? (setEditing(true), setStarting(''))
                  : setEditing(true)
            }
          >
            Nový rozhovor
          </Btn>
        }
      />
      {!editing ? (
        <p className="rounded-xl bg-kr-accent-tint px-4 py-3 text-sm text-kr-accent">
          Na zapisovanie rozhovorov zapnite „Upravovať“ vpravo hore.
        </p>
      ) : null}
      {suggestions.length ? (
        <Card className="p-5">
          <h2 className="font-serif text-xl font-semibold text-kr-ink">
            Koho sa opýtať najbližšie
          </h2>
          <ul className="mt-3 flex flex-wrap gap-3">
            {suggestions.map(([id, count]) => {
              const person = family.people.get(id)

              return person ? (
                <li key={id} className="flex items-center gap-3 rounded-2xl bg-kr-paper px-3 py-2">
                  <PersonAvatar person={person} size={36} />
                  <span className="flex flex-col">
                    <span className="font-semibold text-kr-ink">{person.name}</span>
                    <span className="text-xs text-kr-muted">{count} otázok čaká</span>
                  </span>
                  {editing ? (
                    <Btn className="ml-2 min-h-9" onClick={() => setStarting(id)}>
                      Začať
                    </Btn>
                  ) : null}
                </li>
              ) : null
            })}
          </ul>
        </Card>
      ) : null}
      {family.interviews.length === 0 ? (
        <Empty>Zatiaľ žiadne rozhovory.</Empty>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {family.interviews.map((interview) => (
            <li key={interview.id}>
              <Link
                href={`/rodina/rozhovory/${encodeURIComponent(interview.id)}`}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-kr-line bg-kr-card px-4 py-3 hover:border-kr-edge"
              >
                {interview.narrator ? (
                  <PersonAvatar person={interview.narrator} size={40} />
                ) : (
                  <Avatar initials="?" />
                )}
                <span className="flex flex-col">
                  <span className="font-serif text-lg font-semibold text-kr-ink">
                    {nameOrText(family, interview.row.narrator)}
                  </span>
                  <span className="text-sm text-kr-muted">
                    {[dayLabel(interview.row.date), interview.row.form].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="ml-auto flex items-center gap-2">
                  {drafts(interview.id) ? (
                    <Chip tone="ochre">{drafts(interview.id)} na potvrdenie</Chip>
                  ) : null}
                  {statusChip(interview)}
                  <Icon name="chev" className="size-4 text-kr-muted" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {starting !== null ? (
        <NewInterviewDialog narrator={starting} onClose={() => setStarting(null)} />
      ) : null}
    </div>
  )
}

// ── Confirming a draft ───────────────────────────────────────────────────────

type ConfirmDraft = {
  mode: 'event' | 'story'
  eventType: EventType
  title: string
  person: string
  date: FuzzyDate
  place: PlaceChoice
  certainty: Certainty
  given: string
  surname: string
}

const ConfirmEntry = ({
  entry,
  interview,
  onClose,
  restore,
}: {
  entry: Entry
  interview: Interview
  onClose: () => void
  /** Reopened after a failed save. */
  restore?: Restore<ConfirmDraft>
}) => {
  const family = useFamily()
  const { saveFrom } = useFamilyContext()
  const type = plain(entry.row.type)
  const isPerson = type.startsWith('nova')
  const isQuestion = type.startsWith('otaz')
  const isStory = type.startsWith('prib')
  const draft = useDraft<ConfirmDraft>(
    {
      mode: isStory ? 'story' : 'event',
      eventType: type.startsWith('miest') ? 'byvanie' : 'ine',
      title: entry.row.text.slice(0, 60),
      person: entry.row.person,
      date: parseHuman(entry.row.dateText) ?? { from: '', to: '', precision: 'presne' },
      place: { id: '', created: null },
      certainty: toCertainty(entry.row.certainty),
      given: entry.row.text.split(/[\s–,-]+/)[0] ?? '',
      surname: '',
    },
    restore?.draft,
  )
  const [mode, setMode] = draft.field('mode')
  const [eventType, setEventType] = draft.field('eventType')
  const [title, setTitle] = draft.field('title')
  const [person, setPerson] = draft.field('person')
  const [date, setDate] = draft.field('date')
  const [place, setPlace] = draft.field('place')
  const [certainty, setCertainty] = draft.field('certainty')
  const [given, setGiven] = draft.field('given')
  const [surname, setSurname] = draft.field('surname')
  const [error, setError] = useState<string | null>(restore?.error ?? null)
  const close = useGuardedClose(draft.isDirty, onClose)
  const source = interview.row.source
  const narrator = nameOrText(family, interview.row.narrator)

  if (isQuestion) {
    return (
      <QuestionEditor
        initial={{
          question: entry.row.text,
          about: entry.row.person,
          origin: `rozhovor – ${narrator}`,
        }}
        onClose={onClose}
      />
    )
  }

  const confirm = () => {
    const changes: Change[] = []
    let target: string
    if (isPerson) {
      target = newId('p', `${given} ${surname}`, family.people.keys())
      changes.push({
        op: 'upsert',
        tab: 'osoby',
        row: blankRow('osoby', { id: target, givenName: given, surname, note: entry.row.text }),
      })
      if (person) {
        changes.push({
          op: 'upsert',
          tab: 'otazky',
          row: blankRow('otazky', {
            id: newId(
              'q',
              `vztah ${given}`,
              family.questions.map((q) => q.id),
            ),
            question: `Ako presne je ${given} ${surname} príbuzná/ý s osobou ${family.people.get(person)?.name ?? ''}? (doplniť v strome)`,
            about: `${target}, ${person}`,
            whoKnows: interview.row.narrator,
            status: 'otvorená',
            origin: `rozhovor – ${narrator}`,
          }),
        })
      }
    } else if (mode === 'story') {
      const owner = family.people.get(person)
      if (!owner) {
        setError('Vyberte, ku komu príbeh patrí.')

        return
      }
      target = owner.id
      const line = `${entry.row.text}\n— ${narrator}, ${dayLabel(interview.row.date)}`
      changes.push({
        op: 'upsert',
        tab: 'osoby',
        row: { ...owner.row, story: owner.row.story ? `${owner.row.story}\n\n${line}` : line },
      })
    } else {
      target = newId('e', `${eventType}-${title}`, family.eventsById.keys())
      if (place.created) {
        changes.push({ op: 'upsert', tab: 'miesta', row: place.created })
      }
      changes.push({
        op: 'upsert',
        tab: 'udalosti',
        row: blankRow('udalosti', {
          id: target,
          people: person,
          type: eventTypeInfo[eventType].sheet,
          title,
          from: date.from,
          to: date.to,
          precision: date.precision === 'presne' ? '' : date.precision,
          place: place.id,
          description: entry.row.text,
          source,
          certainty: { iste: 'isté', asi: 'asi', neiste: 'neisté', '': '' }[certainty],
        }),
      })
    }
    changes.push({
      op: 'upsert',
      tab: 'zaznamy',
      row: { ...entry.row, status: 'potvrdené', target },
    })
    saveFrom(
      changes,
      `Rozhovor – ${narrator}: potvrdený záznam „${entry.row.text.slice(0, 50)}“`,
      onClose,
      (failure, closeAgain) => (
        <ConfirmEntry
          entry={entry}
          interview={interview}
          onClose={closeAgain}
          restore={{ draft: draft.value, error: failure }}
        />
      ),
    )
  }

  return (
    <CenterDialog isOpen onClose={close} draft={draft} title="Zapísať do kroniky">
      <div className="flex flex-col gap-4">
        <blockquote className="rounded-xl bg-kr-paper px-4 py-3 text-kr-body">
          „{entry.row.text}“
          <footer className="mt-1 text-xs text-kr-muted">
            {narrator}, {dayLabel(interview.row.date)}
            {entry.row.dateText ? ` · kedy: ${entry.row.dateText}` : ''}
            {entry.row.placeText ? ` · kde: ${entry.row.placeText}` : ''}
          </footer>
        </blockquote>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        {isPerson ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Krstné meno" value={given} onChange={setGiven} />
              <TextInput label="Priezvisko" value={surname} onChange={setSurname} />
            </div>
            <PersonPicker
              label="Súvisí s osobou (pridá sa otázka na presný vzťah)"
              value={person}
              onChange={setPerson}
            />
            <p className="text-sm text-kr-muted">
              Vzťah v strome doplníte cez „+“ pri osobe v režime úprav.
            </p>
          </>
        ) : (
          <>
            <Segmented
              size="sm"
              label="Ako zapísať"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'event', label: 'Ako udalosť' },
                { value: 'story', label: 'Pripísať k príbehu osoby' },
              ]}
            />
            <PersonPicker label="O kom" value={person} onChange={setPerson} />
            {mode === 'event' ? (
              <>
                <Segmented
                  size="sm"
                  label="Druh udalosti"
                  value={eventType}
                  onChange={setEventType}
                  options={(
                    [
                      'narodenie',
                      'umrtie',
                      'sobas',
                      'byvanie',
                      'studium',
                      'praca',
                      'stahovanie',
                      'ine',
                    ] as EventType[]
                  ).map((value) => ({
                    value,
                    label: eventTypeInfo[value].label,
                  }))}
                />
                <TextInput label="Názov" value={title} onChange={setTitle} />
                <FuzzyDateField
                  label="Kedy"
                  value={date}
                  onChange={setDate}
                  toLabel={eventTypeInfo[eventType].stay ? 'Do' : undefined}
                />
                <PlacePicker
                  label={entry.row.placeText ? `Kde (povedané: ${entry.row.placeText})` : 'Kde'}
                  value={place}
                  onChange={setPlace}
                />
                <CertaintyPicker value={certainty} onChange={setCertainty} />
              </>
            ) : null}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Btn onClick={() => void close()}>Zrušiť</Btn>
          <Btn
            variant="primary"
            icon="check"
            disabled={isPerson ? !given : !person}
            onClick={confirm}
          >
            Zapísať
          </Btn>
        </div>
      </div>
    </CenterDialog>
  )
}

// ── The session ──────────────────────────────────────────────────────────────

const Timer = () => {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSeconds((value) => value + 1), 1000)

    return () => clearInterval(id)
  }, [])
  const pad = (value: number) => String(value).padStart(2, '0')

  return (
    <span
      className="text-sm font-medium text-[#d9cfbf] tabular-nums"
      aria-label="Čas na tejto stránke"
    >
      {pad(Math.floor(seconds / 3600))}:{pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}
    </span>
  )
}

const prompts = [
  'Aké jedlo sa u vás varilo na sviatky?',
  'Kde ste bývali, keď si bol(a) malý(á)? Ako vyzeral byt?',
  'Ktorá fotka ti najviac pripomína detstvo?',
  'Kto z rodiny sa kam odsťahoval a prečo?',
  'Čo robili rodičia počas vojny?',
  'Ako sa zoznámili starí rodičia?',
]

export const InterviewSession = ({ id }: { id: string }) => {
  const family = useFamily()
  const { editing, save } = useFamilyContext()
  const { confirm } = useFeedback()
  const router = useRouter()
  const interview = family.interviews.find((item) => item.id === id)
  const [type, setType] = useState('fakt')
  const [text, setText] = useState('')
  const [person, setPerson] = useState('')
  const [dateText, setDateText] = useState('')
  const [placeText, setPlaceText] = useState('')
  const [certainty, setCertainty] = useState<Certainty>('')
  const [asked, setAsked] = useState<Set<string>>(new Set())
  const [recording, setRecording] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<Entry | null>(null)
  const [answering, setAnswering] = useState<string | null>(null)
  const [startedAt] = useState(() => new Date())

  if (!interview) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p>Tento rozhovor v kronike nie je.</p>
        <BtnLink href="/rodina/rozhovory" className="mt-4">
          Všetky rozhovory
        </BtnLink>
      </div>
    )
  }

  const narratorName = nameOrText(family, interview.row.narrator)
  const entries = family.entries.filter((entry) => entry.row.interview === id).reverse()
  const drafts = entries.filter((entry) => statusOf(entry.row) === 'draft')
  const prepared = family.questions.filter(
    (question) => question.open && question.row.whoKnows === interview.row.narrator,
  )
  const running = plain(interview.row.status).startsWith('preb')
  const parsedDate = dateText ? parseHuman(dateText) : null
  const recordingMedia = family.media.find((item) => item.id === interview.row.recording)

  /**
   * The entry shows in the list and the form clears at once, ready for the
   * next sentence; if the sheet refuses it, what was typed comes back.
   */
  const capture = async (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) {
      return
    }
    const typed = { text, dateText, placeText, certainty }
    const minutes = Math.round((Date.now() - startedAt.getTime()) / 60000)
    const row = blankRow('zaznamy', {
      id: newId(
        'n',
        `${id}-${text.slice(0, 20)}`,
        family.entries.map((entry) => entry.id),
      ),
      interview: id,
      time: `${minutes} min`,
      type,
      text,
      person,
      dateText,
      placeText,
      certainty: { iste: 'isté', asi: 'asi', neiste: 'neisté', '': '' }[certainty],
      status: 'návrh',
    })
    setError(null)
    setText('')
    setDateText('')
    setPlaceText('')
    setCertainty('')
    const message = await save(
      [{ op: 'upsert', tab: 'zaznamy', row }],
      `Rozhovor – ${narratorName}: záznam`,
      { quiet: true },
    )
    if (message) {
      setError(message)
      // Back into the form - unless something new is being typed there already.
      setText((current) => current || typed.text)
      setDateText((current) => current || typed.dateText)
      setPlaceText((current) => current || typed.placeText)
      setCertainty((current) => current || typed.certainty)
    }
  }

  const setStatus = (status: string) =>
    save(
      [{ op: 'upsert', tab: 'rozhovory', row: { ...interview.row, status } }],
      `Rozhovor – ${narratorName}: ${status}`,
    )

  /**
   * The interview goes with all its entries. What was already confirmed into
   * the chronicle stays; so does its source when an event or relation cites
   * it, and the recording (a medium of its own).
   */
  const remove = async () => {
    const written = entries.filter((entry) => statusOf(entry.row) === 'done').length
    const kept = written
      ? ` Čo už je zapísané v kronike (${written}), ostane.`
      : ''
    if (
      !(await confirm(
        `Zmazať rozhovor s ${narratorName} aj so všetkými záznamami (${entries.length})?${kept}${recordingMedia ? ' Nahrávka ostane v médiách.' : ''}`,
        { confirmLabel: 'Zmazať', danger: true },
      ))
    ) {
      return
    }
    const sourceId = interview.row.source
    const sourceCited =
      family.events.some((event) => event.row.source === sourceId) ||
      family.relations.some((relation) => relation.source === sourceId)
    const changes: Change[] = [
      { op: 'delete', tab: 'rozhovory', id: interview.id },
      ...entries.map((entry): Change => ({ op: 'delete', tab: 'zaznamy', id: entry.id })),
      ...(sourceId && family.sources.has(sourceId) && !sourceCited
        ? [{ op: 'delete' as const, tab: 'zdroje' as const, id: sourceId }]
        : []),
    ]
    router.replace('/rodina/rozhovory')
    void save(changes, `Rozhovor – ${narratorName} zmazaný`)
  }

  const attachRecording = async () => {
    if (!recording.trim()) {
      return
    }
    const link = recording
    setRecording('')
    const mediaId = newId(
      'a',
      `rozhovor ${narratorName} ${interview.row.date}`,
      family.media.map((item) => item.id),
    )
    const message = await save(
      [
        {
          op: 'upsert',
          tab: 'media',
          row: blankRow('media', {
            id: mediaId,
            type: 'audio',
            url: link,
            title: `Rozhovor – ${narratorName}`,
            date: interview.row.date,
            narrator: interview.row.narrator,
            people: [...new Set(entries.map((entry) => entry.row.person).filter(Boolean))].join(
              ', ',
            ),
          }),
        },
        { op: 'upsert', tab: 'rozhovory', row: { ...interview.row, recording: mediaId } },
        ...(interview.row.source && family.sources.get(interview.row.source)
          ? [
              {
                op: 'upsert' as const,
                tab: 'zdroje' as const,
                row: { ...family.sources.get(interview.row.source)!.row, media: mediaId },
              },
            ]
          : []),
      ],
      `Rozhovor – ${narratorName}: pripojená nahrávka`,
    )
    if (message) {
      setError(message)
      setRecording((current) => current || link)
    }
  }

  return (
    <>
      <div className="bg-kr-ink text-kr-paper">
        <div className="mx-auto flex max-w-[1376px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-8">
          <span className="flex items-center gap-2.5">
            <span className={`size-2.5 rounded-full ${running ? 'bg-[#e2725b]' : 'bg-kr-edge'}`} />
            <span className="font-semibold">{running ? 'Prebieha rozhovor' : 'Rozhovor'}</span>
          </span>
          <span className="flex items-center gap-2.5">
            {interview.narrator ? <PersonAvatar person={interview.narrator} size={32} /> : null}
            <span>
              <span className="font-serif text-lg font-semibold">{narratorName}</span>{' '}
              <span className="text-[13px] text-[#d9cfbf]">
                · {dayLabel(interview.row.date)}{' '}
                {interview.row.form ? `· ${interview.row.form}` : ''}
              </span>
            </span>
          </span>
          {running ? <Timer /> : null}
          <div className="ml-auto flex gap-2">
            <BtnLink href="/rodina/rozhovory" variant="dark" className="border-kr-muted">
              Všetky rozhovory
            </BtnLink>
            {editing && running ? (
              <Btn
                className="border-kr-ochre! bg-kr-ochre! text-kr-ink!"
                icon="check"
                onClick={() => {
                  void setStatus('na kontrolu')
                  document.getElementById('zachytene')?.scrollIntoView({ behavior: 'smooth' })
                }}
              >
                Ukončiť a skontrolovať
              </Btn>
            ) : null}
            {editing &&
            !running &&
            drafts.length === 0 &&
            !plain(interview.row.status).startsWith('hotov') ? (
              <Btn icon="check" onClick={() => void setStatus('hotový')}>
                Označiť ako hotový
              </Btn>
            ) : null}
            {editing ? (
              <Btn
                variant="dark"
                icon="trash"
                className="border-kr-muted"
                onClick={() => void remove()}
              >
                Zmazať
              </Btn>
            ) : null}
          </div>
        </div>
      </div>
      <div className="mx-auto flex max-w-[1376px] flex-wrap items-start gap-6 px-4 pt-6 pb-12 sm:px-8">
        <aside className="flex max-w-[340px] min-w-0 flex-[1_1_280px] flex-col gap-4">
          <Card className="flex flex-col gap-2.5 p-4">
            <h2 className="font-serif text-xl font-semibold text-kr-ink">Pripravené otázky</h2>
            <p className="text-[13px] text-kr-muted">
              Otvorené otázky, pri ktorých je {narratorName} označený(á) ako ten, kto môže vedieť.
            </p>
            {prepared.length === 0 ? <Empty>Pre tohto rozprávača zatiaľ nič.</Empty> : null}
            {prepared.map((question) => (
              <div
                key={question.id}
                className="flex flex-col gap-1.5 rounded-xl border border-kr-line bg-kr-paper px-3 py-2.5"
              >
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={asked.has(question.id)}
                    onChange={() =>
                      setAsked((current) => {
                        const next = new Set(current)
                        if (next.has(question.id)) {
                          next.delete(question.id)
                        } else {
                          next.add(question.id)
                        }

                        return next
                      })
                    }
                    className="mt-0.5 size-[18px] accent-kr-accent"
                  />
                  <span
                    className={`text-sm ${asked.has(question.id) ? 'text-kr-muted line-through' : 'text-kr-ink'}`}
                  >
                    {question.row.question}
                  </span>
                </label>
                {editing ? (
                  <button
                    type="button"
                    onClick={() => setAnswering(question.id)}
                    className="ml-7 cursor-pointer self-start text-[13px] font-medium text-kr-accent"
                  >
                    Zapísať odpoveď
                  </button>
                ) : null}
              </div>
            ))}
          </Card>
          <section className="flex flex-col gap-2 rounded-[20px] border border-dashed border-kr-edge bg-kr-paper p-4">
            <span className="font-semibold text-kr-ink">Keď sa rozhovor zasekne</span>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-kr-body">
              {prompts.map((prompt) => (
                <li key={prompt}>{prompt}</li>
              ))}
            </ul>
          </section>
        </aside>

        <section aria-label="Zápis" className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          {editing ? (
            <form
              onSubmit={(event) => void capture(event)}
              className="flex flex-col gap-3.5 rounded-[20px] border border-kr-line bg-kr-card p-5 shadow-kr"
            >
              <Segmented label="Typ záznamu" value={type} onChange={setType} options={entryTypes} />
              <Field label={`Čo ${narratorName} povedal(a)`}>
                <textarea
                  rows={3}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      event.currentTarget.form?.requestSubmit()
                    }
                  }}
                  className={`${inputClass} resize-y py-3 text-[17px]/normal`}
                />
              </Field>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
                <PersonPicker label="O kom" value={person} onChange={setPerson} />
                <Field
                  label="Kedy"
                  hint={
                    dateText ? (
                      parsedDate ? (
                        `→ ${formatFuzzy(parsedDate)}`
                      ) : (
                        <span className="text-kr-clay-ink">ponechá sa ako text</span>
                      )
                    ) : (
                      'aj „~1950“, „50. roky“, „1945 – 1952“'
                    )
                  }
                >
                  <input
                    value={dateText}
                    onChange={(event) => setDateText(event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <TextInput label="Kde" value={placeText} onChange={setPlaceText} />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <CertaintyPicker value={certainty} onChange={setCertainty} />
                <span className="flex items-center gap-1.5 text-xs text-kr-muted">
                  <Icon name="quote" className="size-3" />
                  Zdroj sa doplní sám: {narratorName}, {dayLabel(interview.row.date)}
                </span>
                <Btn
                  type="submit"
                  variant="primary"
                  className="ml-auto"
                  disabled={!text.trim()}
                >
                  Zapísať{' '}
                  <span className="font-normal opacity-75">Enter</span>
                </Btn>
              </div>
              {error ? <ErrorNote>{error}</ErrorNote> : null}
            </form>
          ) : (
            <p className="rounded-xl bg-kr-accent-tint px-4 py-3 text-sm text-kr-accent">
              Na zapisovanie zapnite „Upravovať“ vpravo hore.
            </p>
          )}

          <div id="zachytene" className="flex scroll-mt-32 flex-wrap items-baseline gap-3">
            <h2 className="font-serif text-[22px] font-semibold text-kr-ink">
              Zachytené v tomto rozhovore
            </h2>
            <span className="text-[13px] text-kr-muted">
              {entries.length} záznamov
              {drafts.length ? ` · ${drafts.length} čaká na zapísanie do kroniky` : ''}
            </span>
          </div>
          {entries.length === 0 ? (
            <Empty>Zatiaľ nič. Píšte priebežne, potvrdzovať budete na konci.</Empty>
          ) : null}
          <ol className="flex flex-col gap-2">
            {entries.map((entry) => {
              const status = statusOf(entry.row)

              return (
                <li
                  key={entry.id}
                  className={`flex gap-3 rounded-[14px] border border-kr-line bg-kr-card px-4 py-3.5 ${status === 'rejected' ? 'opacity-55' : ''}`}
                >
                  <span className="w-12 pt-0.5 text-xs text-kr-muted tabular-nums">
                    {entry.row.time}
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] border-kr-accent text-kr-accent">
                    <Icon name={entryIcon(entry.row.type)} className="size-[15px]" />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-[11px] font-semibold tracking-[0.08em] text-kr-muted uppercase">
                      {entry.row.type || 'záznam'}
                    </span>
                    <span className="text-kr-ink">{entry.row.text}</span>
                    <span className="text-xs text-kr-muted">
                      {[
                        entry.row.person && `→ ${nameOrText(family, entry.row.person)}`,
                        entry.row.dateText && `kedy: ${entry.row.dateText}`,
                        entry.row.placeText && `kde: ${entry.row.placeText}`,
                        entry.row.certainty && `istota: ${entry.row.certainty}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {status === 'done' ? (
                      <Chip tone="green">zapísané</Chip>
                    ) : status === 'rejected' ? (
                      <Chip>zamietnuté</Chip>
                    ) : (
                      <Chip tone="ochre">návrh</Chip>
                    )}
                    {editing && status === 'draft' ? (
                      <span className="flex gap-1">
                        <Btn
                          className="min-h-8 px-3"
                          variant="primary"
                          onClick={() => setConfirming(entry)}
                        >
                          Zapísať
                        </Btn>
                        <Btn
                          className="min-h-8 px-3"
                          onClick={() =>
                            void save(
                              [
                                {
                                  op: 'upsert',
                                  tab: 'zaznamy',
                                  row: { ...entry.row, status: 'zamietnuté' },
                                },
                              ],
                              `Rozhovor – ${narratorName}: záznam zamietnutý`,
                            )
                          }
                        >
                          Zahodiť
                        </Btn>
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        <aside className="flex max-w-[340px] min-w-0 flex-[1_1_280px] flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4">
            <h2 className="font-serif text-xl font-semibold text-kr-ink">Nahrávka</h2>
            {recordingMedia ? (
              <p className="flex items-center gap-2 text-sm text-kr-green">
                <Icon name="check" className="size-4" />
                Pripojená: {recordingMedia.title}
              </p>
            ) : (
              <>
                <p className="text-[13px] text-kr-muted">
                  Nahrávajte v telefóne. Po skončení nahrajte súbor do priečinka kroniky v Google
                  Drive a vložte odkaz.
                </p>
                {editing ? (
                  <>
                    <TextInput
                      label="Odkaz na Google Drive"
                      value={recording}
                      onChange={setRecording}
                      placeholder="https://drive.google.com/file/d/…"
                    />
                    <Btn
                      icon="link"
                      disabled={!recording.trim()}
                      onClick={() => void attachRecording()}
                    >
                      Pripojiť nahrávku
                    </Btn>
                  </>
                ) : null}
              </>
            )}
          </Card>
          <section className="grid grid-cols-3 gap-2 rounded-[20px] bg-kr-ochre-tint p-4 text-center">
            {[
              [
                entries.filter(
                  (entry) =>
                    !plain(entry.row.type).startsWith('nova') &&
                    !plain(entry.row.type).startsWith('otaz'),
                ).length,
                'faktov',
              ],
              [
                entries.filter((entry) => plain(entry.row.type).startsWith('nova')).length,
                'nových osôb',
              ],
              [
                entries.filter((entry) => plain(entry.row.type).startsWith('otaz')).length,
                'otázok',
              ],
            ].map(([value, label]) => (
              <div key={label}>
                <div className="font-serif text-[26px] font-semibold text-kr-ink">{value}</div>
                <div className="text-xs text-[#4d3812]">{label}</div>
              </div>
            ))}
          </section>
        </aside>
      </div>
      {confirming ? (
        <ConfirmEntry
          entry={confirming}
          interview={interview}
          onClose={() => setConfirming(null)}
        />
      ) : null}
      {answering ? (
        <QuestionEditor
          question={{
            ...family.questions.find((question) => question.id === answering)!,
            row: {
              ...family.questions.find((question) => question.id === answering)!.row,
              status: 'zodpovedaná',
              answerSource: `${narratorName}, ${dayLabel(interview.row.date)}`,
            },
          }}
          onClose={() => setAnswering(null)}
        />
      ) : null}
    </>
  )
}
