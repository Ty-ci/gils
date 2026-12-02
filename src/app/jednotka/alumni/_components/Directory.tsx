'use client'

// The directory: search by prezývka, name, city, profession or skill; filter
// by generation, relationship, oddiel, skills, city; every row carries the
// years someone was in the troop, so generations show as a diagonal wave.
// On wide screens a click opens a preview beside the list, elsewhere the
// profile. „Osloviť výber“ hands the filtered people to the reach plan.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

import { PersonEditor } from '@/app/jednotka/alumni/_components/editors'
import {
  ContactButtons,
  DirectoryRow,
  personHref,
  RoleList,
} from '@/app/jednotka/alumni/_components/PersonBits'
import { Avatar, Empty, Icon, PageHead, Sheet, StatusDot } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import {
  activeFilterCount,
  type Alumni,
  emptyFilters,
  filterPeople,
  type Filters,
  formatDate,
  type Person,
  type SortKey,
  startHistogram,
  type Status,
  statuses,
} from '@/lib/alumni/model'

const PAGE = 120

const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((each) => each !== item) : [...list, item]

const FilterPanel = ({ alumni }: { alumni: Alumni }) => {
  const { filters, setFilters } = useAlumniContext()
  const histogram = useMemo(() => startHistogram(alumni), [alumni])
  const max = Math.max(1, ...histogram.map((bar) => bar.count))
  const from = Number.parseInt(filters.from, 10)
  const to = Number.parseInt(filters.to, 10)
  const statusCount = (status: Status) => alumni.people.filter((p) => p.status === status).length
  const oddiely = alumni.units.filter((unit) => unit.kind === 'oddiel')
  const [allSkills, setAllSkills] = useState(false)
  const skills = allSkills ? alumni.allSkills : alumni.allSkills.slice(0, 10)

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="al-label pb-1.5">Generácia · rok vstupu</legend>
        <div aria-hidden="true" className="flex h-12 items-end gap-px border-b-[1.5px] border-(--al-ink)">
          {histogram.map((bar) => {
            const inside = (Number.isNaN(from) || bar.year >= from) && (Number.isNaN(to) || bar.year <= to)

            return (
              <button
                key={bar.year}
                type="button"
                tabIndex={-1}
                aria-label={`${bar.year}: ${bar.count}`}
                title={`${bar.year}: ${bar.count}`}
                onClick={() => setFilters((f) => ({ ...f, from: String(bar.year - 2), to: String(bar.year + 2) }))}
                className="flex-1 cursor-pointer border-0 p-0"
                style={{
                  height: `${Math.max(2, (bar.count / max) * 100)}%`,
                  background: inside ? 'var(--al-green)' : 'var(--al-dash)',
                }}
              />
            )
          })}
        </div>
        <div className="al-mono flex justify-between text-[11px] text-(--al-muted)">
          <span>{histogram[0]?.year}</span>
          <span>{histogram.at(-1)?.year}</span>
        </div>
        <div className="flex gap-2">
          <label className="flex flex-1 flex-col gap-0.5 text-xs text-(--al-muted)">
            od
            <input
              className="al-input al-mono min-h-10 text-sm"
              inputMode="numeric"
              placeholder="rok"
              value={filters.from}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            />
          </label>
          <label className="flex flex-1 flex-col gap-0.5 text-xs text-(--al-muted)">
            do
            <input
              className="al-input al-mono min-h-10 text-sm"
              inputMode="numeric"
              placeholder="rok"
              value={filters.to}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col border-0 p-0">
        <legend className="al-label pb-1.5">Vzťah</legend>
        {statuses.map((status) => (
          <label key={status} className="flex min-h-9 items-center gap-2.5">
            <input
              type="checkbox"
              className="size-[18px] accent-(--al-green)"
              checked={filters.statuses.includes(status)}
              onChange={() => setFilters((f) => ({ ...f, statuses: toggle(f.statuses, status) }))}
            />
            <StatusDot status={status} size={10} />
            <span className="flex-1">{status}</span>
            <span className="al-mono text-xs text-(--al-muted)">{statusCount(status)}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="m-0 flex flex-col border-0 p-0">
        <legend className="al-label pb-1.5">Oddiel</legend>
        {oddiely.map((unit) => (
          <label key={unit.id} className="flex min-h-9 items-center gap-2.5">
            <input
              type="checkbox"
              className="size-[18px] accent-(--al-green)"
              checked={filters.oddiely.includes(unit.id)}
              onChange={() => setFilters((f) => ({ ...f, oddiely: toggle(f.oddiely, unit.id) }))}
            />
            <span aria-hidden="true" className="size-2.5 shrink-0" style={{ background: unit.color }} />
            <span className="flex-1 leading-tight">{unit.name}</span>
          </label>
        ))}
      </fieldset>

      {alumni.allSkills.length ? (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="al-label pb-1.5">Vie pomôcť s</legend>
          <div className="flex flex-wrap gap-1.5">
            {skills.map(({ skill, count }) => (
              <button
                key={skill}
                type="button"
                aria-pressed={filters.skills.includes(skill)}
                className="al-chip min-h-8 rounded-sm text-[13px]"
                onClick={() => setFilters((f) => ({ ...f, skills: toggle(f.skills, skill) }))}
              >
                {skill}
                <span className="al-mono text-[11px] text-(--al-muted)">{count}</span>
              </button>
            ))}
            {alumni.allSkills.length > 10 ? (
              <button
                type="button"
                className="min-h-8 cursor-pointer bg-transparent text-[13px] text-(--al-orange-ink) underline"
                onClick={() => setAllSkills((all) => !all)}
              >
                {allSkills ? 'menej' : `+ ${alumni.allSkills.length - 10} ďalších`}
              </button>
            ) : null}
          </div>
        </fieldset>
      ) : null}

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="al-label pb-1.5">Kde žije</legend>
        <div className="flex flex-wrap gap-1.5">
          {alumni.cities.slice(0, 8).map(({ city, count }) => (
            <button
              key={city}
              type="button"
              aria-pressed={filters.city === city}
              className="al-chip min-h-8 rounded-sm text-[13px]"
              onClick={() => setFilters((f) => ({ ...f, city: f.city === city ? '' : city }))}
            >
              {city}
              <span className="al-mono text-[11px] text-(--al-muted)">{count}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col border-t border-dashed border-(--al-dash) pt-2">
        <label className="flex min-h-10 items-center gap-2.5">
          <input
            type="checkbox"
            className="size-[18px] accent-(--al-orange)"
            checked={filters.spojky}
            onChange={() => setFilters((f) => ({ ...f, spojky: !f.spojky }))}
          />
          <span className="flex-1">Len spojky</span>
          <Icon name="signal" className="size-4 text-(--al-orange)" />
        </label>
        <label className="flex min-h-10 items-center gap-2.5">
          <input
            type="checkbox"
            className="size-[18px] accent-(--al-orange)"
            checked={filters.neglected}
            onChange={() => setFilters((f) => ({ ...f, neglected: !f.neglected }))}
          />
          <span className="flex-1">Zanedbaní (2+ roky bez kontaktu)</span>
        </label>
      </div>
    </div>
  )
}

const Preview = ({ person }: { person: Person }) => (
  <aside
    aria-label={`Náhľad: ${person.display}`}
    className="al-card al-lifted al-tape al-fade sticky top-4 flex flex-col gap-4 p-5 pt-6"
  >
    <div className="flex items-center gap-3.5">
      <Avatar person={person} size={60} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="al-display text-[28px]/none font-bold">{person.display}</span>
        <span className="text-sm">
          {[person.nick ? person.name : '', person.born && `*${person.born}`].filter(Boolean).join(' · ')}
        </span>
        {person.city ? (
          <span className="flex items-center gap-1 text-[13px] text-(--al-muted)">
            <Icon name="pin" className="size-3.5" />
            {person.city}
          </span>
        ) : null}
      </div>
    </div>
    <ContactButtons person={person} />
    {person.skills.length ? (
      <div className="flex flex-col gap-1.5">
        <span className="al-label">Vie pomôcť s</span>
        <div className="flex flex-wrap gap-1.5">
          {person.skills.map((skill) => (
            <span key={skill} className="al-tag al-tag-green text-[13px]">
              {skill}
            </span>
          ))}
        </div>
      </div>
    ) : null}
    <div className="flex flex-col gap-2">
      <span className="al-label">Skautská cesta</span>
      <RoleList person={person} compact />
    </div>
    {person.circles.length ? (
      <div className="flex flex-col gap-1.5">
        <span className="al-label">Kruhy</span>
        {person.circles.map(({ circle, spojka }) => (
          <Link
            key={circle.id}
            href={`${ROUTE}/kruhy#${circle.id}`}
            className={`flex min-h-9 items-center justify-between rounded-sm border px-2.5 text-sm text-(--al-ink) no-underline ${
              spojka ? 'border-[1.5px] border-(--al-orange)' : 'border-[#a89f88]'
            }`}
          >
            <span>
              <b>{circle.name}</b>
              {spojka ? ' · spojka' : ''}
            </span>
            <span className="al-mono text-xs">{circle.members.length}</span>
          </Link>
        ))}
      </div>
    ) : null}
    {person.lastContact ? (
      <div className="flex flex-col gap-1 border-t border-dashed border-(--al-dash) pt-3">
        <span className="al-label">Posledný kontakt</span>
        <span className="text-sm">
          <span className="al-mono text-xs text-(--al-muted)">{formatDate(person.lastContact.date)}</span>{' '}
          · {person.lastContact.stateLabel}
          {person.lastContact.note ? ` — ${person.lastContact.note}` : ''}
        </span>
      </div>
    ) : null}
    <Link href={personHref(person.id)} className="al-btn">
      Celý profil →
    </Link>
  </aside>
)

const sortLabels: Record<SortKey, string> = { start: 'Rok vstupu', contact: 'Posledný kontakt', name: 'A–Z' }

const Directory = () => {
  const alumni = useAlumni()
  const router = useRouter()
  const { filters, setFilters, setAudience, editing } = useAlumniContext()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  // Paging restarts whenever the filters change.
  const [paging, setPaging] = useState({ filters, limit: PAGE })
  const limit = paging.filters === filters ? paging.limit : PAGE
  const setLimit = (next: number) => setPaging({ filters, limit: next })
  const [adding, setAdding] = useState(false)
  const people = useMemo(() => filterPeople(alumni, filters), [alumni, filters])
  const count = activeFilterCount(filters)
  const selected = (selectedId && alumni.byId.get(selectedId)) || null

  // „/“ jumps to the search box, as on many sites.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) {
        event.preventDefault()
        document.getElementById('al-search')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const presets: { label: string; apply: (f: Filters) => Filters; warn?: boolean }[] = [
    { label: 'Aktívni', apply: (f) => ({ ...emptyFilters, sort: f.sort, statuses: ['aktívny'] }) },
    { label: 'Spojky', apply: (f) => ({ ...emptyFilters, sort: f.sort, spojky: true }) },
    ...alumni.allSkills
      .filter(({ skill }) => ['zdravotník', 'stavby a drevo', 'dodávka', 'právo'].includes(skill))
      .map(({ skill }) => ({
        label: skill === 'zdravotník' ? 'Zdravotníci' : skill === 'stavby a drevo' ? 'Remeselníci' : skill,
        apply: (f: Filters) => ({ ...emptyFilters, sort: f.sort, skills: [skill] }),
      })),
    { label: 'Zanedbaní 2+ roky', apply: (f) => ({ ...emptyFilters, sort: f.sort, neglected: true }), warn: true },
  ]

  const reach = () => {
    setAudience({
      label: count || filters.query ? `výber z adresára (${people.length})` : `všetci v adresári (${people.length})`,
      ids: people.map((person) => person.id),
    })
    router.push(`${ROUTE}/kruhy`)
  }

  const withContact = alumni.people.filter((p) => p.hasContact).length
  const spojky = alumni.people.filter((p) => p.isSpojka).length

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 pt-6 pb-12 md:px-6 md:pt-7">
      <PageHead
        kicker="ZÁPISNÍK Č. 1 · ADRESÁR"
        title="Naši alumni"
        actions={
          <>
            <button type="button" className="al-btn" onClick={reach}>
              <Icon name="signal" />
              Osloviť výber
            </button>
            {editing ? (
              <button type="button" className="al-btn al-btn-primary" onClick={() => setAdding(true)}>
                <Icon name="plus" />
                Pridať alumni
              </button>
            ) : null}
          </>
        }
      >
        <p className="al-mono m-0 text-[13px] text-(--al-muted)">
          {alumni.people.length} v zázname · {alumni.people.filter((p) => p.status === 'aktívny').length} aktívnych ·{' '}
          {spojky} spojok · {alumni.people.length - withContact} bez kontaktu
        </p>
      </PageHead>

      <div className="flex flex-wrap items-center gap-2.5">
        <label
          htmlFor="al-search"
          className="flex min-h-[52px] flex-[1_1_420px] items-center gap-2.5 rounded-lg border-[1.5px] border-(--al-ink) bg-(--al-card) px-4 shadow-[3px_3px_0_var(--al-ink)]"
        >
          <Icon name="search" />
          <span className="sr-only">Hľadať</span>
          <input
            id="al-search"
            type="search"
            value={filters.query}
            onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
            placeholder="Prezývka, meno, mesto, profesia alebo „vie pomôcť s…“"
            className="min-h-12 min-w-0 flex-1 border-0 bg-transparent text-[17px] text-(--al-ink) outline-none"
          />
          <kbd className="al-mono rounded-sm border border-(--al-line) px-1.5 text-xs text-(--al-muted) max-md:hidden">/</kbd>
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
          <button
            type="button"
            className="al-chip shrink-0 border-(--al-ink)! bg-(--al-ink)! font-semibold text-(--al-paper)! lg:hidden"
            onClick={() => setShowFilters(true)}
          >
            <Icon name="filter" className="size-4" />
            Filtre{count ? ` · ${count}` : ''}
          </button>
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={`al-chip shrink-0 border-dashed ${preset.warn ? 'border-(--al-orange)! text-(--al-orange-ink)' : ''}`}
              onClick={() => setFilters(preset.apply)}
            >
              {preset.label}
            </button>
          ))}
          {count || filters.query ? (
            <button
              type="button"
              className="min-h-[34px] shrink-0 cursor-pointer bg-transparent px-1 text-sm text-(--al-orange-ink) underline"
              onClick={() => setFilters((f) => ({ ...emptyFilters, sort: f.sort }))}
            >
              Zrušiť filtre
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex items-start gap-5">
        <aside aria-label="Filtre" className="al-sheet w-[264px] shrink-0 p-[18px] max-lg:hidden">
          <FilterPanel alumni={alumni} />
        </aside>

        <section aria-label="Zoznam alumni" className="min-w-0 flex-1 md:rounded-lg md:border-[1.5px] md:border-(--al-ink) md:bg-(--al-paper)">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 md:border-b-[1.5px] md:border-(--al-ink) md:px-4 md:py-3">
            <span className="al-mono text-[13px]" aria-live="polite">
              {people.length} z {alumni.people.length}
            </span>
            <div role="group" aria-label="Zoradiť" className="flex gap-1.5">
              {(Object.keys(sortLabels) as SortKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filters.sort === key}
                  onClick={() => setFilters((f) => ({ ...f, sort: key }))}
                  className={`al-display min-h-9 cursor-pointer rounded-sm border-[1.5px] px-2.5 text-[13px] ${
                    filters.sort === key
                      ? 'border-(--al-ink) bg-(--al-ink) font-semibold text-(--al-paper)'
                      : 'border-[#8c846f] bg-transparent font-medium text-(--al-ink)'
                  }`}
                >
                  {sortLabels[key]}
                </button>
              ))}
            </div>
          </div>
          <div className="al-display grid grid-cols-[40px_minmax(150px,1.3fr)_148px_minmax(160px,1.4fr)_96px] gap-3 border-b border-(--al-line) px-4 pt-2.5 pb-2 text-[11px] font-semibold tracking-widest text-(--al-muted) uppercase max-md:hidden">
            <span />
            <span>Prezývka · meno · mesto</span>
            <span className="flex flex-col gap-0.5">
              V zbore
              <span className="al-mono flex justify-between font-normal tracking-normal normal-case">
                <span>&apos;{String(alumni.firstYear).slice(2)}</span>
                <span>&apos;{String(alumni.lastYear).slice(2)}</span>
              </span>
            </span>
            <span>Profesia · vie pomôcť s</span>
            <span>Kontakt</span>
          </div>
          {people.length ? (
            <ul className="m-0 list-none p-0">
              {people.slice(0, limit).map((person) => (
                <DirectoryRow
                  key={person.id}
                  person={person}
                  selected={person.id === selected?.id}
                  onSelect={(event) => {
                    // Wide screens: preview beside the list instead of leaving it.
                    if (window.matchMedia('(min-width: 1280px)').matches && !event.metaKey && !event.ctrlKey) {
                      event.preventDefault()
                      setSelectedId(person.id)
                    }
                  }}
                />
              ))}
            </ul>
          ) : (
            <div className="p-4">
              <Empty>Nikto nezodpovedá filtrom.</Empty>
            </div>
          )}
          <div className="al-mono flex flex-wrap items-center justify-between gap-2 py-3 text-xs text-(--al-muted) md:px-4">
            <span>Pruh = roky v zbore · plná farba = vodcovská funkcia</span>
            {people.length > limit ? (
              <button type="button" className="al-btn al-btn-small" onClick={() => setLimit(limit + PAGE)}>
                Ďalších {Math.min(PAGE, people.length - limit)}
              </button>
            ) : null}
          </div>
        </section>

        <div className="w-[340px] shrink-0 max-xl:hidden">
          {selected ? (
            <Preview person={selected} />
          ) : (
            <div className="rounded-lg border-[1.5px] border-dashed border-(--al-dash) p-6 text-center text-sm text-(--al-muted)">
              Klikni na človeka v zozname – jeho karta sa ukáže tu.
            </div>
          )}
        </div>
      </div>

      <Sheet
        isOpen={showFilters}
        onClose={() => setShowFilters(false)}
        title="Filtre"
        footer={
          <>
            <button
              type="button"
              className="al-btn mr-auto"
              onClick={() => setFilters((f) => ({ ...emptyFilters, query: f.query, sort: f.sort }))}
            >
              Zrušiť filtre
            </button>
            <button type="button" className="al-btn al-btn-green" onClick={() => setShowFilters(false)}>
              Ukázať {people.length}
            </button>
          </>
        }
      >
        <FilterPanel alumni={alumni} />
      </Sheet>

      {adding ? <PersonEditor person={null} isOpen onClose={() => setAdding(false)} /> : null}
    </div>
  )
}

export default Directory
