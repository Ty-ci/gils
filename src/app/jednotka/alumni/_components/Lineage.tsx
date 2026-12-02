'use client'

// „Kto bol kto“: every role as a lane of bars across the years, grouped by
// zbor and oddiel down to the družiny's radcovia. A bar ending where the next
// begins is a handover. Highlighting a person traces their way up through
// the roles; picking a year lists the whole leadership of that year and the
// generation that was in the troop then. On phones the same data reads as a
// relay („štafeta“) of one role, or as one year's leadership.

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'

import { PersonSelect } from '@/app/jednotka/alumni/_components/editors'
import { personHref } from '@/app/jednotka/alumni/_components/PersonBits'
import { Empty, Icon, PageHead } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import {
  type Alumni,
  formatInterval,
  holderName,
  inTroopIn,
  type Lane,
  leadershipIn,
  type RoleHeld,
} from '@/lib/alumni/model'

const PX = 32
const LANE_H = 40
const HEAD_H = 42
const LABEL_W = 200
const AXIS_H = 40

type View = 'pasy' | 'stafeta' | 'rok'
type Level = Lane['level']

const barStyle = (bar: RoleHeld, lane: Lane, color: string, highlight: string): React.CSSProperties => {
  if (!bar.holder.personId && bar.span.open) {
    return {
      background: 'repeating-linear-gradient(135deg, #d9cfb8 0 4px, var(--al-paper) 4px 8px)',
      border: '1px solid #a89f88',
      color: 'var(--al-muted)',
      fontWeight: 500,
    }
  }
  if (highlight && bar.holder.personId === highlight) {
    return { background: 'var(--al-orange)', color: '#fff8ee', border: '2px solid var(--al-ink)' }
  }
  const lead = lane.level !== 'družina'
  const dim = highlight ? 0.55 : 1

  return lead
    ? { background: color, color: 'var(--al-paper)', opacity: 0.92 * dim }
    : { background: 'var(--al-card)', border: `1.5px solid ${color}`, color: 'var(--al-ink)', opacity: dim }
}

const Chart = ({
  alumni,
  levels,
  highlight,
  year,
  setYear,
  setHighlight,
}: {
  alumni: Alumni
  levels: Level[]
  highlight: string
  year: number
  setYear: (year: number) => void
  setHighlight: (id: string) => void
}) => {
  const first = alumni.firstYear
  const last = alumni.lastYear + 1
  const width = (last - first) * PX
  const x = (value: number) => (value - first) * PX
  const ticks = Array.from({ length: Math.floor((last - first) / 5) + 1 }, (_, i) => first + i * 5)

  // Lanes with their vertical position, for the highlighted person's path.
  const rows: { group: Alumni['groups'][number]; lanes: { lane: Lane; y: number }[] }[] = []
  let y = AXIS_H
  alumni.groups.forEach((group) => {
    const lanes = group.lanes.filter((lane) => levels.includes(lane.level))
    if (!lanes.length) {
      return
    }
    y += HEAD_H
    rows.push({ group, lanes: lanes.map((lane, index) => ({ lane, y: y + index * LANE_H })) })
    y += lanes.length * LANE_H
  })
  const height = y + 8
  const laneY = new Map(rows.flatMap((row) => row.lanes.map(({ lane, y: top }) => [lane.key, top] as const)))
  const steps = highlight
    ? (alumni.byId.get(highlight)?.roles ?? [])
        .filter((role) => laneY.has(role.laneKey))
        .sort((a, b) => a.span.from - b.span.from)
    : []

  return (
    <div className="overflow-x-auto">
      <div className="relative" style={{ width: LABEL_W + width + 16, height }}>
        {/* Axis: click a year to see its leadership. */}
        <div className="absolute top-0 border-b-[1.5px] border-(--al-ink)" style={{ left: 0, width: LABEL_W + width + 16, height: AXIS_H }} />
        {ticks.map((tick) => (
          <span key={tick} aria-hidden="true" className="absolute w-px bg-[#d9cfb8]" style={{ left: LABEL_W + x(tick), top: AXIS_H, bottom: 8 }} />
        ))}
        {Array.from({ length: last - first }, (_, i) => first + i).map((each) => (
          <button
            key={each}
            type="button"
            onClick={() => setYear(each)}
            aria-label={`Rok ${each}`}
            className="al-mono absolute top-0 flex cursor-pointer items-end justify-center bg-transparent pb-1.5 text-xs text-(--al-muted) hover:bg-(--al-green-tint)"
            style={{ left: LABEL_W + x(each), width: PX, height: AXIS_H }}
          >
            {each % 5 === first % 5 ? each : ''}
          </button>
        ))}

        {rows.map(({ group, lanes }) => (
          <div key={group.label}>
            <div
              className="al-display absolute flex items-center gap-2 px-3 text-xs font-bold tracking-[0.14em] uppercase"
              style={{ top: lanes[0].y - HEAD_H + 8, height: HEAD_H - 8, left: 0 }}
            >
              <span aria-hidden="true" className="size-2.5" style={{ background: group.color }} />
              {group.label}
            </div>
            {lanes.map(({ lane, y: top }) => (
              <div key={lane.key}>
                <div className="absolute border-t border-dashed border-[#d2c7ae]" style={{ top, left: 0, width: LABEL_W + width, height: LANE_H }} />
                <div
                  className="absolute flex items-center truncate pr-3 pl-[30px] text-sm"
                  style={{ top, left: 0, width: LABEL_W, height: LANE_H }}
                  title={lane.label}
                >
                  {lane.label}
                </div>
                {lane.bars.map((bar) => {
                  const name = holderName(alumni, bar.holder)
                  const style = barStyle(bar, lane, lane.unit?.color ?? group.color, highlight)
                  const common = {
                    title: `${name} · ${formatInterval(bar.span)}`,
                    className:
                      'al-display absolute box-border flex items-center overflow-hidden rounded-[3px] px-1.5 text-[13px] font-semibold whitespace-nowrap no-underline',
                    style: {
                      top: top + 7,
                      height: 26,
                      left: LABEL_W + x(bar.span.from) + 1,
                      width: Math.max(6, (bar.span.to - bar.span.from) * PX - 2),
                      ...style,
                    },
                  }

                  return bar.holder.personId ? (
                    <button
                      key={bar.id}
                      type="button"
                      {...common}
                      className={`${common.className} cursor-pointer`}
                      onClick={() => setHighlight(bar.holder.personId === highlight ? '' : (bar.holder.personId ?? ''))}
                    >
                      {name}
                    </button>
                  ) : (
                    <span key={bar.id} {...common}>
                      {name}
                    </span>
                  )
                })}
              </div>
            ))}
          </div>
        ))}

        {/* The highlighted person's way up: a dashed line between consecutive roles. */}
        {steps.slice(1).map((step, index) => {
          const previous = steps[index]
          const a = laneY.get(previous.laneKey) ?? 0
          const b = laneY.get(step.laneKey) ?? 0
          if (a === b) {
            return null
          }

          return (
            <span
              key={step.id}
              aria-hidden="true"
              className="absolute border-l-2 border-dashed border-(--al-orange)"
              style={{ left: LABEL_W + x(step.span.from) - 1, top: Math.min(a, b) + 33, height: Math.abs(a - b) - 26 }}
            />
          )
        })}

        {/* The chosen year. */}
        <span aria-hidden="true" className="pointer-events-none absolute w-0.5 bg-(--al-ink)" style={{ left: LABEL_W + x(year + 0.5), top: 0, bottom: 8 }} />
        <span
          aria-hidden="true"
          className="al-mono pointer-events-none absolute rounded-[3px] bg-(--al-ink) px-1.5 py-0.5 text-xs font-semibold text-(--al-paper)"
          style={{ left: LABEL_W + x(year + 0.5) + 6, top: 6 }}
        >
          {year}
        </span>
      </div>
    </div>
  )
}

const YearPanel = ({ alumni, year, setYear }: { alumni: Alumni; year: number; setYear: (year: number) => void }) => {
  const { setAudience } = useAlumniContext()
  const router = useRouter()
  const leaders = leadershipIn(alumni, year)
  const generation = inTroopIn(alumni, year)

  return (
    <aside aria-label={`Rok ${year}`} className="al-card al-lifted flex flex-col gap-3.5 p-5">
      <div className="flex items-center justify-between">
        <h2 className="al-display m-0 text-[28px] font-bold">Rok {year}</h2>
        <div className="flex gap-1">
          <button type="button" aria-label="Predchádzajúci rok" className="al-btn size-11 p-0" onClick={() => setYear(year - 1)} disabled={year <= alumni.firstYear}>
            ‹
          </button>
          <button type="button" aria-label="Nasledujúci rok" className="al-btn size-11 p-0" onClick={() => setYear(year + 1)} disabled={year >= alumni.lastYear}>
            ›
          </button>
        </div>
      </div>
      <span className="al-mono text-xs text-(--al-muted)">Vedenie v tomto roku</span>
      {leaders.length ? (
        <ul className="m-0 list-none p-0 text-sm">
          {leaders.map(({ lane, bar }) => (
            <li key={lane.key} className="flex justify-between gap-3 border-b border-dashed border-(--al-line) py-1.5">
              <span className="text-(--al-body)">
                {lane.label}
                {lane.level === 'oddiel' && lane.unit ? ` · ${lane.unit.name.replace(/^\d+\.\s*/, '')}` : ''}
              </span>
              {bar.holder.personId ? (
                <Link href={personHref(bar.holder.personId)} className="al-display shrink-0 font-semibold no-underline">
                  {holderName(alumni, bar.holder)}
                </Link>
              ) : (
                <span className="al-display shrink-0 font-semibold text-(--al-muted)">{bar.holder.label}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Na tento rok nie sú zapísané funkcie.</Empty>
      )}
      <button
        type="button"
        className="flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-md border-[1.5px] border-(--al-green) bg-(--al-green-tint) px-3 text-left text-(--al-ink)"
        onClick={() => {
          setAudience({ label: `v zbore v roku ${year} (${generation.length})`, ids: generation.map((p) => p.id) })
          router.push(`${ROUTE}/kruhy`)
        }}
      >
        <span>
          <b>{generation.length} dnešných alumni</b> bolo v zbore v roku {year}
        </span>
        <span aria-hidden="true">→</span>
      </button>
      <p className="m-0 text-[13px] text-(--al-muted)">Táto generácia sa otvorí v pláne oslovenia – zistíš, cez koho ich zastihneš.</p>
      {generation.length ? (
        <p className="m-0 text-[13px]">
          {generation.slice(0, 30).map((person, index) => (
            <span key={person.id}>
              {index ? ', ' : ''}
              <Link href={personHref(person.id)}>{person.display}</Link>
            </span>
          ))}
          {generation.length > 30 ? ' …' : ''}
        </p>
      ) : null}
    </aside>
  )
}

const Relay = ({ alumni, highlight }: { alumni: Alumni; highlight: string }) => {
  const lanes = alumni.groups.flatMap((group) => group.lanes)
  const [key, setKey] = useState(() => {
    const own = alumni.byId.get(highlight)?.roles[0]
    const ownKey = own && lanes.find((lane) => lane.bars.includes(own))?.key

    return ownKey ?? lanes[0]?.key ?? ''
  })
  const lane = lanes.find((each) => each.key === key)

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="al-label">Funkcia</span>
        <select className="al-input al-display font-semibold" value={key} onChange={(e) => setKey(e.target.value)}>
          {alumni.groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.lanes.map((each) => (
                <option key={each.key} value={each.key}>
                  {each.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {lane ? (
        <ol className="m-0 flex list-none flex-col p-0">
          {lane.bars.map((bar, index) => {
            const mine = highlight !== '' && bar.holder.personId === highlight
            const current = !bar.holder.personId && bar.span.open
            const person = bar.holder.personId ? alumni.byId.get(bar.holder.personId) : null
            const card = (
              <>
                <span className={`al-mono flex w-[52px] shrink-0 flex-col items-center text-xs/tight ${mine ? 'text-(--al-orange-ink)' : 'text-(--al-body)'}`}>
                  <b>{Math.floor(bar.span.from)}</b>
                  <span>{bar.span.open ? 'dnes' : Math.floor(bar.span.to)}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="al-display text-[19px]/tight font-bold">{holderName(alumni, bar.holder)}</span>
                  <span className="truncate text-[13px] text-(--al-muted)">
                    {person ? [person.name, person.city].filter(Boolean).join(' · ') : 'nie je v alumni zázname'}
                  </span>
                </span>
                {person ? <span aria-hidden="true">›</span> : null}
              </>
            )
            const cardClass = `flex min-h-16 items-center gap-3 rounded-lg px-3 py-2 text-(--al-ink) no-underline ${
              mine
                ? 'border-2 border-(--al-orange) bg-(--al-highlight) shadow-[3px_3px_0_var(--al-ink)]'
                : current
                  ? 'al-hatch border-[1.5px] border-dashed border-[#8c846f]'
                  : 'border-[1.5px] border-(--al-ink) bg-(--al-card)'
            }`

            return (
              <li key={bar.id} className="flex flex-col">
                {index > 0 ? (
                  <span aria-hidden="true" className="al-mono flex h-[26px] items-center gap-2 pl-[38px] text-[11px] text-(--al-muted)">
                    <span className="h-[26px] border-l-2 border-(--al-ink)" />
                    odovzdané {Math.floor(bar.span.from)}
                  </span>
                ) : null}
                {person ? (
                  <Link href={personHref(person.id)} className={cardClass}>
                    {card}
                  </Link>
                ) : (
                  <div className={cardClass}>{card}</div>
                )}
              </li>
            )
          })}
        </ol>
      ) : (
        <Empty>Funkcie ešte nie sú zapísané. Pridajú sa v profile človeka alebo v karte „funkcie“ v tabuľke.</Empty>
      )}
    </div>
  )
}

const Lineage = () => {
  const alumni = useAlumni()
  const params = useSearchParams()
  // Phones start on the relay; the wide chart needs a wide screen.
  const [view, setView] = useState<View>(() =>
    window.matchMedia('(max-width: 767px)').matches ? 'stafeta' : 'pasy',
  )
  const [levels, setLevels] = useState<Level[]>(['zbor', 'oddiel', 'družina'])
  const [highlight, setHighlight] = useState(params.get('zvyraznit') ?? '')
  const middle = useMemo(() => {
    const lanes = alumni.groups.flatMap((g) => g.lanes)
    const highlighted = alumni.byId.get(highlight)?.roles[0]

    return highlighted ? Math.floor(highlighted.span.from) : lanes.length ? Math.floor((alumni.firstYear + alumni.lastYear) / 2) : alumni.lastYear
  }, [alumni, highlight])
  const [year, setYearState] = useState(middle)
  const setYear = (next: number) => setYearState(Math.max(alumni.firstYear, Math.min(alumni.lastYear, next)))

  const views: { key: View; label: string }[] = [
    { key: 'pasy', label: 'Pásy v čase' },
    { key: 'stafeta', label: 'Štafeta funkcie' },
    { key: 'rok', label: 'Vedenie v roku' },
  ]
  const hasRoles = alumni.groups.length > 0

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 pt-6 pb-12 md:px-6 md:pt-7">
      <PageHead kicker={`ZÁPISNÍK Č. 2 · LÍNIA FUNKCIÍ ${alumni.firstYear} – ${alumni.lastYear}`} title="Kto bol kto">
        <p className="m-0 max-w-[640px] text-(--al-body)">
          Každý pás je jedna funkcia. Keď sa pás končí a ďalší začína, funkcia sa odovzdala. Klikni na
          rok a uvidíš celé vedenie v tom čase; klikni na človeka a uvidíš jeho cestu.
        </p>
      </PageHead>

      <div role="group" aria-label="Zobrazenie" className="flex self-start overflow-hidden rounded-md border-[1.5px] border-(--al-ink) max-md:w-full">
        {views.map((each, index) => (
          <button
            key={each.key}
            type="button"
            aria-pressed={view === each.key}
            onClick={() => setView(each.key)}
            className={`al-display min-h-11 flex-1 cursor-pointer px-4 text-sm ${index ? 'border-l-[1.5px] border-(--al-ink)' : ''} ${
              view === each.key ? 'bg-(--al-ink) font-semibold text-(--al-paper)' : 'bg-(--al-paper) font-medium text-(--al-ink)'
            }`}
          >
            {each.label}
          </button>
        ))}
      </div>

      {!hasRoles ? (
        <Empty>Funkcie ešte nie sú zapísané. Pridajú sa v profile človeka (v režime úprav) alebo v karte „funkcie“ v tabuľke.</Empty>
      ) : view === 'pasy' ? (
        <>
          <div className="al-sheet flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
            <label htmlFor="al-highlight" className="al-label">
              Zvýrazniť
            </label>
            <div className="w-[220px]">
              <PersonSelect
                id="al-highlight"
                value={highlight}
                onChange={setHighlight}
                emptyLabel="nikoho"
                only={alumni.people.filter((p) => p.roles.length)}
              />
            </div>
            <span className="al-label">Úroveň</span>
            {(['zbor', 'oddiel', 'družina'] as Level[]).map((level) => (
              <label key={level} className="flex min-h-10 items-center gap-1.5">
                <input
                  type="checkbox"
                  className="size-[18px] accent-(--al-green)"
                  checked={levels.includes(level)}
                  onChange={() => setLevels((current) => (current.includes(level) ? current.filter((l) => l !== level) : [...current, level]))}
                />
                {level === 'zbor' ? 'Zbor' : level === 'oddiel' ? 'Oddiely' : 'Družiny (radcovia)'}
              </label>
            ))}
            <label className="flex items-center gap-2">
              <span className="al-label">Rok</span>
              <input
                type="range"
                min={alumni.firstYear}
                max={alumni.lastYear}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-40 accent-(--al-ink)"
              />
              <span className="al-mono font-semibold">{year}</span>
            </label>
          </div>
          <div className="flex flex-wrap items-start gap-5">
            <section aria-label="Línia funkcií" className="al-sheet min-w-0 flex-[999_1_700px]">
              <Chart alumni={alumni} levels={levels} highlight={highlight} year={year} setYear={setYear} setHighlight={setHighlight} />
              <div className="flex flex-wrap gap-4 border-t-[1.5px] border-(--al-ink) px-4 py-3 text-[13px]">
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-7 rounded-xs bg-(--al-green)" />vodca / vodkyňa</span>
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-7 rounded-xs border-[1.5px] border-(--al-green) bg-(--al-card)" />radca / radkyňa</span>
                <span className="flex items-center gap-1.5"><span className="h-3.5 w-7 rounded-xs bg-(--al-orange)" />zvýraznená osoba</span>
                <span className="flex items-center gap-1.5"><span className="h-4 border-l-2 border-dashed border-(--al-orange)" />posun o úroveň</span>
                <span className="flex items-center gap-1.5"><span className="al-hatch h-3.5 w-7 rounded-xs border border-[#a89f88]" />súčasné vedenie</span>
              </div>
            </section>
            <div className="min-w-[280px] flex-[1_1_300px] lg:max-w-[340px]">
              <YearPanel alumni={alumni} year={year} setYear={setYear} />
            </div>
          </div>
        </>
      ) : view === 'stafeta' ? (
        <div className="max-w-[560px]">
          <Relay alumni={alumni} highlight={highlight} />
        </div>
      ) : (
        <div className="flex max-w-[560px] flex-col gap-3">
          <label className="flex items-center gap-3">
            <span className="al-label">Rok</span>
            <input type="range" min={alumni.firstYear} max={alumni.lastYear} value={year} onChange={(e) => setYear(Number(e.target.value))} className="flex-1 accent-(--al-ink)" />
          </label>
          <YearPanel alumni={alumni} year={year} setYear={setYear} />
        </div>
      )}
      {highlight && view === 'pasy' ? (
        <p className="m-0 flex items-center gap-2 text-sm">
          <Icon name="lineage" className="size-4 text-(--al-orange)" />
          <Link href={personHref(highlight)}>Profil: {alumni.byId.get(highlight)?.display}</Link>
        </p>
      ) : null}
    </div>
  )
}

export default Lineage
