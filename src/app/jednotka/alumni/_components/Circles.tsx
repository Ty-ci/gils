'use client'

// Kruhy a spojky: the influence network made simple. A circle is a group that
// still sticks together; a spojka is the person through whom a message really
// reaches it. The map lays circles out by generation, with spojky in several
// circles drawn as bridges. The reach plan picks the fewest spojky that cover
// an audience and lists who must be written to directly.

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type FormEvent, useMemo, useState } from 'react'

import { PersonSelect } from '@/app/jednotka/alumni/_components/editors'
import { personHref } from '@/app/jednotka/alumni/_components/PersonBits'
import { Empty, Field, Icon, PageHead, Sheet } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, useAlumni, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import type { Change } from '@/lib/alumni/changes'
import {
  type Alumni,
  type Circle,
  circleKinds,
  formatDate,
  isoToday,
  parseYear,
  planReach,
  relayLabel,
  suggestSpojka,
  ZBOR_COLOR,
} from '@/lib/alumni/model'
import { blankRow, type CircleRow, joinList, newId } from '@/lib/alumni/schema'

const kindColor: Record<string, string> = {
  vedenie: ZBOR_COLOR,
  družina: '#2F4A3A',
  roveri: '#3D6A8C',
  záujem: '#8C7A2E',
  lokalita: '#8C7A2E',
}
const kindFill: Record<string, string> = {
  vedenie: '#E7E1D0',
  družina: '#E4EBDF',
  roveri: '#E1E9EF',
  záujem: '#EFE7CF',
  lokalita: '#EFE7CF',
}
const rowOf = (kind: string) => (kind === 'vedenie' ? 0 : kind === 'družina' ? 1 : 2)

// ── The map ──────────────────────────────────────────────────────────────────

const MAP_W = 860
const MAP_H = 380

const CircleMap = ({ alumni }: { alumni: Alumni }) => {
  const layout = useMemo(() => {
    const first = alumni.firstYear
    const last = alumni.lastYear
    const x = (year: number) => 50 + ((year - first) / Math.max(1, last - first)) * (MAP_W - 170)
    const nodes = alumni.circles.map((circle) => {
      const [a, b] = circle.years.split(/[–-]/).map((part) => parseYear(part.trim()))
      const spans = circle.members.flatMap(({ person }) => (person.span ? [person.span] : []))
      const mid =
        a !== null && a !== undefined
          ? (a + (b ?? a)) / 2
          : spans.length
            ? spans.reduce((sum, span) => sum + (span.from + span.to) / 2, 0) / spans.length
            : last - 5

      return {
        circle,
        x: x(mid),
        y: 80 + rowOf(circle.kind) * 115,
        r: 14 + Math.sqrt(circle.members.length) * 5,
      }
    })
    // Nudge overlapping circles apart, a few rounds.
    for (let round = 0; round < 40; round += 1) {
      nodes.forEach((a, i) =>
        nodes.slice(i + 1).forEach((b) => {
          const dx = b.x - a.x
          const dy = b.y - a.y
          const distance = Math.hypot(dx, dy) || 1
          const overlap = a.r + b.r + 10 - distance
          if (overlap > 0) {
            const push = overlap / 2
            a.x -= (dx / distance) * push
            b.x += (dx / distance) * push
            a.y -= (dy / distance) * push * 0.6
            b.y += (dy / distance) * push * 0.6
          }
        }),
      )
      nodes.forEach((node) => {
        node.x = Math.max(node.r + 8, Math.min(MAP_W - 120 - node.r, node.x))
        node.y = Math.max(node.r + 24, Math.min(MAP_H - 30 - node.r, node.y))
      })
    }
    const byCircle = new Map(nodes.map((node) => [node.circle, node]))
    const bridges = alumni.people
      .filter((person) => person.circles.filter((c) => c.spojka).length > 1)
      .map((person) => {
        const ends = person.circles
          .filter((c) => c.spojka)
          .map(({ circle }) => byCircle.get(circle))
          .filter((node): node is (typeof nodes)[number] => Boolean(node))

        return {
          person,
          ends,
          x: ends.reduce((sum, end) => sum + end.x, 0) / ends.length,
          y: ends.reduce((sum, end) => sum + end.y, 0) / ends.length - 18,
        }
      })
    const ticks = [0, 1, 2, 3].map((i) => {
      const year = Math.round(first + ((last - first) * i) / 3)

      return { year, x: x(year) }
    })

    return { nodes, bridges, ticks }
  }, [alumni])

  return (
    <div className="overflow-x-auto px-2 pt-2">
      <svg
        role="img"
        aria-label="Kruhy rozložené podľa generácie; oranžové body sú spojky vo viacerých kruhoch"
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="block w-full min-w-[640px]"
      >
        {layout.ticks.map((tick) => (
          <g key={tick.year}>
            <line x1={tick.x} x2={tick.x} y1={16} y2={MAP_H - 22} stroke="#d9cfb8" />
            <text x={tick.x} y={MAP_H - 6} textAnchor="middle" fontSize={11} fill="#5e5a4f" className="al-mono">
              {tick.year}
            </text>
          </g>
        ))}
        {['VEDENIE', 'DRUŽINY', 'ROVERI · ZÁUJEM · MIESTO'].map((label, i) => (
          <text key={label} x={MAP_W - 8} y={84 + i * 115} textAnchor="end" fontSize={10.5} fill="#5e5a4f" className="al-mono">
            {label}
          </text>
        ))}
        {layout.bridges.map((bridge) =>
          bridge.ends.map((end) => (
            <line
              key={`${bridge.person.id}-${end.circle.id}`}
              x1={bridge.x}
              y1={bridge.y}
              x2={end.x}
              y2={end.y}
              stroke="#a8430f"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
          )),
        )}
        {layout.nodes.map((node) => {
          const lonely = node.circle.spojky.length === 0
          const words = node.circle.name.split(' ')
          const half = Math.ceil(words.length / 2)

          return (
            <a key={node.circle.id} href={`#${node.circle.id}`} aria-label={`${node.circle.name}, ${node.circle.members.length} ľudí`}>
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r}
                fill={kindFill[node.circle.kind] ?? '#EFE7CF'}
                stroke={lonely ? '#a8430f' : (kindColor[node.circle.kind] ?? '#23251f')}
                strokeWidth={lonely ? 2.5 : 2}
                strokeDasharray={lonely ? '6 4' : undefined}
              />
              <text x={node.x} y={node.y - 2} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="#23251f" className="al-display">
                {words.slice(0, half).join(' ')}
              </text>
              <text x={node.x} y={node.y + 12} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="#23251f" className="al-display">
                {[words.slice(half).join(' '), `· ${node.circle.members.length}`].filter(Boolean).join(' ')}
              </text>
              {lonely ? (
                <text x={node.x} y={node.y + node.r + 14} textAnchor="middle" fontSize={10} fontWeight={600} fill="#8a3409" className="al-mono">
                  BEZ SPOJKY
                </text>
              ) : null}
            </a>
          )
        })}
        {layout.bridges.map((bridge) => (
          <a key={bridge.person.id} href={personHref(bridge.person.id)}>
            <circle cx={bridge.x} cy={bridge.y} r={8} fill="#a8430f" stroke="#23251f" strokeWidth={1.5} />
            <text x={bridge.x + 12} y={bridge.y + 4} fontSize={12.5} fontWeight={700} fill="#8a3409" className="al-display">
              {bridge.person.display}
            </text>
          </a>
        ))}
      </svg>
    </div>
  )
}

// ── Circle cards ─────────────────────────────────────────────────────────────

const CircleEditor = ({ circle, onClose }: { circle: Circle | null; onClose: () => void }) => {
  const { save, confirm } = useAlumniContext()
  const [row, setRow] = useState<CircleRow>(() => circle?.row ?? blankRow('kruhy', { kind: 'družina' }))
  const set = (key: keyof CircleRow) => (value: string) => setRow((r) => ({ ...r, [key]: value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!row.name.trim()) {
      return
    }
    onClose()
    void save(
      [{ op: 'upsert', tab: 'kruhy', row: { ...row, id: row.id || newId('k', row.name) } }],
      circle ? `Kruh ${row.name}: údaje` : `Nový kruh: ${row.name}`,
    )
  }

  const remove = async () => {
    if (circle && (await confirm(`Vymazať kruh ${circle.name}? Ľudia ostanú, zmizne len kruh.`, { confirmLabel: 'Vymazať', danger: true }))) {
      onClose()
      void save(
        [
          { op: 'delete', tab: 'kruhy', id: circle.id },
          ...circle.members.map((m): Change => ({ op: 'delete', tab: 'kruhy_clenovia', id: m.linkId })),
        ],
        `Vymazaný kruh: ${circle.name}`,
      )
    }
  }

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={circle ? `Kruh: ${circle.name}` : 'Nový kruh'}
      footer={
        <>
          {circle ? (
            <button type="button" className="al-btn al-btn-dashed mr-auto" onClick={remove}>
              Vymazať
            </button>
          ) : null}
          <button type="button" className="al-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button type="submit" form="circle-form" className="al-btn al-btn-green">
            Uložiť
          </button>
        </>
      }
    >
      <form id="circle-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Názov">
          <input className="al-input" required value={row.name} onChange={(e) => set('name')(e.target.value)} placeholder="Krtkovia '97–'03" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Typ">
            <select className="al-input" value={row.kind} onChange={(e) => set('kind')(e.target.value)}>
              {circleKinds.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </Field>
          <Field label="Roky" hint="napr. 1997 – 2003">
            <input className="al-input" value={row.years} onChange={(e) => set('years')(e.target.value)} />
          </Field>
        </div>
        <Field label="Popis">
          <textarea className="al-input" rows={3} value={row.description} onChange={(e) => set('description')(e.target.value)} placeholder="Čo ich drží spolu – vodácka partia, chodia spolu na hory…" />
        </Field>
      </form>
    </Sheet>
  )
}

const CircleCard = ({ circle, onEdit }: { circle: Circle; onEdit: () => void }) => {
  const alumni = useAlumni()
  const { editing, save } = useAlumniContext()
  const [adding, setAdding] = useState('')
  const suggestion = circle.spojky.length === 0 ? suggestSpojka(circle) : null
  const color = kindColor[circle.kind] ?? ZBOR_COLOR
  const lonely = circle.spojky.length === 0

  const setSpojka = (personId: string, on: boolean) => {
    const member = circle.members.find((m) => m.person.id === personId)
    if (member) {
      void save(
        [{ op: 'upsert', tab: 'kruhy_clenovia', row: { id: member.linkId, circle: circle.id, person: personId, spojka: on ? 'áno' : '' } }],
        `${member.person.display}: ${on ? 'je' : 'už nie je'} spojka kruhu ${circle.name}`,
      )
    }
  }

  return (
    <article
      id={circle.id}
      className="flex scroll-mt-4 flex-col gap-2.5 rounded-lg bg-(--al-card) p-4"
      style={
        lonely
          ? { border: '2px dashed var(--al-orange)' }
          : { border: `1.5px solid ${color}`, boxShadow: `inset 0 4px 0 ${color}` }
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <h3 className="al-display m-0 text-[19px]/tight font-bold text-(--al-ink)">{circle.name}</h3>
          <span className="al-mono text-xs text-(--al-muted)">
            {[circle.kind, circle.years].filter(Boolean).join(' · ')}
          </span>
        </div>
        <span className="al-display text-[22px]/none font-bold">{circle.members.length}</span>
      </div>
      {circle.description ? <p className="m-0 text-[13px] text-(--al-body)">{circle.description}</p> : null}
      {circle.spojky.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {circle.spojky.map((spojka) => (
            <li key={spojka.id} className="flex items-center gap-2 text-sm">
              <Icon name="signal" className="size-4 text-(--al-orange)" />
              <Link href={personHref(spojka.id)} className="al-display font-bold no-underline">
                {spojka.display}
              </Link>
              <span className="flex-1 text-(--al-muted)">
                {relayLabel(spojka) ? `preposlal(a) ${relayLabel(spojka)}` : 'zatiaľ neoslovená'}
              </span>
              {editing ? (
                <button type="button" className="cursor-pointer bg-transparent text-xs text-(--al-orange-ink) underline" onClick={() => setSpojka(spojka.id, false)}>
                  zrušiť
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-md bg-(--al-highlight) p-2.5 text-sm text-(--al-orange-deep)">
          <span>
            <b>Kruh bez spojky.</b>{' '}
            {suggestion ? (
              <>
                Návrh: <b>{suggestion.display}</b> – najčastejšie odpovedá.
              </>
            ) : (
              'Vyber niekoho, kto s partiou drží kontakt.'
            )}
          </span>
          {editing && suggestion ? (
            <button type="button" className="al-btn al-btn-small self-start border-(--al-orange-ink)! bg-transparent! text-(--al-orange-ink)!" onClick={() => setSpojka(suggestion.id, true)}>
              Určiť {suggestion.display} za spojku
            </button>
          ) : null}
        </div>
      )}
      <details className="text-sm">
        <summary className="min-h-9 cursor-pointer content-center text-(--al-body)">Členovia</summary>
        <ul className="m-0 mt-1 flex list-none flex-wrap gap-1.5 p-0">
          {circle.members.map(({ person, spojka, linkId }) => (
            <li key={person.id} className="flex items-center">
              <Link href={personHref(person.id)} className={`al-tag no-underline ${spojka ? 'border-(--al-orange)! font-semibold' : ''}`}>
                {person.display}
              </Link>
              {editing ? (
                <span className="flex">
                  {!spojka ? (
                    <button type="button" aria-label={`${person.display} ako spojka`} title="Urobiť spojkou" className="flex size-8 cursor-pointer items-center justify-center bg-transparent text-(--al-orange)" onClick={() => setSpojka(person.id, true)}>
                      <Icon name="signal" className="size-3.5" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Odobrať ${person.display}`}
                    className="flex size-8 cursor-pointer items-center justify-center bg-transparent text-(--al-muted)"
                    onClick={() => void save([{ op: 'delete', tab: 'kruhy_clenovia', id: linkId }], `${person.display} odobratý z kruhu ${circle.name}`)}
                  >
                    <Icon name="x" className="size-3.5" />
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {editing ? (
          <div className="mt-2 flex gap-2">
            <PersonSelect value={adding} onChange={setAdding} emptyLabel="+ pridať člena…" />
            <button
              type="button"
              className="al-btn al-btn-small"
              disabled={!adding}
              onClick={() => {
                const id = adding
                setAdding('')
                void save(
                  [{ op: 'upsert', tab: 'kruhy_clenovia', row: { id: `${circle.id}:${id}`, circle: circle.id, person: id, spojka: '' } }],
                  `Do kruhu ${circle.name} pribudol ${alumni.byId.get(id)?.display ?? id}`,
                )
              }}
            >
              Pridať
            </button>
          </div>
        ) : null}
      </details>
      <div className="flex items-center justify-between border-t border-dashed border-(--al-line) pt-2 text-[13px] text-(--al-muted)">
        <span>Posledné oslovenie: {circle.lastOutreach ? formatDate(circle.lastOutreach, 'month') : 'nikdy'}</span>
        {editing ? (
          <button type="button" className="cursor-pointer bg-transparent text-(--al-green) underline" onClick={onEdit}>
            upraviť
          </button>
        ) : null}
      </div>
    </article>
  )
}

// ── Reach plan ───────────────────────────────────────────────────────────────

const STEP_FILLS = ['#2F4A3A', '#3E5F4B', '#4F735C', '#A8430F', '#5E5A4F', '#3D6A8C', '#6B4C7A', '#8C7A2E']

const DEFAULT_MESSAGE =
  'Ahoj {prezývka}! [Čo chystáme a kedy.] Pošleš to prosím ďalej {kruh}? Kto príde, nech sa ozve. Vďaka, vedenie Jednotky'

const ReachPlanPanel = ({ alumni }: { alumni: Alumni }) => {
  const { audience, setAudience, editing, save, notify } = useAlumniContext()
  const router = useRouter()
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [name, setName] = useState('')
  const [message, setMessage] = useState(DEFAULT_MESSAGE)
  const [showDirect, setShowDirect] = useState(false)

  const people = useMemo(() => {
    if (audience) {
      return audience.ids.flatMap((id) => {
        const person = alumni.byId.get(id)

        return person && person.status !== 'nedohľadateľný' ? [person] : []
      })
    }

    return alumni.people.filter((person) => person.hasContact)
  }, [alumni, audience])
  const plan = useMemo(() => planReach(alumni, people, excluded), [alumni, people, excluded])
  const share = people.length ? Math.round((plan.covered.size / people.length) * 100) : 0
  const emails = plan.direct.map((person) => person.row.email).filter(Boolean)

  const start = async () => {
    const id = newId('o', name || 'oslovenie')
    const error = await save(
      [
        {
          op: 'upsert',
          tab: 'oslovenia',
          row: {
            id,
            name: name.trim() || `Oslovenie ${formatDate(isoToday())}`,
            date: isoToday(),
            audience: audience?.label ?? 'všetci s kontaktom',
            audienceIds: audience ? joinList(people.map((p) => p.id)) : '',
            message,
            spojky: joinList(plan.steps.map((step) => step.spojka.id)),
            status: 'beží',
          },
        },
      ],
      `Nové oslovenie: ${name || id}`,
    )
    if (!error) {
      setAudience(null)
      router.push(`${ROUTE}/oslovenia/${encodeURIComponent(id)}`)
    }
  }

  return (
    <aside aria-label="Plán oslovenia" className="al-card al-lifted flex flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <span className="al-mono text-xs text-(--al-muted)">PLÁN OSLOVENIA</span>
        <label htmlFor="plan-name" className="sr-only">
          Názov oslovenia
        </label>
        <input
          id="plan-name"
          className="al-display min-h-11 border-0 border-b-2 border-(--al-ink) bg-transparent px-1 text-[21px] font-bold text-(--al-ink)"
          placeholder="Brigáda, 2 %, stretnutie…"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="al-label">Koho chceš zasiahnuť</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="al-tag al-tag-green px-2.5 py-0.5 text-[13px]">
            {audience ? audience.label : `všetci s kontaktom · ${people.length}`}
          </span>
          {audience ? (
            <button type="button" className="cursor-pointer bg-transparent text-[13px] text-(--al-orange-ink) underline" onClick={() => setAudience(null)}>
              všetci
            </button>
          ) : null}
          <Link href={ROUTE} className="text-[13px]">
            vybrať v adresári
          </Link>
        </div>
      </div>

      {plan.steps.length ? (
        <>
          <div className="al-sheet flex flex-col gap-2 p-3.5">
            <div className="flex items-baseline gap-2">
              <span className="al-display text-[34px]/none font-bold">{share} %</span>
              <span className="text-sm">
                <b>
                  {plan.steps.length} {plan.steps.length === 1 ? 'spojka' : plan.steps.length < 5 ? 'spojky' : 'spojok'}
                </b>{' '}
                dosiahne {plan.covered.size} z {people.length}
              </span>
            </div>
            <div aria-hidden="true" className="flex h-3.5 overflow-hidden rounded-[3px] border-[1.5px] border-(--al-ink)">
              {plan.steps.map((step, index) => (
                <span
                  key={step.spojka.id}
                  style={{ width: `${(step.gain / Math.max(1, people.length)) * 100}%`, background: STEP_FILLS[index % STEP_FILLS.length] }}
                  className="border-r-[1.5px] border-(--al-paper)"
                />
              ))}
              <span className="al-hatch flex-1" />
            </div>
            <span className="text-[13px] text-(--al-body)">Každá ďalšia spojka pridá čo najviac nových ľudí.</span>
          </div>
          <ol className="m-0 flex list-none flex-col p-0">
            {plan.steps.map((step, index) => (
              <li key={step.spojka.id} className="grid min-h-[52px] grid-cols-[28px_1fr_auto_auto] items-center gap-2.5 border-b border-dashed border-(--al-line)">
                <span
                  className="al-mono flex size-6 items-center justify-center rounded-full text-xs font-semibold text-[#fff8ee]"
                  style={{ background: STEP_FILLS[index % STEP_FILLS.length] }}
                >
                  {index + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <Link href={personHref(step.spojka.id)} className="al-display font-bold no-underline">
                    {step.spojka.display}
                  </Link>
                  <span className="truncate text-xs text-(--al-muted)">{step.circles.map((c) => c.name).join(', ')}</span>
                </span>
                <span className="al-mono text-sm font-semibold">+{step.gain}</span>
                <button
                  type="button"
                  aria-label={`Vynechať ${step.spojka.display}`}
                  title="Vynechať – nahradí ho/ju iná spojka"
                  className="flex size-10 cursor-pointer items-center justify-center bg-transparent text-(--al-muted)"
                  onClick={() => setExcluded((set) => new Set([...set, step.spojka.id]))}
                >
                  <Icon name="x" className="size-4" />
                </button>
              </li>
            ))}
            {plan.next ? (
              <li className="grid min-h-[52px] grid-cols-[28px_1fr_auto] items-center gap-2.5 text-(--al-muted)">
                <span className="size-6 rounded-full border-[1.5px] border-dashed border-[#8c846f]" />
                <span className="text-[13px]">
                  Ďalšia spojka ({plan.next.spojka.display}) by pridala len {plan.next.gain} – tých oslov radšej priamo.
                </span>
                <span className="al-mono text-sm">+{plan.next.gain}</span>
              </li>
            ) : null}
          </ol>
          {excluded.size ? (
            <button type="button" className="cursor-pointer self-start bg-transparent text-[13px] text-(--al-orange-ink) underline" onClick={() => setExcluded(new Set())}>
              Vrátiť vynechané spojky ({excluded.size})
            </button>
          ) : null}
        </>
      ) : (
        <Empty>Pre tento výber nie je žiadna spojka. Urč spojky v kruhoch – alebo oslov ľudí priamo.</Empty>
      )}

      <div className="flex flex-col gap-2 rounded-md border-[1.5px] border-dashed border-(--al-ink) p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm">
            <b>{plan.direct.length} ľudí</b> mimo dosahu spojok → priamo
          </span>
          <button
            type="button"
            className="al-btn al-btn-small shrink-0"
            disabled={!emails.length}
            onClick={() => {
              void navigator.clipboard.writeText(emails.join(', ')).then(
                () => notify(`Skopírovaných ${emails.length} e-mailov – vlož ich do skrytej kópie.`),
                () => notify('Kopírovanie nevyšlo.', 'error'),
              )
            }}
          >
            <Icon name="copy" className="size-4" />
            E-maily ({emails.length})
          </button>
        </div>
        {plan.direct.length ? (
          <button type="button" className="cursor-pointer self-start bg-transparent text-[13px] text-(--al-green) underline" onClick={() => setShowDirect((s) => !s)}>
            {showDirect ? 'skryť' : 'ukázať koho'}
          </button>
        ) : null}
        {showDirect ? (
          <p className="m-0 text-[13px]">
            {plan.direct.map((person, index) => (
              <span key={person.id}>
                {index ? ', ' : ''}
                <Link href={personHref(person.id)}>{person.display}</Link>
                {person.row.email ? '' : ' (tel.)'}
              </span>
            ))}
          </p>
        ) : null}
      </div>

      <Field label="Správa pre spojky" hint="{prezývka} a {kruh} sa doplnia každej spojke zvlášť.">
        <textarea className="al-input text-sm" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>

      {editing ? (
        <button type="button" className="al-btn al-btn-primary min-h-[52px]" disabled={!plan.steps.length} onClick={() => void start()}>
          Spustiť oslovenie →
        </button>
      ) : (
        <p className="m-0 text-[13px] text-(--al-muted)">Oslovenie spustíš v režime úprav (tlačidlo „Upravovať“ hore).</p>
      )}
    </aside>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

const Circles = () => {
  const alumni = useAlumni()
  const { editing } = useAlumniContext()
  const [editingCircle, setEditingCircle] = useState<Circle | null | 'new'>(null)
  const outside = alumni.people.filter((person) => person.circles.length === 0 && person.hasContact).length
  const spojky = alumni.people.filter((person) => person.isSpojka).length
  const lonely = alumni.circles.filter((circle) => circle.spojky.length === 0).length

  return (
    <div className="mx-auto flex max-w-[1440px] flex-wrap items-start gap-6 px-4 pt-6 pb-12 md:px-6 md:pt-7">
      <div className="flex min-w-0 flex-[999_1_640px] flex-col gap-5">
        <PageHead
          kicker="ZÁPISNÍK Č. 3 · KOMUNIKAČNÁ SIEŤ"
          title="Kruhy a spojky"
          actions={
            editing ? (
              <button type="button" className="al-btn" onClick={() => setEditingCircle('new')}>
                <Icon name="plus" />
                Nový kruh
              </button>
            ) : null
          }
        >
          <p className="m-0 max-w-[620px] text-(--al-body)">
            Kruh je partia, ktorá drží spolu aj po rokoch. Spojka je človek, cez ktorého sa k nej správa
            naozaj dostane. Namiesto {alumni.people.length} ľudí oslovíš pár spojok.
          </p>
        </PageHead>

        <section aria-label="Mapa kruhov" className="al-sheet flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-(--al-ink) px-4 py-3">
            <h2 className="al-display m-0 text-[13px] font-bold tracking-[0.12em] uppercase">Mapa kruhov podľa generácie</h2>
            <span className="al-mono text-xs text-(--al-muted)">
              {alumni.circles.length} kruhov · {spojky} spojok · {lonely} bez spojky · {outside} ľudí mimo kruhov
            </span>
          </div>
          {alumni.circles.length ? <CircleMap alumni={alumni} /> : <div className="p-4"><Empty>Zatiaľ žiadne kruhy.</Empty></div>}
          <div className="flex flex-wrap gap-4 px-4 pt-2 pb-3.5 text-[13px] text-(--al-body)">
            <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-full border-[1.5px] border-(--al-ink) bg-(--al-orange)" />spojka vo viacerých kruhoch</span>
            <span>veľkosť kruhu = počet ľudí</span>
            <span className="flex items-center gap-1.5"><span className="size-3.5 rounded-full border-2 border-dashed border-(--al-orange)" />kruh bez spojky</span>
          </div>
        </section>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
          {alumni.circles.map((circle) => (
            <CircleCard key={circle.id} circle={circle} onEdit={() => setEditingCircle(circle)} />
          ))}
        </div>
      </div>

      <div className="min-w-[300px] flex-[1_1_360px] lg:sticky lg:top-4 lg:max-w-[420px]">
        <ReachPlanPanel alumni={alumni} />
      </div>

      {editingCircle ? (
        <CircleEditor circle={editingCircle === 'new' ? null : editingCircle} onClose={() => setEditingCircle(null)} />
      ) : null}
    </div>
  )
}

export default Circles
