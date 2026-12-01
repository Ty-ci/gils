'use client'

/* eslint-disable no-void -- "void" marks fire-and-forget calls */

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
import { useFeedback } from '@/app/rodina/_lib/feedback'
import useDraft, { type Restore, useGuardedClose } from '@/app/rodina/_lib/useDraft'
import { newId, type Question } from '@/lib/rodina/graph'
import { blankRow, joinIds, type QuestionRow } from '@/lib/rodina/schema'

type QuestionDraft = { row: QuestionRow; about: string[]; whoMode: 'person' | 'text' }

export const QuestionEditor = ({
  question,
  initial,
  onClose,
  restore,
}: {
  question?: Question | null
  initial?: Partial<QuestionRow>
  onClose: () => void
  /** Reopened after a failed save. */
  restore?: Restore<QuestionDraft>
}) => {
  const family = useFamily()
  const { saveFrom } = useFamilyContext()
  const { confirm } = useFeedback()
  const startRow = question?.row ?? blankRow('otazky', { status: 'otvorená', ...initial })
  const draft = useDraft<QuestionDraft>(
    {
      row: startRow,
      about: question?.about ?? (initial?.about ? initial.about.split(',') : []),
      whoMode: !startRow.whoKnows || family.people.has(startRow.whoKnows) ? 'person' : 'text',
    },
    restore?.draft,
  )
  const { row } = draft.value
  const [about, setAbout] = draft.field('about')
  const [whoMode, setWhoMode] = draft.field('whoMode')
  const set = (patch: Partial<QuestionRow>) =>
    draft.update(
      (current) => ({ ...current, row: { ...current.row, ...patch } as QuestionRow }),
      `row:${Object.keys(patch).join(',')}`,
    )
  const close = useGuardedClose(draft.isDirty, onClose)
  const answered = row.status.startsWith('zodpoved')

  const submit = async (remove = false) => {
    if (
      remove &&
      !(await confirm('Zmazať túto otázku?', { confirmLabel: 'Zmazať', danger: true }))
    ) {
      return
    }
    const id =
      row.id ||
      newId(
        'q',
        row.question.slice(0, 30),
        family.questions.map((q) => q.id),
      )
    saveFrom(
      remove
        ? [{ op: 'delete', tab: 'otazky', id }]
        : [{ op: 'upsert', tab: 'otazky', row: { ...row, id, about: joinIds(about) } }],
      `Otázka „${row.question.slice(0, 60)}“ ${remove ? 'zmazaná' : question ? (answered ? 'zodpovedaná' : 'upravená') : 'pridaná'}`,
      onClose,
      remove
        ? undefined
        : (error, closeAgain) => (
            <QuestionEditor
              question={question}
              initial={initial}
              onClose={closeAgain}
              restore={{ draft: draft.value, error }}
            />
          ),
    )
  }

  return (
    <CenterDialog
      isOpen
      onClose={close}
      draft={draft}
      title={question ? 'Otázka' : 'Nová otázka'}
    >
      <div className="flex flex-col gap-4">
        {restore ? <ErrorNote>{restore.error}</ErrorNote> : null}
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
              onClick={() => void submit(true)}
            >
              Zmazať
            </Btn>
          ) : null}
          <Btn onClick={() => void close()}>Zrušiť</Btn>
          <Btn variant="primary" disabled={!row.question.trim()} onClick={() => void submit()}>
            Uložiť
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
