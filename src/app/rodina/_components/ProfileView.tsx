'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import {
  AddRelativeDialog,
  EventEditor,
  PersonEditor,
  type RelativeKind,
} from '@/app/rodina/_components/editors'
import { certaintyChip } from '@/app/rodina/_components/fields'
import { fanOut, MapCanvas } from '@/app/rodina/_components/MapCanvas'
import { MediaSection } from '@/app/rodina/_components/media'
import { PersonRow, portraitOf, toneDot, toneOf, toneText } from '@/app/rodina/_components/people'
import { QuestionCard, QuestionEditor } from '@/app/rodina/_components/questions'
import { Btn, BtnLink, Card, Chip, Empty, Icon, SourceLine } from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { formatFuzzy } from '@/lib/rodina/fuzzyDate'
import {
  childrenOf,
  eventsOf,
  eventTypeInfo,
  type FamilyEvent,
  gapsOf,
  mediaOf,
  parentsOf,
  partnersOf,
  questionsAbout,
  relationLabel,
  siblingsOf,
  staysOf,
} from '@/lib/rodina/graph'

const ConflictBox = ({ event }: { event: FamilyEvent }) => {
  const { editing, save } = useFamilyContext()
  const [asking, setAsking] = useState(false)
  const all = [event, ...event.versions]

  // Shows at once; a failed save puts the versions back and says why.
  const choose = (chosen: FamilyEvent) =>
    void save(
      all.map((version) => ({
        op: 'upsert' as const,
        tab: 'udalosti' as const,
        row: { ...version.row, valid: version === chosen ? 'áno' : '' },
      })),
      `${eventTypeInfo[event.type].label}: platná verzia ${chosen.dateLabel}`,
    )

  return (
    <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-kr-ochre bg-kr-ochre-tint px-3.5 py-3">
      <p className="text-[13px] font-semibold text-kr-ochre-ink">
        {all.length} verzie – zatiaľ nerozhodnuté
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2.5">
        {all.map((version) => (
          <div
            key={version.id}
            className="flex flex-col gap-1 rounded-[10px] bg-kr-card px-3 py-2.5"
          >
            <span className="font-semibold text-kr-ink">
              {[version.dateLabel, version.place?.name].filter(Boolean).join(', ') || '—'}
            </span>
            {version.source ? (
              <SourceLine>{version.source.label}</SourceLine>
            ) : (
              <SourceLine>bez zdroja</SourceLine>
            )}
            {editing ? (
              <Btn
                variant="ghost"
                className="min-h-8 self-start px-0"
                onClick={() => choose(version)}
              >
                Označiť ako platnú
              </Btn>
            ) : null}
          </div>
        ))}
      </div>
      {editing ? (
        <Btn
          variant="ghost"
          icon="help"
          className="min-h-8 self-start px-0"
          onClick={() => setAsking(true)}
        >
          Pridať otázku
        </Btn>
      ) : null}
      {asking ? (
        <QuestionEditor
          initial={{
            question: `Ktorá verzia platí: ${all.map((version) => version.dateLabel).join(' alebo ')}?`,
            about: event.people.join(','),
            origin: 'konflikt zdrojov',
          }}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </div>
  )
}

const LifePath = ({ personId }: { personId: string }) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [editingEvent, setEditingEvent] = useState<FamilyEvent | null | 'new'>(null)
  const events = eventsOf(family, personId)
  const person = family.people.get(personId)
  const tone = toneOf(family, person)
  const colour =
    tone === 'clay'
      ? 'border-kr-clay text-kr-clay'
      : tone === 'accent'
        ? 'border-kr-accent text-kr-accent'
        : 'border-kr-ochre text-kr-ochre-ink'

  return (
    <Card id="cesta" className="px-6 pt-6 pb-2">
      <div className="mb-4 flex flex-wrap items-baseline gap-3">
        <h2 className="font-serif text-[26px] font-semibold text-kr-ink">Životná cesta</h2>
        <span className="text-[13px] text-kr-muted">Udalosti, miesta a kto ich povedal</span>
        <span className="ml-auto flex gap-2">
          {editing ? (
            <Btn icon="plus" onClick={() => setEditingEvent('new')}>
              Udalosť
            </Btn>
          ) : null}
          <BtnLink href={`/rodina/os?osoba=${encodeURIComponent(personId)}`} variant="ghost">
            Na časovej osi
          </BtnLink>
        </span>
      </div>
      {events.length === 0 ? (
        <div className="pb-5">
          <Empty>Zatiaľ žiadne udalosti.</Empty>
        </div>
      ) : (
        <ol>
          {events.map((event, index) => (
            <li
              key={event.id}
              className="grid grid-cols-[64px_36px_minmax(0,1fr)] gap-x-3 max-sm:grid-cols-[36px_minmax(0,1fr)]"
            >
              <div className="pt-2 text-right font-serif text-lg/none font-semibold text-kr-ink tabular-nums max-sm:hidden">
                {formatFuzzy(event.date, { short: true }) || '?'}
              </div>
              <div className="flex flex-col items-center">
                <span
                  className={`flex size-9 items-center justify-center rounded-full border-[1.5px] bg-kr-card ${colour} ${event.uncertain ? 'border-dashed' : ''}`}
                >
                  <Icon name={eventTypeInfo[event.type].icon} className="size-[17px]" />
                </span>
                {index < events.length - 1 ? (
                  <span className="min-h-6 w-0.5 flex-1 bg-kr-line" />
                ) : null}
              </div>
              <div className="pt-1.5 pb-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-kr-ink">
                    {event.title || eventTypeInfo[event.type].label}
                  </span>
                  <span className="text-sm text-kr-muted sm:hidden">{event.dateLabel}</span>
                  {certaintyChip(event.certainty)}
                  {event.date.precision === 'približne' ? <Chip tone="clay">približne</Chip> : null}
                  {editing ? (
                    <button
                      type="button"
                      aria-label="Upraviť udalosť"
                      onClick={() => setEditingEvent(event)}
                      className="ml-auto cursor-pointer rounded-lg p-1.5 text-kr-muted hover:bg-kr-paper"
                    >
                      <Icon name="edit" className="size-4" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-kr-muted">
                  <span className="max-sm:hidden">{event.dateLabel}</span>
                  {event.place ? (
                    <span className="flex items-center gap-1">
                      <Icon name="pin" className="size-3.5" />
                      {event.place.name}
                    </span>
                  ) : null}
                  {event.people.length > 1 ? (
                    <span>
                      s{' '}
                      {event.people
                        .filter((id) => id !== personId)
                        .map((id) => family.people.get(id)?.name ?? id)
                        .join(', ')}
                    </span>
                  ) : null}
                </div>
                {event.row.description ? (
                  <p className="mt-1.5 max-w-[62ch]">{event.row.description}</p>
                ) : null}
                {event.source ? (
                  <div className="mt-1.5">
                    <SourceLine>{event.source.label}</SourceLine>
                  </div>
                ) : null}
                {event.conflict ? <ConflictBox event={event} /> : null}
              </div>
            </li>
          ))}
        </ol>
      )}
      {editingEvent ? (
        <EventEditor
          event={editingEvent === 'new' ? null : editingEvent}
          initial={{ people: personId }}
          onClose={() => setEditingEvent(null)}
        />
      ) : null}
    </Card>
  )
}

const MiniMap = ({ personId }: { personId: string }) => {
  const family = useFamily()
  const stays = staysOf(family, personId)
  const person = family.people.get(personId)
  const colour =
    toneOf(family, person) === 'clay'
      ? '#a4553a'
      : toneOf(family, person) === 'accent'
        ? '#2e4a6b'
        : '#a97a22'
  const points = useMemo(
    () =>
      fanOut(
        [...new Map(stays.map((stay) => [stay.place.id, stay])).values()].map((stay) => ({
          id: stay.place.id,
          lat: stay.place.lat as number,
          lng: stay.place.lng as number,
          color: colour,
          label: stay.place.name,
        })),
      ),
    [stays, colour],
  )
  const lines = useMemo(
    () =>
      stays.length > 1
        ? [
            {
              id: 'route',
              color: colour,
              coordinates: stays.map(
                (stay) => [stay.place.lng, stay.place.lat] as [number, number],
              ),
            },
          ]
        : [],
    [stays, colour],
  )

  if (stays.length === 0) {
    return null
  }

  return (
    <Card className="overflow-hidden">
      <div className="h-[230px] bg-[#e8eef0]">
        <MapCanvas
          points={points}
          lines={lines}
          fitKey={personId}
          label={`Kde žil(a) ${person?.name ?? ''}`}
          interactive={false}
        />
      </div>
      <div className="flex items-center gap-2 px-4 py-3">
        <span className="font-semibold text-kr-ink">Kde žil(a)</span>
        <Link
          href={`/rodina/mapa?osoby=${encodeURIComponent(personId)}`}
          className="ml-auto text-sm font-medium text-kr-accent"
        >
          Otvoriť mapu
        </Link>
      </div>
    </Card>
  )
}

const FamilyList = ({ personId }: { personId: string }) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [adding, setAdding] = useState<RelativeKind | null>(null)
  const person = family.people.get(personId)
  const groups: [string, string[], RelativeKind][] = [
    ['Rodičia', parentsOf(family, personId), 'rodic'],
    ['Partner', partnersOf(family, personId), 'partner'],
    ['Deti', childrenOf(family, personId), 'dieta'],
    ['Súrodenci', siblingsOf(family, personId), 'surodenec'],
  ]

  return (
    <Card className="px-3.5 py-4">
      <h2 className="mx-2 mb-1 font-serif text-xl font-semibold text-kr-ink">Rodina</h2>
      {groups.map(([title, ids, kind]) =>
        ids.length || editing ? (
          <div key={title}>
            <div className="mx-2 mt-3 mb-0.5 flex items-center text-[11px] font-semibold tracking-[0.08em] text-kr-muted uppercase">
              {title}
              {editing ? (
                <button
                  type="button"
                  onClick={() => setAdding(kind)}
                  aria-label={`Pridať: ${title}`}
                  className="ml-auto cursor-pointer rounded-md p-1 text-kr-accent hover:bg-kr-accent-tint"
                >
                  <Icon name="plus" className="size-4" />
                </button>
              ) : null}
            </div>
            {ids.map((id) => {
              const relative = family.people.get(id)

              return relative ? (
                <PersonRow key={id} person={relative} note={relationLabel(family, personId, id)} />
              ) : null
            })}
          </div>
        ) : null,
      )}
      {adding && person ? (
        <AddRelativeDialog person={person} kind={adding} onClose={() => setAdding(null)} />
      ) : null}
    </Card>
  )
}

const QuestionsBox = ({ personId }: { personId: string }) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [editingQuestion, setEditingQuestion] = useState<
    'new' | null | ReturnType<typeof questionsAbout>[number]
  >(null)
  const questions = questionsAbout(family, personId)
  const open = questions.filter((question) => question.open)
  const person = family.people.get(personId)
  const gaps = person ? gapsOf(family, person) : null

  return (
    <section id="otazky" className="flex flex-col gap-3 rounded-[20px] bg-kr-clay-tint px-5 py-4">
      <h2 className="font-serif text-xl font-semibold text-[#5e2c1b]">Čo ešte nevieme</h2>
      {gaps && gaps.missing.length ? (
        <p className="text-sm text-kr-clay-ink">Chýba: {gaps.missing.join(', ')}.</p>
      ) : null}
      {open.length ? (
        <ul className="flex flex-col gap-2">
          {open.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              onOpen={editing ? () => setEditingQuestion(question) : undefined}
            />
          ))}
        </ul>
      ) : null}
      {editing ? (
        <Btn
          variant="danger"
          icon="plus"
          className="self-start"
          onClick={() => setEditingQuestion('new')}
        >
          Pridať otázku
        </Btn>
      ) : null}
      {editingQuestion ? (
        <QuestionEditor
          question={editingQuestion === 'new' ? null : editingQuestion}
          initial={{ about: personId }}
          onClose={() => setEditingQuestion(null)}
        />
      ) : null}
    </section>
  )
}

const Story = ({ text }: { text: string }) => (
  <div className="flex max-w-[65ch] flex-col gap-3">
    {text
      .split(/\n\s*\n/)
      .filter(Boolean)
      .map((paragraph, index) =>
        /^\*.*\*$/.test(paragraph.trim()) ? (
          // eslint-disable-next-line react/no-array-index-key
          <p key={index} className="text-sm text-kr-muted italic">
            {paragraph.trim().slice(1, -1)}
          </p>
        ) : (
          // eslint-disable-next-line react/no-array-index-key
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ),
      )}
  </div>
)

export const ProfileView = ({ id }: { id: string }) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [editingPerson, setEditingPerson] = useState(false)
  const person = family.people.get(id)

  if (!person) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-serif text-3xl font-semibold text-kr-ink">
          Táto osoba v kronike nie je
        </h1>
        <p className="mt-3">Možno bola zmazaná alebo sa zmenilo jej ID v tabuľke.</p>
        <BtnLink href="/rodina/ludia" className="mt-6">
          Zoznam ľudí
        </BtnLink>
      </div>
    )
  }

  const tone = toneOf(family, person)
  const portrait = portraitOf(family, person, 600)
  const media = mediaOf(family, id)
  const places = new Set(
    eventsOf(family, id)
      .map((event) => event.place?.id)
      .filter(Boolean),
  )
  const gaps = gapsOf(family, person)
  const full = (event: FamilyEvent | null) =>
    event ? [event.dateLabel, event.place?.name].filter(Boolean).join(' ') : ''

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-4 px-4 pt-4 pb-12 sm:px-8 md:gap-6 md:pt-5">
      <nav aria-label="Omrvinky" className="flex min-w-0 gap-2 text-[13px] text-kr-muted *:shrink-0 [&>*:last-child]:shrink [&>*:last-child]:truncate">
        <Link
          href={`/rodina?osoba=${encodeURIComponent(id)}`}
          className="text-kr-accent underline-offset-2 hover:underline"
        >
          Strom
        </Link>
        <span aria-hidden="true">/</span>
        {person.branch ? (
          <>
            <span>{person.branch}</span>
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span className="text-kr-ink">{person.name}</span>
      </nav>

      <Card className="flex flex-wrap items-start gap-7 p-7 max-md:gap-4 max-sm:p-5">
        {/* Phones: a small portrait, and no empty placeholder taking half the screen. */}
        <div
          className={`flex h-[220px] w-[180px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-kr-photo text-[#8c7d66] max-md:h-[120px] max-md:w-[96px] ${
            portrait ? '' : 'max-md:hidden'
          }`}
        >
          {portrait ? (
            <img
              src={portrait}
              alt={`Portrét: ${person.name}`}
              className="size-full object-cover"
            />
          ) : (
            <Icon name="photo" className="size-8" />
          )}
        </div>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
          {person.branch ? (
            <p
              className={`flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] uppercase ${toneText[tone]}`}
            >
              <span className={`size-2 rounded-full ${toneDot[tone]}`} />
              {person.branch}
            </p>
          ) : null}
          <h1 className="font-serif text-5xl/[1.05] font-semibold tracking-[-0.015em] text-kr-ink max-md:text-4xl">
            {person.name}
          </h1>
          <p className="text-[17px] text-kr-body">
            {[
              person.row.birthSurname && `rod. ${person.row.birthSurname}`,
              person.row.nickname && `„${person.row.nickname}“`,
              full(person.birth) && `* ${full(person.birth)}`,
              full(person.death) && `† ${full(person.death)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {person.row.quote ? (
            <p className="mt-1 max-w-[60ch] font-serif text-[19px]/normal text-kr-body italic">
              „{person.row.quote}“
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {editing ? (
              <Btn variant="primary" icon="edit" onClick={() => setEditingPerson(true)}>
                Upraviť
              </Btn>
            ) : null}
            <BtnLink
              href={`/rodina/rozhovory?rozpravac=${encodeURIComponent(person.living ? id : '')}`}
              icon="mic"
            >
              Nový rozhovor
            </BtnLink>
            <BtnLink href={`/rodina?osoba=${encodeURIComponent(id)}`} icon="tree">
              V strome
            </BtnLink>
          </div>
        </div>
        <dl className="grid flex-[0_1_300px] grid-cols-2 gap-x-5 gap-y-4 rounded-[14px] bg-kr-paper px-5 py-4">
          <div>
            <dt className="text-xs text-kr-muted">Udalostí</dt>
            <dd className="font-semibold text-kr-ink">{eventsOf(family, id).length}</dd>
          </div>
          <div>
            <dt className="text-xs text-kr-muted">Miest</dt>
            <dd className="font-semibold text-kr-ink">{places.size}</dd>
          </div>
          <div>
            <dt className="text-xs text-kr-muted">Médií</dt>
            <dd className="font-semibold text-kr-ink">{media.length}</dd>
          </div>
          <div>
            <dt className="text-xs text-kr-muted">Úplnosť</dt>
            <dd className="font-semibold text-kr-ink">{gaps.score} %</dd>
          </div>
        </dl>
      </Card>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_620px] flex-col gap-6">
          {person.row.story ? (
            <Card className="p-6">
              <h2 className="mb-3 font-serif text-[26px] font-semibold text-kr-ink">Príbeh</h2>
              <Story text={person.row.story} />
            </Card>
          ) : null}
          <LifePath personId={id} />
          <MediaSection items={media} personId={id} />
        </div>
        <aside className="flex max-w-[420px] min-w-0 flex-[1_1_320px] flex-col gap-5">
          <MiniMap personId={id} />
          <FamilyList personId={id} />
          <QuestionsBox personId={id} />
        </aside>
      </div>
      {editingPerson ? (
        <PersonEditor person={person} onClose={() => setEditingPerson(false)} />
      ) : null}
    </div>
  )
}
