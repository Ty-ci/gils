'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import { PersonEditor } from '@/app/rodina/_components/editors'
import { PersonAvatar, personHref, toneDot, toneOf } from '@/app/rodina/_components/people'
import { Btn, Card, inputClass, PageTitle, Segmented } from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { gapsOf, mediaOf, plain, questionsAbout } from '@/lib/rodina/graph'

type Sort = 'narodenie' | 'meno' | 'uplnost'

export const PeopleList = () => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('narodenie')
  const [branch, setBranch] = useState('')
  const [creating, setCreating] = useState(false)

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

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-5 px-4 pt-6 pb-12 sm:px-8">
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
        <input
          aria-label="Filtrovať podľa mena"
          placeholder="Filtrovať podľa mena alebo roku…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={`${inputClass} max-w-sm`}
        />
        {family.branches.length > 1 ? (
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
        ) : null}
        <div className="ml-auto">
          <Segmented
            size="sm"
            label="Zoradiť"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'narodenie', label: 'Podľa narodenia' },
              { value: 'meno', label: 'Podľa priezviska' },
              { value: 'uplnost', label: 'Najmenej známe' },
            ]}
          />
        </div>
      </div>
      <Card className="overflow-x-auto">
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
