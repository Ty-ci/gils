'use client'

import { useState } from 'react'

import { PeoplePicker, PersonPicker } from '@/app/rodina/_components/fields'
import { nameOrText, PersonAvatar } from '@/app/rodina/_components/people'
import {
  Btn,
  CenterDialog,
  Chip,
  ErrorNote,
  Icon,
  Segmented,
  TextArea,
  TextInput,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import { newId, type Question } from '@/lib/rodina/graph'
import { blankRow, joinIds, type QuestionRow } from '@/lib/rodina/schema'

export const QuestionEditor = ({
  question,
  initial,
  onClose,
}: {
  question?: Question | null
  initial?: Partial<QuestionRow>
  onClose: () => void
}) => {
  const family = useFamily()
  const { save } = useFamilyContext()
  const [row, setRow] = useState<QuestionRow>(
    question?.row ?? blankRow('otazky', { status: 'otvorená', ...initial }),
  )
  const [about, setAbout] = useState<string[]>(
    question?.about ?? (initial?.about ? initial.about.split(',') : []),
  )
  const [whoMode, setWhoMode] = useState<'person' | 'text'>(
    !row.whoKnows || family.people.has(row.whoKnows) ? 'person' : 'text',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<QuestionRow>) =>
    setRow((current) => ({ ...current, ...patch }) as QuestionRow)
  const answered = row.status.startsWith('zodpoved')

  const submit = async (remove = false) => {
    setBusy(true)
    const id =
      row.id ||
      newId(
        'q',
        row.question.slice(0, 30),
        family.questions.map((q) => q.id),
      )
    const message = await save(
      remove
        ? [{ op: 'delete', tab: 'otazky', id }]
        : [{ op: 'upsert', tab: 'otazky', row: { ...row, id, about: joinIds(about) } }],
      `Otázka „${row.question.slice(0, 60)}“ ${remove ? 'zmazaná' : question ? (answered ? 'zodpovedaná' : 'upravená') : 'pridaná'}`,
    )
    setBusy(false)
    if (message) {
      setError(message)
    } else {
      onClose()
    }
  }

  return (
    <CenterDialog isOpen onClose={onClose} title={question ? 'Otázka' : 'Nová otázka'}>
      <div className="flex flex-col gap-4">
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <TextArea
          label="Čo nevieme"
          rows={2}
          value={row.question}
          onChange={(value) => set({ question: value })}
        />
        <PeoplePicker label="O kom" value={about} onChange={setAbout} />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-kr-body">Kto môže vedieť</span>
          <Segmented
            size="sm"
            label="Kto môže vedieť"
            value={whoMode}
            onChange={setWhoMode}
            options={[
              { value: 'person', label: 'Člen rodiny' },
              { value: 'text', label: 'Archív / iné' },
            ]}
          />
          {whoMode === 'person' ? (
            <PersonPicker
              label="Osoba"
              value={family.people.has(row.whoKnows) ? row.whoKnows : ''}
              onChange={(whoKnows) => set({ whoKnows })}
            />
          ) : (
            <TextInput
              label="Kde hľadať"
              value={row.whoKnows}
              onChange={(whoKnows) => set({ whoKnows })}
              placeholder="napr. Štátny archív Bytča, matrika Martin"
            />
          )}
        </div>
        <Segmented
          size="sm"
          label="Dôležitosť"
          value={row.priority.startsWith('vysok') ? 'vysoká' : ''}
          onChange={(priority) => set({ priority })}
          options={[
            { value: '', label: 'Bežná' },
            { value: 'vysoká', label: 'Dôležitá', icon: 'star' },
          ]}
        />
        {question ? (
          <>
            <Segmented
              size="sm"
              label="Stav"
              value={answered ? 'zodpovedaná' : 'otvorená'}
              onChange={(status) => set({ status })}
              options={[
                { value: 'otvorená', label: 'Otvorená' },
                { value: 'zodpovedaná', label: 'Zodpovedaná', icon: 'check' },
              ]}
            />
            {answered ? (
              <>
                <TextArea
                  label="Odpoveď"
                  value={row.answer}
                  onChange={(answer) => set({ answer })}
                />
                <TextInput
                  label="Kto odpovedal / odkiaľ"
                  value={row.answerSource}
                  onChange={(answerSource) => set({ answerSource })}
                />
              </>
            ) : null}
          </>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {question ? (
            <Btn
              variant="danger"
              icon="trash"
              className="mr-auto"
              disabled={busy}
              onClick={() => void submit(true)}
            >
              Zmazať
            </Btn>
          ) : null}
          <Btn onClick={onClose}>Zrušiť</Btn>
          <Btn
            variant="primary"
            disabled={busy || !row.question.trim()}
            onClick={() => void submit()}
          >
            {busy ? 'Ukladám…' : 'Uložiť'}
          </Btn>
        </div>
      </div>
    </CenterDialog>
  )
}

export const QuestionCard = ({ question, onOpen }: { question: Question; onOpen?: () => void }) => {
  const family = useFamily()
  const first = family.people.get(question.about[0])

  return (
    <li className="flex flex-col gap-2 rounded-[14px] border border-kr-line bg-kr-card px-4 py-3.5">
      <div className="flex items-start gap-2">
        <span
          className={`flex-1 text-[15px]/snug font-medium ${question.open ? 'text-kr-ink' : 'text-kr-muted line-through'}`}
        >
          {question.row.question}
        </span>
        {question.important && question.open ? (
          <Chip tone="clay" icon="star">
            dôležité
          </Chip>
        ) : null}
        {onOpen ? (
          <button
            type="button"
            aria-label="Upraviť otázku"
            onClick={onOpen}
            className="-m-1 cursor-pointer rounded-lg p-1.5 text-kr-muted hover:bg-kr-paper"
          >
            <Icon name="edit" className="size-4" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-kr-body">
        {first ? <PersonAvatar person={first} size={22} /> : null}
        <span>{question.about.map((id) => nameOrText(family, id)).join(', ') || 'všeobecná'}</span>
        {question.row.origin ? (
          <span className="text-kr-muted">· {question.row.origin}</span>
        ) : null}
      </div>
      {!question.open && question.row.answer ? (
        <p className="rounded-lg bg-kr-green-tint px-3 py-2 text-sm text-kr-green">
          {question.row.answer}
        </p>
      ) : null}
    </li>
  )
}
