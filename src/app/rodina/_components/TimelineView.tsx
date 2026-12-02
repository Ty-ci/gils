'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useRef, useState } from 'react'

import { EventEditor } from '@/app/rodina/_components/editors'
import { PeopleChips, personHref, toneOf } from '@/app/rodina/_components/people'
import {
  Btn,
  Card,
  CenterDialog,
  Empty,
  Icon,
  PageTitle,
  Segmented,
  Select,
  SourceLine,
  useIsPhone,
  useWidth,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { yearRange } from '@/lib/rodina/fuzzyDate'
import {
  type EventType,
  eventTypeInfo,
  eventTypes,
  type FamilyEvent,
  lifeYears,
} from '@/lib/rodina/graph'

const laneColour = { accent: '#2e4a6b', clay: '#a4553a', ochre: '#a97a22' }
const LABEL_W = 200

export const TimelineView = () => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const params = useSearchParams()
  const [who, setWho] = useState(params.get('osoba') ? `p:${params.get('osoba')}` : '')
  const [types, setTypes] = useState<Set<EventType>>(new Set(eventTypes))
  const [scale, setScale] = useState<'storocie' | 'desatrocie'>('storocie')
  const [editingEvent, setEditingEvent] = useState<FamilyEvent | null | 'new'>(null)
  const [choosingTypes, setChoosingTypes] = useState(false)
  const isPhone = useIsPhone()
  const chartBox = useRef<HTMLDivElement>(null)
  const chartWidth = useWidth(chartBox)

  const people = useMemo(() => {
    if (who.startsWith('p:')) {
      return family.peopleList.filter((person) => person.id === who.slice(2))
    }
    if (who.startsWith('b:')) {
      return family.peopleList.filter((person) => person.branch === who.slice(2))
    }

    return family.peopleList
  }, [family, who])
  const ids = new Set(people.map((person) => person.id))

  const lanes = people
    .map((person) => ({ person, years: lifeYears(person) }))
    .filter(
      (lane): lane is { person: typeof lane.person; years: NonNullable<typeof lane.years> } =>
        lane.years !== null,
    )
  const history = family.events.filter((event) => event.type === 'dejiny' && yearRange(event.date))
  const now = new Date().getFullYear()
  const first = Math.floor(Math.min(now - 40, ...lanes.map((lane) => lane.years.start)) / 10) * 10
  const last = now + 4
  // Phones: no column of names (each name rides above its bar), and the
  // century view fits the screen's width instead of scrolling sideways.
  const labelW = isPhone ? 0 : LABEL_W
  const px =
    scale === 'desatrocie'
      ? 40
      : isPhone && chartWidth > 0
        ? Math.max(2, (chartWidth - 24) / (last - first))
        : 8
  const rowH = isPhone ? 50 : 46
  const x = (year: number) => labelW + (year - first) * px
  const TOP = isPhone ? 72 : 64
  const height = lanes.length * rowH + TOP + 26
  // History labels on two rows when they would collide.
  const labelRow = new Map<string, number>()
  const rowEnds = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY]
  history.forEach((event) => {
    const left = x(yearRange(event.date)?.start ?? 0)
    const row = rowEnds[0] < left ? 0 : rowEnds[1] < left ? 1 : 0
    rowEnds[row] = left + event.title.length * 6.4 + 12
    labelRow.set(event.id, row)
  })

  const events = family.events.filter(
    (event) =>
      !event.superseded &&
      types.has(event.type) &&
      Number.isFinite(event.year) &&
      (event.type === 'dejiny' || event.people.some((id) => ids.has(id))),
  )
  const decades = new Map<number, FamilyEvent[]>()
  events.forEach((event) => {
    const decade = Math.floor(event.year / 10) * 10
    decades.set(decade, [...(decades.get(decade) ?? []), event])
  })

  const toggle = (type: EventType) =>
    setTypes((current) => {
      const next = new Set(current)
      if (next.has(type)) {
        next.delete(type)
      } else {
        next.add(type)
      }

      return next
    })

  const typeChips = (
    <div role="group" aria-label="Typy udalostí" className="flex flex-wrap gap-1.5">
      {eventTypes.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={types.has(type)}
          onClick={() => toggle(type)}
          className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium md:min-h-9 ${
            types.has(type)
              ? 'border-kr-ink bg-kr-ink text-kr-card'
              : 'border-kr-line bg-kr-card text-kr-body'
          }`}
        >
          <Icon name={eventTypeInfo[type].icon} className="size-3.5" />
          {eventTypeInfo[type].label}
        </button>
      ))}
    </div>
  )

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-4 px-4 pt-5 pb-12 sm:px-8 md:gap-5 md:pt-6">
      <PageTitle
        title="Časová os rodiny"
        sub={`${people.length} osôb · ${events.length} udalostí`}
        actions={
          <>
            <Select
              label="Kto"
              value={who}
              onChange={setWho}
              className="min-w-56 max-md:min-w-0 max-md:flex-1"
              options={[
                { value: '', label: 'Celá rodina' },
                ...family.branches.map((branch) => ({
                  value: `b:${branch}`,
                  label: `Vetva: ${branch}`,
                })),
                ...family.peopleList.map((person) => ({
                  value: `p:${person.id}`,
                  label: person.name,
                })),
              ]}
            />
            {/* Phones: the nine event types in a sheet. */}
            <button
              type="button"
              onClick={() => setChoosingTypes(true)}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 self-end rounded-[10px] border border-kr-edge bg-kr-card px-3 text-sm font-semibold text-kr-body md:hidden"
            >
              <Icon name="layers" className="size-4" />
              Typy
              <span
                className={`rounded-full px-1.5 text-[11px]/[18px] ${
                  types.size < eventTypes.length ? 'bg-kr-ink text-kr-card' : 'bg-kr-paper text-kr-muted'
                }`}
              >
                {types.size < eventTypes.length ? `${types.size}/${eventTypes.length}` : 'všetky'}
              </span>
            </button>
            {editing ? (
              <Btn
                variant="primary"
                icon="plus"
                className="self-end max-md:w-full"
                onClick={() => setEditingEvent('new')}
              >
                Udalosť
              </Btn>
            ) : null}
          </>
        }
      />
      <div className="max-md:hidden">{typeChips}</div>
      <CenterDialog
        isOpen={choosingTypes}
        onClose={() => setChoosingTypes(false)}
        title="Ktoré udalosti ukázať"
      >
        <div className="flex flex-col gap-5">
          {typeChips}
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setTypes(new Set(eventTypes))}>
              Všetky
            </Btn>
            <Btn variant="primary" className="flex-1" onClick={() => setChoosingTypes(false)}>
              Hotovo
            </Btn>
          </div>
        </div>
      </CenterDialog>

      <Card aria-label="Životy v čase" className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-kr-line px-4 py-3">
          <span className="font-semibold text-kr-ink">Životy v čase</span>
          <span className="text-[13px] text-kr-muted max-md:hidden">
            Kliknutím na meno otvoríte osobu
          </span>
          <div className="ml-auto">
            <Segmented
              size="sm"
              label="Mierka"
              value={scale}
              onChange={setScale}
              options={[
                { value: 'storocie', label: 'Storočie', icon: 'layers' },
                { value: 'desatrocie', label: 'Desaťročie', icon: 'calendar' },
              ]}
            />
          </div>
        </div>
        <div ref={chartBox} className="overflow-x-auto p-4 max-md:px-3">
          {lanes.length === 0 ? (
            <Empty>Nikto z vybraných nemá zapísaný dátum narodenia.</Empty>
          ) : (
            <div
              className="relative"
              style={{ width: x(last) + (px < 5 ? 4 : 20), height: height + 28 }}
            >
              {history.map((event) => {
                const range = yearRange(event.date)
                if (!range) {
                  return null
                }

                return (
                  <div key={event.id}>
                    <div
                      aria-hidden="true"
                      className="absolute top-0 border-l border-kr-ochre/40 bg-kr-ochre/10"
                      style={{
                        left: x(range.start),
                        width: Math.max(3, (range.end - range.start) * px),
                        height,
                      }}
                    />
                    <span
                      className="absolute text-[11px] font-semibold whitespace-nowrap text-kr-ochre-ink"
                      style={{
                        left: x(range.start) + 4,
                        top: 2 + (labelRow.get(event.id) ?? 0) * 16,
                      }}
                    >
                      {event.title}
                    </span>
                  </div>
                )
              })}
              {Array.from(
                { length: Math.ceil((last - first) / 10) + 1 },
                (_, index) => first + index * 10,
              ).map((year) => (
                <div key={year}>
                  <div
                    aria-hidden="true"
                    className="absolute w-px bg-kr-line"
                    style={{ left: x(year), top: 40, height: height - 40 }}
                  />
                  {/* Labels only every n-th decade when they'd touch. */}
                  {((year - first) / 10) % Math.ceil(44 / (px * 10)) === 0 ? (
                    <span
                      className="absolute w-10 -translate-x-1/2 text-center text-xs text-kr-muted tabular-nums"
                      style={{ left: x(year), top: height + 6 }}
                    >
                      {year}
                    </span>
                  ) : null}
                </div>
              ))}
              <div
                aria-hidden="true"
                className="absolute w-0.5 bg-kr-accent"
                style={{ left: x(now), top: 36, height: height - 36 }}
              />
              <span
                className="absolute text-[11px] font-semibold text-kr-accent"
                style={{ left: x(now) - 14, top: 34 }}
              >
                dnes
              </span>
              {lanes.map(({ person, years }, index) => {
                const top = TOP + index * rowH
                const colour = laneColour[toneOf(family, person)]
                const own = family.events.filter(
                  (event) =>
                    !event.superseded &&
                    event.people.includes(person.id) &&
                    types.has(event.type) &&
                    Number.isFinite(event.year),
                )

                return (
                  <div key={person.id}>
                    <Link
                      href={personHref(person.id)}
                      className={`absolute flex items-center gap-2 truncate rounded-lg text-sm font-medium text-kr-body hover:bg-kr-paper ${
                        isPhone ? 'h-6 px-0.5 text-[13px] whitespace-nowrap' : 'h-8 px-2'
                      }`}
                      style={
                        isPhone
                          ? {
                              // Above the bar, kept on screen when the bar starts near the end.
                              left: Math.max(0, Math.min(x(years.start), x(last) - 150)),
                              top: top - 24,
                            }
                          : { left: 0, top: top - 6, width: LABEL_W - 8 }
                      }
                    >
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: colour }}
                      />
                      <span className="truncate">{person.name}</span>
                    </Link>
                    <div
                      className={`absolute h-5 rounded-[10px] ${person.uncertain ? 'opacity-70' : 'opacity-90'}`}
                      style={{
                        left: x(years.start),
                        top,
                        width: Math.max(6, (years.end - years.start) * px),
                        background:
                          years.open && person.living
                            ? `linear-gradient(90deg, ${colour} 85%, transparent)`
                            : colour,
                      }}
                    />
                    {own.map((event) =>
                      // A squeezed century (phones): plain dots, icons would pile up.
                      px < 5 ? (
                        <span
                          key={event.id}
                          title={`${event.dateLabel} – ${event.title || eventTypeInfo[event.type].label}`}
                          className="absolute size-2.5 rounded-full border-[1.5px] bg-kr-card"
                          style={{ left: x(event.year) - 5, top: top + 5, borderColor: colour }}
                        />
                      ) : (
                        <span
                          key={event.id}
                          title={`${event.dateLabel} – ${event.title || eventTypeInfo[event.type].label}`}
                          className="absolute flex size-[22px] items-center justify-center rounded-full border-[1.5px] bg-kr-card"
                          style={{
                            left: x(event.year) - 11,
                            top: top - 1,
                            borderColor: colour,
                            color: colour,
                          }}
                        >
                          <Icon name={eventTypeInfo[event.type].icon} className="size-3" />
                        </span>
                      ),
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Card>

      {/* Phones: the decades as a strip under the top bar, in place of the side card. */}
      <nav
        aria-label="Prejsť na obdobie"
        className="sticky top-[57px] z-30 -mx-4 -mb-3 flex gap-1.5 overflow-x-auto bg-kr-paper/95 px-4 py-2 backdrop-blur-sm sm:-mx-8 sm:px-8 md:hidden"
      >
        {[...decades.keys()].map((decade) => (
          <a
            key={decade}
            href={`#d${decade}`}
            className="flex min-h-9 shrink-0 items-center rounded-full border border-kr-line bg-kr-card px-3 text-[13px] font-medium text-kr-body tabular-nums"
          >
            {decade}
          </a>
        ))}
      </nav>
      <div className="flex flex-wrap items-start gap-6">
        <section aria-label="Udalosti" className="flex min-w-0 flex-[999_1_640px] flex-col gap-4">
          {[...decades.entries()].map(([decade, list]) => (
            <div key={decade} id={`d${decade}`} className="flex scroll-mt-32 flex-col gap-2.5">
              <h2 className="mt-2 font-serif text-[28px] font-semibold text-kr-ink">
                {decade}. roky
              </h2>
              <ol className="flex flex-col gap-2.5">
                {list.map((event) =>
                  event.type === 'dejiny' ? (
                    <li
                      key={event.id}
                      className="flex items-center gap-3.5 rounded-xl bg-kr-ochre-tint px-4 py-2.5 text-[#4d3812]"
                    >
                      <span className="w-14 font-serif font-semibold tabular-nums">
                        {event.dateLabel.slice(0, 9)}
                      </span>
                      <Icon name="book" className="size-4" />
                      <span className="text-sm">{event.title}</span>
                      <span className="ml-auto text-xs">dejinný kontext</span>
                    </li>
                  ) : (
                    <li
                      key={event.id}
                      className="flex flex-wrap items-start gap-3.5 rounded-[14px] border border-kr-line bg-kr-card p-4"
                    >
                      <span className="w-14 font-serif text-xl/tight font-semibold text-kr-ink tabular-nums">
                        {event.dateLabel.replace(
                          /^.*?(\d{4}).*$/,
                          event.date.precision === 'približne' ? '~$1' : '$1',
                        )}
                      </span>
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-kr-accent text-kr-accent ${event.uncertain ? 'border-dashed' : ''}`}
                      >
                        <Icon name={eventTypeInfo[event.type].icon} className="size-4" />
                      </span>
                      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
                        <span className="font-semibold text-kr-ink">
                          {eventTypeInfo[event.type].label}
                          {event.title ? `: ${event.title}` : ''}
                          {event.conflict ? (
                            <span className="ml-2 text-xs font-medium text-kr-ochre-ink">
                              (2 verzie)
                            </span>
                          ) : null}
                        </span>
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-kr-muted">
                          <PeopleChips ids={event.people} />
                          {event.place ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon name="pin" className="size-3.5" />
                              {event.place.name}
                            </span>
                          ) : null}
                        </span>
                        {event.source ? <SourceLine>{event.source.label}</SourceLine> : null}
                      </div>
                      {editing ? (
                        <button
                          type="button"
                          aria-label="Upraviť udalosť"
                          onClick={() => setEditingEvent(event)}
                          className="cursor-pointer rounded-lg p-1.5 text-kr-muted hover:bg-kr-paper"
                        >
                          <Icon name="edit" className="size-4" />
                        </button>
                      ) : null}
                    </li>
                  ),
                )}
              </ol>
            </div>
          ))}
        </section>
        <aside className="sticky top-28 flex max-w-[360px] flex-[1_1_280px] flex-col gap-4 max-md:hidden">
          <Card className="p-5">
            <h2 className="mb-3 font-serif text-xl font-semibold text-kr-ink">Prejsť na obdobie</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {[...decades.keys()].map((decade) => (
                <a
                  key={decade}
                  href={`#d${decade}`}
                  className="flex min-h-10 items-center justify-center rounded-[10px] border border-kr-line text-[13px] font-medium text-kr-body tabular-nums hover:border-kr-edge"
                >
                  {decade}
                </a>
              ))}
            </div>
          </Card>
        </aside>
      </div>
      {editingEvent ? (
        <EventEditor
          event={editingEvent === 'new' ? null : editingEvent}
          onClose={() => setEditingEvent(null)}
        />
      ) : null}
    </div>
  )
}
