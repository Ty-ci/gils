'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { PersonEditor } from '@/app/rodina/_components/editors'
import { PersonAvatar, personHref, toneDot, toneOf } from '@/app/rodina/_components/people'
import {
  Btn,
  Card,
  CenterDialog,
  Icon,
  inputClass,
  PageTitle,
  SectionLabel,
  Segmented,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { gapsOf, mediaOf, plain, questionsAbout } from '@/lib/rodina/graph'

type Sort = 'narodenie' | 'meno' | 'uplnost'

const sortLabels: Record<Sort, string> = {
  narodenie: 'Podľa narodenia',
  meno: 'Podľa priezviska',
  uplnost: 'Najmenej známe',
}

export const PeopleList = () => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('narodenie')
  const [branch, setBranch] = useState('')
  const [creating, setCreating] = useState(false)
  const [filtering, setFiltering] = useState(false)

  const rows = useMemo(() => {
    const words = plain(query).split(' ').filter(Boolean)
    const list = family.peopleList
      .filter((person) => !branch || person.branch === branch)
      .filter((person) => {
        const text = plain(
          `${person.name} ${person.row.birthSurname} ${person.row.nickname} ${person.lifespan}`,
        )

        return words.every((word) => text.includes(word))
      })
      .map((person) => ({ person, gaps: gapsOf(family, person) }))
    if (sort === 'meno') {
      list.sort(
        (a, b) =>
          a.person.row.surname.localeCompare(b.person.row.surname, 'sk') ||
          a.person.name.localeCompare(b.person.name, 'sk'),
      )
    } else if (sort === 'uplnost') {
      list.sort((a, b) => a.gaps.score - b.gaps.score)
    }

    return list
  }, [family, query, sort, branch])

  const branchPicker =
    family.branches.length > 1 ? (
      <Segmented
        size="sm"
        label="Vetva"
        value={branch}
        onChange={setBranch}
        options={[
          { value: '', label: 'Všetky vetvy' },
          ...family.branches.map((value) => ({ value, label: value })),
        ]}
      />
    ) : null
  const sortPicker = (
    <Segmented
      size="sm"
      label="Zoradiť"
      value={sort}
      onChange={setSort}
      options={(Object.keys(sortLabels) as Sort[]).map((value) => ({
        value,
        label: sortLabels[value],
      }))}
    />
  )

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-4 px-4 pt-5 pb-12 sm:px-8 md:gap-5 md:pt-6">
      <PageTitle
        title="Ľudia v kronike"
        sub={`${family.peopleList.length} osôb · ${family.events.length} udalostí · ${family.media.length} médií`}
        actions={
          editing ? (
            <Btn variant="primary" icon="plus" onClick={() => setCreating(true)}>
              Nová osoba
            </Btn>
          ) : null
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-full gap-2 md:contents">
          <input
            type="search"
            aria-label="Filtrovať podľa mena"
            placeholder="Filtrovať podľa mena alebo roku…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${inputClass} md:max-w-sm`}
          />
          {/* Phones: vetva and order in a sheet, behind one button. */}
          <button
            type="button"
            onClick={() => setFiltering(true)}
            className="relative inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[10px] border border-kr-edge bg-kr-card px-3 text-sm font-semibold text-kr-body md:hidden"
          >
            <Icon name="layers" className="size-4" />
            Zoradiť
            {branch ? (
              <span className="rounded-full bg-kr-ink px-1.5 text-[11px]/[18px] text-kr-card">1</span>
            ) : null}
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-3 max-md:hidden md:contents">
          {branchPicker}
          <div className="ml-auto">{sortPicker}</div>
        </div>
      </div>
      <p className="-mt-2 text-xs text-kr-muted md:hidden">
        {[branch || 'všetky vetvy', sortLabels[sort].toLowerCase()].join(' · ')}
        {rows.length < family.peopleList.length ? ` · ${rows.length} z ${family.peopleList.length}` : ''}
      </p>
      <CenterDialog isOpen={filtering} onClose={() => setFiltering(false)} title="Zoradiť a vybrať">
        <div className="flex flex-col gap-5">
          {family.branches.length > 1 ? (
            <div className="flex flex-col gap-2">
              <SectionLabel>Vetva</SectionLabel>
              {branchPicker}
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <SectionLabel>Poradie</SectionLabel>
            {sortPicker}
          </div>
          <Btn variant="primary" onClick={() => setFiltering(false)}>
            Zobraziť {rows.length} {rows.length === 1 ? 'osobu' : rows.length < 5 ? 'osoby' : 'osôb'}
          </Btn>
        </div>
      </CenterDialog>
      {/* Phones: one card per person; the table needs a wide screen. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map(({ person, gaps }) => {
          const media = mediaOf(family, person.id).length
          const open = questionsAbout(family, person.id).filter((question) => question.open).length

          return (
            <li key={person.id}>
              <Link
                href={personHref(person.id)}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-kr-line bg-kr-card px-3 py-2.5 active:bg-kr-paper"
              >
                <PersonAvatar person={person} size={44} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-serif text-[16px]/tight font-semibold text-kr-ink">
                      {person.name}
                    </span>
                    {person.branch ? (
                      <span
                        aria-hidden="true"
                        className={`size-2 shrink-0 rounded-full ${toneDot[toneOf(family, person)]}`}
                      />
                    ) : null}
                  </span>
                  <span className="truncate text-[13px] text-kr-muted">
                    {[
                      person.lifespan || '—',
                      person.row.birthSurname && `rod. ${person.row.birthSurname}`,
                      person.birth?.place?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className="flex items-center gap-2.5 text-xs text-kr-muted">
                    <span
                      className="h-1 w-14 rounded-full bg-kr-line"
                      title={`Úplnosť ${gaps.score} %`}
                    >
                      <span
                        className="block h-1 rounded-full bg-kr-accent"
                        style={{ width: `${gaps.score}%` }}
                      />
                    </span>
                    <span className="tabular-nums">{gaps.score} %</span>
                    {media ? (
                      <span className="inline-flex items-center gap-1">
                        <Icon name="photo" className="size-3.5" />
                        {media}
                      </span>
                    ) : null}
                    {open ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-kr-clay-ink">
                        <Icon name="help" className="size-3.5" />
                        {open}
                      </span>
                    ) : null}
                  </span>
                </span>
                <Icon name="chev" className="size-4 shrink-0 text-kr-muted" />
              </Link>
            </li>
          )
        })}
        {rows.length === 0 ? <li className="p-4 text-center text-sm text-kr-muted">Nikto taký.</li> : null}
      </ul>
      <Card className="overflow-x-auto max-md:hidden">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-kr-line text-xs text-kr-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Meno</th>
              <th className="px-4 py-3 font-medium">Roky</th>
              <th className="px-4 py-3 font-medium">Narodenie</th>
              <th className="px-4 py-3 font-medium">Médiá</th>
              <th className="px-4 py-3 font-medium">Otázky</th>
              <th className="px-4 py-3 font-medium">Úplnosť</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ person, gaps }) => (
              <tr
                key={person.id}
                className="border-b border-kr-line last:border-0 hover:bg-kr-paper"
              >
                <td className="px-4 py-2.5">
                  <Link
                    href={personHref(person.id)}
                    className="flex items-center gap-3 font-serif text-[15px] font-semibold text-kr-ink"
                  >
                    <PersonAvatar person={person} size={36} />
                    <span>
                      {person.name}
                      {person.row.birthSurname ? (
                        <span className="block font-sans text-xs font-normal text-kr-muted">
                          rod. {person.row.birthSurname}
                        </span>
                      ) : null}
                    </span>
                    {person.branch ? (
                      <span
                        className={`size-2 rounded-full ${toneDot[toneOf(family, person)]}`}
                        aria-hidden="true"
                      />
                    ) : null}
                  </Link>
                </td>
                <td className="px-4 py-2.5 tabular-nums">{person.lifespan || '—'}</td>
                <td className="px-4 py-2.5 text-kr-muted">{person.birth?.place?.name ?? '—'}</td>
                <td className="px-4 py-2.5 tabular-nums">
                  {mediaOf(family, person.id).length || '—'}
                </td>
                <td className="px-4 py-2.5 tabular-nums">
                  {questionsAbout(family, person.id).filter((question) => question.open).length ||
                    '—'}
                </td>
                <td className="px-4 py-2.5">
                  <div
                    className="flex items-center gap-2"
                    title={
                      gaps.missing.length
                        ? `Chýba: ${gaps.missing.join(', ')}`
                        : 'Všetko podstatné je vyplnené'
                    }
                  >
                    <div className="h-1.5 w-24 rounded-full bg-kr-line">
                      <div
                        className="h-1.5 rounded-full bg-kr-accent"
                        style={{ width: `${gaps.score}%` }}
                      />
                    </div>
                    <span className="text-xs text-kr-muted tabular-nums">{gaps.score} %</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {creating ? <PersonEditor person={null} onClose={() => setCreating(false)} /> : null}
    </div>
  )
}
