'use client'

// Forms of the alumni CRM: a person's card, a contact in the log, a membership
// or role in the scouting path, and a picker for people. Each opens in a
// `Sheet` and saves through the context's `save()`.

import { useRouter } from 'next/navigation'
import { type FormEvent, useState } from 'react'

import { Field, Sheet } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import type { Change } from '@/lib/alumni/changes'
import {
  consentStates,
  contactStates,
  isoToday,
  type Person,
  statuses,
} from '@/lib/alumni/model'
import { type AlumnusRow, blankRow, joinList, newId, splitList } from '@/lib/alumni/schema'

const CHANNELS = ['WhatsApp', 'Signal', 'SMS', 'telefón', 'e-mail']

const byDisplay = (a: Person, b: Person) => a.display.localeCompare(b.display, 'sk')

/** A native select of everyone - quick on phones, searchable by typing on desktop. */
export const PersonSelect = ({
  value,
  onChange,
  id,
  emptyLabel = '— vyber —',
  only,
}: {
  value: string
  onChange: (id: string) => void
  id?: string
  emptyLabel?: string
  only?: Person[]
}) => {
  const alumni = useAlumni()
  const people = [...(only ?? alumni.people)].sort(byDisplay)

  return (
    <select id={id} className="al-input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {people.map((person) => (
        <option key={person.id} value={person.id}>
          {person.display}
          {person.nick && person.name ? ` — ${person.name}` : ''}
        </option>
      ))}
    </select>
  )
}

// ── A person's card ──────────────────────────────────────────────────────────

/** Everything that points at a person - removed with them. */
const removalsFor = (alumni: ReturnType<typeof useAlumni>, person: Person): Change[] => [
  { op: 'delete', tab: 'alumni', id: person.id },
  ...person.memberships.map((m): Change => ({ op: 'delete', tab: 'clenstvo', id: m.id })),
  ...person.roles.map((r): Change => ({ op: 'delete', tab: 'funkcie', id: r.id })),
  ...alumni.circles.flatMap((circle) =>
    circle.members
      .filter((member) => member.person === person)
      .map((member): Change => ({ op: 'delete', tab: 'kruhy_clenovia', id: member.linkId })),
  ),
  ...person.contacts.map((c): Change => ({ op: 'delete', tab: 'kontakty', id: c.id })),
]

export const PersonEditor = ({
  person,
  isOpen,
  onClose,
}: {
  person: Person | null
  isOpen: boolean
  onClose: () => void
}) => {
  const alumni = useAlumni()
  const { save, confirm } = useAlumniContext()
  const router = useRouter()
  const [row, setRow] = useState<AlumnusRow>(() => person?.row ?? blankRow('alumni', { consent: 'čaká', visibility: 'vedenie' }))
  const [error, setError] = useState('')
  const set = (key: keyof AlumnusRow) => (value: string) => setRow((r) => ({ ...r, [key]: value }))
  const skills = splitList(row.skills)
  const suggestions = alumni.allSkills
    .map(({ skill }) => skill)
    .filter((skill) => !skills.includes(skill))
    .slice(0, 12)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!row.nick.trim() && !row.firstName.trim() && !row.lastName.trim()) {
      setError('Doplň aspoň prezývku alebo meno.')

      return
    }
    const id = row.id || newId('a', row.nick || `${row.firstName} ${row.lastName}`)
    const label = row.nick || `${row.firstName} ${row.lastName}`.trim()
    onClose()
    const message = await save(
      [{ op: 'upsert', tab: 'alumni', row: { ...row, id } }],
      person ? `${label}: údaje` : `Nový alumni: ${label}`,
    )
    if (!message && !person) {
      router.push(`${ROUTE}/osoba/${encodeURIComponent(id)}`)
    }
  }

  const remove = async () => {
    if (!person) {
      return
    }
    const ok = await confirm(
      `Naozaj vymazať ${person.display} aj s jeho/jej cestou, kruhmi a denníkom kontaktov? Vráti sa to len ručne v tabuľke.`,
      { confirmLabel: 'Vymazať', danger: true },
    )
    if (ok) {
      onClose()
      router.push(ROUTE)
      await save(removalsFor(alumni, person), `Vymazaný alumni: ${person.display}`)
    }
  }

  const text = (key: keyof AlumnusRow, label: string, props: Record<string, string> = {}) => (
    <Field label={label}>
      <input className="al-input" value={row[key]} onChange={(e) => set(key)(e.target.value)} {...props} />
    </Field>
  )

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={person ? `Upraviť: ${person.display}` : 'Nový alumni'}
      footer={
        <>
          {person ? (
            <button type="button" className="al-btn al-btn-dashed mr-auto" onClick={remove}>
              Vymazať
            </button>
          ) : null}
          <button type="button" className="al-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button type="submit" form="person-form" className="al-btn al-btn-green">
            Uložiť
          </button>
        </>
      }
    >
      <form id="person-form" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <p className="m-0 text-sm font-semibold text-(--al-orange-ink)">{error}</p> : null}
        <div className="grid grid-cols-2 gap-3">
          {text('nick', 'Prezývka', { placeholder: 'Kuko' })}
          {text('born', 'Rok narodenia', { inputMode: 'numeric', placeholder: '1986' })}
          {text('firstName', 'Meno')}
          {text('lastName', 'Priezvisko')}
          {text('city', 'Mesto', { placeholder: 'Bratislava – Petržalka' })}
          {text('country', 'Krajina', { placeholder: 'ak nie Slovensko' })}
          {text('profession', 'Profesia')}
          {text('employer', 'Zamestnávateľ')}
        </div>
        <div className="flex flex-col gap-2">
          {text('skills', 'Vie pomôcť s', { placeholder: 'oddeľ čiarkou: statika, dodávka' })}
          {suggestions.length ? (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  className="al-chip min-h-8 text-[13px]"
                  onClick={() => set('skills')(joinList([...skills, skill]))}
                >
                  + {skill}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {text('phone', 'Telefón', { type: 'tel', inputMode: 'tel' })}
          {text('email', 'E-mail', { type: 'email', inputMode: 'email' })}
          <Field label="Kanál">
            <select className="al-input" value={row.channel} onChange={(e) => set('channel')(e.target.value)}>
              <option value="">—</option>
              {CHANNELS.map((channel) => (
                <option key={channel}>{channel}</option>
              ))}
            </select>
          </Field>
          {text('contactNote', 'Kedy a ako', { placeholder: 'večer po 18:00' })}
          <Field label="Vzťah" hint="Prázdne = odvodí sa z denníka kontaktov.">
            <select className="al-input" value={row.status} onChange={(e) => set('status')(e.target.value)}>
              <option value="">odvodiť z kontaktov</option>
              {statuses.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </Field>
        </div>
        <fieldset className="m-0 grid grid-cols-2 gap-3 rounded-lg border-[1.5px] border-dashed border-(--al-muted) p-3">
          <legend className="al-label px-1">Súhlas a viditeľnosť</legend>
          <Field label="Súhlas so spracovaním">
            <select className="al-input" value={row.consent} onChange={(e) => set('consent')(e.target.value)}>
              {consentStates.map((state) => (
                <option key={state}>{state}</option>
              ))}
            </select>
          </Field>
          {text('consentDate', 'Súhlas dňa', { type: 'date' })}
          <Field label="Kto vidí kontakty" className="col-span-2" hint="Dnes vidí alumni len vedenie. Voľba „aj alumni“ je pripravená na neskôr.">
            <select className="al-input" value={row.visibility} onChange={(e) => set('visibility')(e.target.value)}>
              <option value="vedenie">len vedenie</option>
              <option value="alumni">aj ostatní alumni (so súhlasom)</option>
            </select>
          </Field>
        </fieldset>
        <Field label="Poznámka">
          <textarea className="al-input" rows={3} value={row.note} onChange={(e) => set('note')(e.target.value)} />
        </Field>
      </form>
    </Sheet>
  )
}

// ── Contact log ──────────────────────────────────────────────────────────────

export const ContactEditor = ({
  isOpen,
  onClose,
  personId = '',
  outreachId = '',
  viaOptions,
  defaultState = 'stretnutie',
}: {
  isOpen: boolean
  onClose: () => void
  personId?: string
  outreachId?: string
  /** Spojky to pick „cez koho“ from; none = the field is hidden. */
  viaOptions?: Person[]
  defaultState?: string
}) => {
  const alumni = useAlumni()
  const { save } = useAlumniContext()
  const [person, setPerson] = useState(personId)
  const [date, setDate] = useState(isoToday())
  const [state, setState] = useState(defaultState)
  const [outreach, setOutreach] = useState(outreachId)
  const [via, setVia] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const guessVia = (id: string) => {
    const target = alumni.byId.get(id)
    const spojka = viaOptions?.find((option) =>
      target?.circles.some(({ circle }) => circle.spojky.includes(option)),
    )
    setVia(spojka?.id ?? '')
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!person) {
      setError('Vyber, s kým bol kontakt.')

      return
    }
    const who = alumni.byId.get(person)?.display ?? person
    onClose()
    void save(
      [
        {
          op: 'upsert',
          tab: 'kontakty',
          row: { id: newId('c'), person, date, state, outreach, via, note },
        },
      ],
      `Kontakt: ${who} – ${state}`,
    )
  }

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Zapísať kontakt"
      footer={
        <>
          <button type="button" className="al-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button type="submit" form="contact-form" className="al-btn al-btn-green">
            Zapísať
          </button>
        </>
      }
    >
      <form id="contact-form" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <p className="m-0 text-sm font-semibold text-(--al-orange-ink)">{error}</p> : null}
        {personId ? null : (
          <Field label="Kto">
            <PersonSelect
              value={person}
              onChange={(id) => {
                setPerson(id)
                guessVia(id)
              }}
            />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dátum">
            <input type="date" className="al-input" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Čo sa stalo">
            <select className="al-input" value={state} onChange={(e) => setState(e.target.value)}>
              {contactStates.map((each) => (
                <option key={each}>{each}</option>
              ))}
            </select>
          </Field>
        </div>
        {outreachId ? null : (
          <Field label="K osloveniu" hint="Nepovinné.">
            <select className="al-input" value={outreach} onChange={(e) => setOutreach(e.target.value)}>
              <option value="">—</option>
              {alumni.outreaches.map((each) => (
                <option key={each.id} value={each.id}>
                  {each.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {viaOptions?.length ? (
          <Field label="Cez spojku" hint="Komu patrí zásluha – počíta sa do spoľahlivosti spojky.">
            <PersonSelect value={via} onChange={setVia} only={viaOptions} emptyLabel="priamo" />
          </Field>
        ) : null}
        <Field label="Poznámka">
          <textarea
            className="al-input"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Prišiel, priniesol lešenie…"
          />
        </Field>
      </form>
    </Sheet>
  )
}

// ── Scouting path ────────────────────────────────────────────────────────────

/** Adds one line of the scouting path: membership in a unit, or a role. */
export const PathEditor = ({
  person,
  kind,
  isOpen,
  onClose,
}: {
  person: Person
  kind: 'clenstvo' | 'funkcie'
  isOpen: boolean
  onClose: () => void
}) => {
  const alumni = useAlumni()
  const { save } = useAlumniContext()
  const [unit, setUnit] = useState('')
  const [role, setRole] = useState('radca')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState('')
  const knownRoles = [
    ...new Set(alumni.groups.flatMap((group) => group.lanes.map((lane) => lane.role))),
  ]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!unit || !/^\d{4}/.test(from)) {
      setError('Vyber jednotku a napíš aspoň rok začiatku.')

      return
    }
    const unitName = alumni.unitById.get(unit)?.name ?? unit
    onClose()
    void save(
      [
        kind === 'clenstvo'
          ? {
              op: 'upsert',
              tab: 'clenstvo',
              row: { id: newId('m'), person: person.id, unit, from, to, note: '' },
            }
          : {
              op: 'upsert',
              tab: 'funkcie',
              row: { id: newId('f'), person: person.id, role, unit, from, to, note: '' },
            },
      ],
      kind === 'clenstvo'
        ? `${person.display}: člen ${unitName} ${from}–${to}`
        : `${person.display}: ${role} (${unitName}) ${from}–${to}`,
    )
  }

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={kind === 'clenstvo' ? 'Pridať členstvo' : 'Pridať funkciu'}
      footer={
        <>
          <button type="button" className="al-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button type="submit" form="path-form" className="al-btn al-btn-green">
            Pridať
          </button>
        </>
      }
    >
      <form id="path-form" onSubmit={submit} className="flex flex-col gap-4">
        {error ? <p className="m-0 text-sm font-semibold text-(--al-orange-ink)">{error}</p> : null}
        {kind === 'funkcie' ? (
          <Field label="Funkcia" hint="Napr. radca, radkyňa, vodca oddielu, vodca zboru, zástupca zboru.">
            <input className="al-input" list="known-roles" value={role} onChange={(e) => setRole(e.target.value)} />
            <datalist id="known-roles">
              {knownRoles.map((each) => (
                <option key={each} value={each} />
              ))}
            </datalist>
          </Field>
        ) : null}
        <Field label={kind === 'clenstvo' ? 'Družina alebo oddiel' : 'Jednotka'}>
          <select className="al-input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="">— vyber —</option>
            {alumni.units.map((each) => (
              <option key={each.id} value={each.id}>
                {each.kind === 'družina' ? `   ${each.name} (${each.parent?.name ?? 'družina'})` : each.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Od" hint="rok, napr. 2003">
            <input className="al-input" inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="Do" hint="prázdne = stále">
            <input className="al-input" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
      </form>
    </Sheet>
  )
}
