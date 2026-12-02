'use client'

import Link from 'next/link'
import { useState } from 'react'

import { PersonAvatar, personHref } from '@/app/rodina/_components/people'
import { QuestionCard, QuestionEditor } from '@/app/rodina/_components/questions'
import { TalkTabs } from '@/app/rodina/_components/TalkTabs'
import { Btn, BtnLink, Card, Empty, Icon, PageTitle, Segmented } from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { gapsOf, type Question } from '@/lib/rodina/graph'

export const QuestionBoard = () => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [show, setShow] = useState<'open' | 'answered'>('open')
  const [editingQuestion, setEditingQuestion] = useState<Question | 'new' | null>(null)
  const open = family.questions.filter((question) => question.open)
  const answered = family.questions.filter((question) => !question.open)
  const list = show === 'open' ? open : answered

  const groups = new Map<string, Question[]>()
  list.forEach((question) => {
    const key = question.row.whoKnows || ''
    groups.set(key, [...(groups.get(key) ?? []), question])
  })
  const ordered = [...groups.entries()].sort(([a, qa], [b, qb]) => {
    const rank = (key: string) => (family.people.get(key)?.living ? 0 : key ? 1 : 2)

    return rank(a) - rank(b) || qb.length - qa.length
  })

  const gaps = family.peopleList
    .map((person) => ({ person, ...gapsOf(family, person) }))
    .filter((entry) => entry.missing.length > 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, 12)

  return (
    <div className="mx-auto flex max-w-[1376px] flex-col gap-5 px-4 pt-4 pb-12 sm:px-8 md:pt-6">
      <TalkTabs current="otazky" />
      <PageTitle
        title="Čo ešte nevieme"
        sub={`${open.length} otvorených otázok · zoradené podľa toho, kto môže poznať odpoveď`}
        actions={
          <>
            <Segmented
              size="sm"
              label="Stav"
              value={show}
              onChange={setShow}
              options={[
                { value: 'open', label: `Otvorené · ${open.length}` },
                { value: 'answered', label: `Zodpovedané · ${answered.length}` },
              ]}
            />
            {editing ? (
              <Btn variant="primary" icon="plus" onClick={() => setEditingQuestion('new')}>
                Nová otázka
              </Btn>
            ) : null}
          </>
        }
      />
      {list.length === 0 ? (
        <Empty>{show === 'open' ? 'Žiadne otvorené otázky.' : 'Zatiaľ nič zodpovedané.'}</Empty>
      ) : null}
      <div className="flex flex-wrap items-start gap-4">
        {ordered.map(([key, questions]) => {
          const person = family.people.get(key)

          return (
            <section
              key={key || 'none'}
              className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 rounded-[20px] bg-[#efe8db] p-3.5"
            >
              <div className="flex items-center gap-2.5 p-1">
                {person ? (
                  <PersonAvatar person={person} size={40} />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded-full border border-kr-line bg-kr-paper text-kr-muted">
                    <Icon name={key ? 'book' : 'help'} className="size-[18px]" />
                  </span>
                )}
                <div className="flex min-w-0 flex-col">
                  {person ? (
                    <Link
                      href={personHref(person.id)}
                      className="font-serif text-[17px] font-semibold text-kr-ink hover:underline"
                    >
                      {person.name}
                    </Link>
                  ) : (
                    <span className="font-serif text-[17px] font-semibold text-kr-ink">
                      {key || 'Zatiaľ nevieme, koho sa opýtať'}
                    </span>
                  )}
                  <span className="text-xs text-kr-muted">
                    {person
                      ? person.living
                        ? person.lifespan && `nar. ${person.lifespan}`
                        : 'nežije – hľadať inde'
                      : key
                        ? 'archív / dokumenty'
                        : 'doplňte „Kto môže vedieť“'}
                  </span>
                </div>
                <span className="ml-auto rounded-full bg-kr-card px-2.5 text-[13px] font-semibold text-kr-body">
                  {questions.length}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {questions.map((question) => (
                  <QuestionCard
                    key={question.id}
                    question={question}
                    onOpen={editing ? () => setEditingQuestion(question) : undefined}
                  />
                ))}
              </ul>
              {person?.living && show === 'open' ? (
                <BtnLink
                  href={`/rodina/rozhovory?rozpravac=${encodeURIComponent(person.id)}`}
                  variant="primary"
                  icon="mic"
                >
                  Rozhovor: {person.shortName}
                </BtnLink>
              ) : null}
            </section>
          )
        })}
      </div>
      <Card className="px-6 py-5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="font-serif text-2xl font-semibold text-kr-ink">Medzery v kronike</h2>
          <span className="text-[13px] text-kr-muted">
            Nájdené automaticky: chýbajúce dátumy, miesta, rodičia či fotky
          </span>
        </div>
        <ul className="mt-3">
          {gaps.map(({ person, missing, score }) => (
            <li key={person.id} className="flex items-center gap-3 border-t border-kr-line py-2.5">
              <PersonAvatar person={person} size={36} />
              <div className="min-w-0 flex-1">
                <Link
                  href={personHref(person.id)}
                  className="font-semibold text-kr-ink hover:underline"
                >
                  {person.name}
                </Link>
                <div className="text-xs text-kr-muted">chýba: {missing.join(', ')}</div>
              </div>
              <div className="flex w-28 flex-col items-end gap-1">
                <span className="text-xs text-kr-body tabular-nums">{score} %</span>
                <div className="h-1.5 w-28 rounded-full bg-kr-line">
                  <div className="h-1.5 rounded-full bg-kr-accent" style={{ width: `${score}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {editingQuestion ? (
        <QuestionEditor
          question={editingQuestion === 'new' ? null : editingQuestion}
          onClose={() => setEditingQuestion(null)}
        />
      ) : null}
    </div>
  )
}
