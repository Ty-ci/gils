'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react'

import {
  AddRelativeDialog,
  PersonEditor,
  type RelativeKind,
  relativeLabels,
} from '@/app/rodina/_components/editors'
import {
  PersonAvatar,
  personHref,
  portraitOf,
  toneDot,
  toneOf,
  toneText,
} from '@/app/rodina/_components/people'
import {
  Btn,
  BtnLink,
  Card,
  Chip,
  Icon,
  IconBtn,
  Segmented,
  SourceLine,
} from '@/app/rodina/_components/ui'
import { useFamily, useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
import {
  childrenOf,
  eventsOf,
  eventTypeInfo,
  type Family,
  mediaOf,
  parentsOf,
  partnersOf,
  questionsAbout,
  siblingsOf,
} from '@/lib/rodina/graph'
import {
  CARD_H,
  CARD_W,
  layoutTree,
  type TreeMode,
  treeModeLabels,
  treeModes,
  type TreeNode,
} from '@/lib/rodina/treeLayout'

const FOCUS_KEY = 'rodina:focus'

/** Someone to start the tree from: the most connected person. */
const defaultFocus = (family: Family) =>
  [...family.peopleList].sort(
    (a, b) =>
      parentsOf(family, b.id).length +
      childrenOf(family, b.id).length +
      partnersOf(family, b.id).length -
      (parentsOf(family, a.id).length +
        childrenOf(family, a.id).length +
        partnersOf(family, a.id).length),
  )[0]?.id ?? ''

const PersonPanel = ({
  id,
  onRoot,
  isRoot,
}: {
  id: string
  onRoot: () => void
  isRoot: boolean
}) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [editingPerson, setEditingPerson] = useState(false)
  const person = family.people.get(id)
  if (!person) {
    return null
  }
  const tone = toneOf(family, person)
  const media = mediaOf(family, id)
  const questions = questionsAbout(family, id).filter((question) => question.open)
  const facts = eventsOf(family, id).slice(0, 5)
  const portrait = portraitOf(family, person, 800)
  const count = (kind: string) => media.filter((item) => item.kind === kind).length

  return (
    <aside
      aria-label="Vybraná osoba"
      className="flex max-w-[420px] min-w-0 flex-[1_1_340px] flex-col gap-4 max-md:hidden"
    >
      <Card className="overflow-hidden">
        <div className="relative flex h-[190px] items-center justify-center bg-kr-photo text-[#8c7d66]">
          {portrait ? (
            <img
              src={portrait}
              alt={`Portrét: ${person.name}`}
              className="size-full object-cover"
            />
          ) : (
            <span className="flex flex-col items-center gap-1.5 text-xs">
              <Icon name="photo" className="size-7" />
              Zatiaľ bez fotky
            </span>
          )}
        </div>
        <div className="px-5 pt-5 pb-2">
          {person.branch ? (
            <p
              className={`flex items-center gap-2 text-[11px] font-semibold tracking-[0.08em] uppercase ${toneText[tone]}`}
            >
              <span className={`size-2 rounded-full ${toneDot[tone]}`} />
              {person.branch}
            </p>
          ) : null}
          <h2 className="mt-1.5 font-serif text-[28px]/[1.15] font-semibold text-kr-ink">
            {person.name}
          </h2>
          <p className="text-sm text-kr-muted">
            {[person.row.birthSurname && `rod. ${person.row.birthSurname}`, person.lifespan]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            <Chip icon="photo">{count('foto')} fotiek</Chip>
            <Chip icon="mic">{count('audio')} nahrávok</Chip>
            {count('video') ? <Chip icon="video">{count('video')} videí</Chip> : null}
          </div>
          <ul className="mt-4">
            {facts.map((event) => (
              <li key={event.id} className="flex gap-3 border-t border-kr-line py-3">
                <Icon
                  name={eventTypeInfo[event.type].icon}
                  className="mt-0.5 size-[17px] text-kr-muted"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-xs text-kr-muted">
                    {event.title || eventTypeInfo[event.type].label}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 font-medium text-kr-ink">
                    {[event.dateLabel, event.place?.name].filter(Boolean).join(', ') || '—'}
                    {event.uncertain ? <Chip tone="clay">neisté</Chip> : null}
                    {event.conflict ? <Chip tone="ochre">2 verzie</Chip> : null}
                  </span>
                  {event.source ? <SourceLine>{event.source.label}</SourceLine> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-kr-line bg-kr-paper px-5 py-3.5">
          <BtnLink href={personHref(id)} variant="primary">
            Otvoriť profil
            <Icon name="chev" className="size-4" />
          </BtnLink>
          {!isRoot ? (
            <Btn icon="target" onClick={onRoot}>
              Strom od tejto osoby
            </Btn>
          ) : null}
          <BtnLink href={`/rodina/mapa?osoby=${encodeURIComponent(id)}`} icon="map">
            Na mape
          </BtnLink>
          {editing ? (
            <Btn icon="edit" onClick={() => setEditingPerson(true)}>
              Upraviť
            </Btn>
          ) : null}
        </div>
      </Card>
      {questions.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-[18px] bg-kr-clay-tint px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-kr-clay-ink">
            <Icon name="help" className="size-[17px]" />
            {questions.length === 1 ? '1 otvorená otázka' : `${questions.length} otvorené otázky`}
          </p>
          <p className="text-sm text-kr-body">
            {questions.map((question) => question.row.question).join(' · ')}
          </p>
          <Link
            href="/rodina/otazky"
            className="text-[13px] font-semibold text-kr-clay-ink underline"
          >
            Zobraziť otázky
          </Link>
        </div>
      ) : null}
      {editingPerson ? (
        <PersonEditor person={person} onClose={() => setEditingPerson(false)} />
      ) : null}
    </aside>
  )
}

/**
 * Phones: the selected person as a card floating at the bottom of the tree,
 * in place of the side panel (which there would sit far below the tree).
 */
const PersonPeek = ({
  id,
  onRoot,
  isRoot,
}: {
  id: string
  onRoot: () => void
  isRoot: boolean
}) => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const [editingPerson, setEditingPerson] = useState(false)
  const person = family.people.get(id)
  if (!person) {
    return null
  }
  const open = questionsAbout(family, id).filter((question) => question.open).length

  return (
    <div
      data-no-pan
      className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-2xl border border-kr-line bg-kr-card p-2.5 shadow-kr md:hidden"
    >
      <Link href={personHref(id)} className="flex min-w-0 flex-1 items-center gap-2.5">
        <PersonAvatar person={person} size={44} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-serif text-[17px]/tight font-semibold text-kr-ink">
            {person.name}
          </span>
          <span className="truncate text-xs text-kr-muted">
            {[
              person.lifespan,
              person.row.birthSurname && `rod. ${person.row.birthSurname}`,
              open > 0 && `${open} ${open === 1 ? 'otázka' : 'otázky'}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </Link>
      {!isRoot ? (
        <IconBtn
          icon="target"
          label="Strom od tejto osoby"
          onClick={onRoot}
          className="size-11! rounded-full"
        />
      ) : null}
      {editing ? (
        <IconBtn
          icon="edit"
          label="Upraviť osobu"
          onClick={() => setEditingPerson(true)}
          className="size-11! rounded-full"
        />
      ) : null}
      <BtnLink href={personHref(id)} variant="primary" className="px-3.5">
        Profil
      </BtnLink>
      {editingPerson ? (
        <PersonEditor person={person} onClose={() => setEditingPerson(false)} />
      ) : null}
    </div>
  )
}

/** A copy of the set with `id` added, or taken out if it was there. */
const toggled = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set)
  if (!next.delete(id)) {
    next.add(id)
  }

  return next
}

const LINE = '#bfb29c'
const LINE_ON = '#2e4a6b'

/**
 * The tree's lines. Those of the active person (hovered, else selected) are
 * drawn last, on top, in the accent colour; the rest fade back.
 */
const TreeLines = ({
  layout,
  hovered,
  selected,
}: {
  layout: ReturnType<typeof layoutTree>
  hovered: string
  selected: string
}) => {
  const active = hovered || selected
  const tone = (on: boolean) => ({ color: on ? LINE_ON : LINE, opacity: active && !on ? 0.5 : 1 })

  return (
    <svg
      aria-hidden="true"
      width={layout.width}
      height={layout.height}
      className="absolute inset-0"
    >
      {[false, true].map((on) =>
        layout.lines
          .filter((line) => line.people.includes(active) === on)
          .map((line) => (
            <path
              key={line.key}
              d={line.d}
              fill="none"
              stroke={tone(on).color}
              strokeWidth={on ? 2.5 : 2}
              strokeOpacity={tone(on).opacity}
              strokeDasharray={line.dashed ? '6 5' : undefined}
              className="transition-[stroke,stroke-opacity] duration-150"
            />
          )),
      )}
      {layout.joints.map((joint) => {
        const on = joint.people.includes(active)

        return (
          <circle
            key={joint.key}
            cx={joint.x}
            cy={joint.y}
            r={4}
            fill={tone(on).color}
            fillOpacity={tone(on).opacity}
          />
        )
      })}
    </svg>
  )
}

/**
 * „Celá rodina“: a badge on a card whose relatives are left out (a partner's
 * parents and siblings) unfolds them; on an unfolded one it folds them back.
 */
const ExpandBadges = ({
  mode,
  nodes,
  expanded,
  onToggle,
}: {
  mode: TreeMode
  nodes: TreeNode[]
  expanded: ReadonlySet<string>
  onToggle: (id: string) => void
}) => {
  const family = useFamily()
  if (mode !== 'vsetci') {
    return null
  }

  return nodes.map((node) => {
    const open = expanded.has(node.id)
    if (!open && node.hidden === 0) {
      return null
    }
    const name = family.people.get(node.id)?.name ?? ''

    return (
      <button
        key={`more-${node.id}`}
        type="button"
        onClick={() => onToggle(node.id)}
        aria-label={
          open
            ? `Skryť rodinu osoby ${name}`
            : `Zobraziť ďalších príbuzných osoby ${name} (${node.hidden})`
        }
        title={open ? 'Skryť jeho/jej rodinu' : 'Zobraziť jeho/jej rodinu'}
        style={{ left: node.x + CARD_W - 22, top: node.y - 11 }}
        className="absolute inline-flex h-[22px] min-w-[30px] cursor-pointer items-center justify-center rounded-full border border-kr-edge bg-kr-card px-1.5 text-[11px] font-semibold text-kr-accent tabular-nums hover:bg-kr-accent-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kr-accent"
      >
        {open ? '−' : `+${node.hidden}`}
      </button>
    )
  })
}

/** One finger pans, two pinch to zoom; a short tap still reaches the card under it. */
type Gesture = {
  pointers: Map<number, { x: number; y: number }>
  start: { x: number; y: number; ox: number; oy: number } | null
  pinch: { dist: number; zoom: number; ox: number; oy: number; mx: number; my: number } | null
  moved: boolean
}

export const TreeView = () => {
  const family = useFamily()
  const { editing } = useFamilyContext()
  const router = useRouter()
  const params = useSearchParams()
  const [root, setRoot] = useState(() => params.get('osoba') ?? '')
  const [selected, setSelected] = useState(root)
  const [mode, setMode] = useState<TreeMode>((params.get('pohlad') as TreeMode | null) ?? 'hodiny')
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [adding, setAdding] = useState<RelativeKind | null>(null)
  const [creating, setCreating] = useState(false)
  /** People in „Celá rodina“ whose own family (parents, siblings) is unfolded. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  /** The person under the mouse: their lines are highlighted in place of the selected one's. */
  const [hovered, setHovered] = useState('')
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<Gesture>({ pointers: new Map(), start: null, pinch: null, moved: false })
  /** After expanding or collapsing, the person clicked stays where it was on screen. */
  const anchor = useRef<{ id: string; x: number; y: number } | null>(null)

  // Pick a root once the family is here: the URL, the last one seen, or the most connected person.
  useEffect(() => {
    if (root && family.people.has(root)) {
      return
    }
    let remembered = ''
    try {
      remembered = window.localStorage.getItem(FOCUS_KEY) ?? ''
    } catch {
      // No storage: fall through.
    }
    const next = family.people.has(remembered) ? remembered : defaultFocus(family)
    setRoot(next)
    setSelected(next)
  }, [family, root])

  const layout = useMemo(
    () => layoutTree(family, root, mode, 4, expanded),
    [family, root, mode, expanded],
  )

  const centerOn = (id: string, nextZoom = zoom) => {
    const node = layout.nodes.find((item) => item.id === id)
    const box = viewport.current
    if (!node || !box) {
      return
    }
    setOffset({
      x: box.clientWidth / 2 - (node.x + CARD_W / 2) * nextZoom,
      y: Math.min(box.clientHeight / 2 - (node.y + CARD_H / 2) * nextZoom, 40),
    })
  }

  // Re-centre when the root or the view changes.
  useEffect(() => {
    const kept = anchor.current
    anchor.current = null
    const node = kept && layout.nodes.find((item) => item.id === kept.id)
    if (kept && node) {
      setOffset({ x: kept.x - node.x * zoom, y: kept.y - node.y * zoom })

      return
    }
    centerOn(root)
    try {
      if (root) {
        window.localStorage.setItem(FOCUS_KEY, root)
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, mode, expanded, layout.nodes.length])

  const changeMode = (value: TreeMode) => {
    setMode(value)
    router.replace(`/rodina?osoba=${encodeURIComponent(root)}&pohlad=${value}`, { scroll: false })
  }

  /** Unfolds (or folds back) a person's own family, keeping them in place on screen. */
  const toggleExpanded = (id: string) => {
    const node = layout.nodes.find((item) => item.id === id)
    if (node) {
      anchor.current = { id, x: offset.x + node.x * zoom, y: offset.y + node.y * zoom }
    }
    setExpanded((current) => toggled(current, id))
  }

  const reroot = (id: string) => {
    setRoot(id)
    setSelected(id)
    setExpanded(new Set())
    router.replace(`/rodina?osoba=${encodeURIComponent(id)}&pohlad=${mode}`, { scroll: false })
  }

  const zoomBy = (factor: number) => {
    const box = viewport.current
    const next = Math.min(1.6, Math.max(0.35, zoom * factor))
    if (box) {
      const cx = box.clientWidth / 2
      const cy = box.clientHeight / 2
      setOffset((current) => ({
        x: cx - ((cx - current.x) / zoom) * next,
        y: cy - ((cy - current.y) / zoom) * next,
      }))
    }
    setZoom(next)
  }

  // The wheel listener is attached once, so it reads the live zoom from a ref.
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom

  // Panning may start on a person's card too (on a phone they cover much of
  // the tree): the pointer is only captured once it moves, so a tap stays a
  // click on the card, and the click after a drag is swallowed.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement
    if (
      // Dialogs portaled out of the canvas still bubble here through React.
      !event.currentTarget.contains(target) ||
      target.closest('[data-no-pan]') ||
      (event.pointerType === 'mouse' && event.button !== 0)
    ) {
      return
    }
    const gesture = drag.current
    gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (gesture.pointers.size === 1) {
      gesture.moved = false
      gesture.start = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y }
    } else if (gesture.pointers.size === 2) {
      const [a, b] = [...gesture.pointers.values()]
      const rect = event.currentTarget.getBoundingClientRect()
      gesture.moved = true
      gesture.pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        zoom,
        ox: offset.x,
        oy: offset.y,
        mx: (a.x + b.x) / 2 - rect.left,
        my: (a.y + b.y) / 2 - rect.top,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current
    if (!gesture.pointers.has(event.pointerId)) {
      return
    }
    gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const { pinch, start } = gesture
    if (pinch && gesture.pointers.size >= 2) {
      const [a, b] = [...gesture.pointers.values()]
      const rect = event.currentTarget.getBoundingClientRect()
      const next = Math.min(
        1.6,
        Math.max(0.35, (pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.dist),
      )
      const mx = (a.x + b.x) / 2 - rect.left
      const my = (a.y + b.y) / 2 - rect.top
      zoomRef.current = next
      setZoom(next)
      setOffset({
        x: mx - ((pinch.mx - pinch.ox) / pinch.zoom) * next,
        y: my - ((pinch.my - pinch.oy) / pinch.zoom) * next,
      })

      return
    }
    if (!start) {
      return
    }
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!gesture.moved && Math.abs(dx) + Math.abs(dy) > 6) {
      gesture.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (gesture.moved) {
      setOffset({ x: start.ox + dx, y: start.oy + dy })
    }
  }
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current
    gesture.pointers.delete(event.pointerId)
    if (gesture.pointers.size < 2) {
      gesture.pinch = null
    }
    // One finger left after a pinch: carry on panning from where it is now.
    const [rest] = [...gesture.pointers.values()]
    gesture.start = rest ? { x: rest.x, y: rest.y, ox: offset.x, oy: offset.y } : null
  }

  useEffect(() => {
    const box = viewport.current
    if (!box) {
      return undefined
    }
    // The wheel zooms around the cursor. Line-based deltas (Firefox) are scaled to pixels;
    // pinch gestures arrive as Ctrl + wheel with small deltas, so they get a stronger factor.
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY
      const current = zoomRef.current
      const next = Math.min(
        1.6,
        Math.max(0.35, current * Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0015))),
      )
      if (next === current) {
        return
      }
      const rect = box.getBoundingClientRect()
      const px = event.clientX - rect.left
      const py = event.clientY - rect.top
      zoomRef.current = next
      setZoom(next)
      setOffset((o) => ({
        x: px - ((px - o.x) / current) * next,
        y: py - ((py - o.y) / current) * next,
      }))
    }
    box.addEventListener('wheel', onWheel, { passive: false })

    return () => box.removeEventListener('wheel', onWheel)
  }, [])

  /** Arrow keys walk the family: up to a parent, down to a child, sideways to partners and siblings. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keys from dialogs portaled out of the canvas (they still bubble here through
    // React) and from the phone peek's own controls are not for walking the tree.
    const target = event.target as HTMLElement
    if (!event.currentTarget.contains(target) || target.closest('[data-no-pan]')) {
      return
    }
    const row = [...partnersOf(family, selected), ...siblingsOf(family, selected)]
    const visible = new Set(layout.nodes.map((node) => node.id))
    const pick = (ids: string[]) => ids.find((id) => visible.has(id))
    let next: string | undefined
    if (event.key === 'ArrowUp') {
      next = pick(parentsOf(family, selected))
    } else if (event.key === 'ArrowDown') {
      next = pick(childrenOf(family, selected))
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const xs = layout.nodes.filter((node) => row.includes(node.id))
      const me = layout.nodes.find((node) => node.id === selected)
      if (me) {
        const side = xs.filter((node) =>
          event.key === 'ArrowRight' ? node.x > me.x : node.x < me.x,
        )
        side.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))
        next = side[0]?.id
      }
    } else if (event.key === 'Enter' && selected) {
      router.push(personHref(selected))
    } else if (event.key === 'Escape' && selected) {
      setSelected('')
    }
    if (next) {
      event.preventDefault()
      setSelected(next)
      document.getElementById(`card-${next}`)?.focus()
    }
  }

  if (family.peopleList.length === 0) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-24 text-center">
        <h1 className="font-serif text-3xl font-semibold text-kr-ink">Kronika je zatiaľ prázdna</h1>
        <p>
          Začnite sebou alebo najstarším človekom, o ktorom viete. Zapnite „Upravovať“ vpravo hore.
        </p>
        {editing ? (
          <Btn variant="primary" icon="plus" onClick={() => setCreating(true)}>
            Pridať prvú osobu
          </Btn>
        ) : null}
        {creating ? <PersonEditor person={null} onClose={() => setCreating(false)} /> : null}
      </div>
    )
  }

  const selectedNode = layout.nodes.find((node) => node.id === selected)

  return (
    <div className="mx-auto flex max-w-[1376px] flex-wrap items-start gap-6 md:px-8 md:pt-6 md:pb-10">
      <section
        aria-label="Rodokmeň"
        className="min-w-0 flex-[999_1_640px] overflow-hidden bg-kr-card md:rounded-[18px] md:border md:border-kr-line"
      >
        <div className="flex items-center gap-x-4 gap-y-2.5 border-b border-kr-line px-3 py-2 md:flex-wrap md:px-4 md:py-3.5">
          <div className="max-md:hidden">
            <Segmented
              label="Zobrazenie stromu"
              value={mode}
              onChange={changeMode}
              options={treeModes.map((value) => ({ value, label: treeModeLabels[value] }))}
            />
          </div>
          {/* Phones: the four views in one compact picker. */}
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-kr-muted md:hidden">
            <Icon name="tree" className="size-4 shrink-0" />
            <span className="sr-only">Zobrazenie stromu</span>
            <select
              value={mode}
              onChange={(event) => changeMode(event.target.value as TreeMode)}
              className="min-h-10 min-w-0 flex-1 rounded-full border border-kr-line bg-kr-paper px-3 text-[15px] font-medium text-kr-ink"
            >
              {treeModes.map((value) => (
                <option key={value} value={value}>
                  {treeModeLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex shrink-0 gap-1.5">
            {editing ? (
              <Btn icon="plus" onClick={() => setCreating(true)} className="max-md:min-h-10">
                Osoba
              </Btn>
            ) : null}
            <span className="flex gap-1.5 max-md:hidden">
              <IconBtn icon="zoomout" label="Oddialiť" onClick={() => zoomBy(0.85)} />
              <IconBtn icon="zoomin" label="Priblížiť" onClick={() => zoomBy(1.18)} />
              <IconBtn
                icon="target"
                label="Vycentrovať na vybranú osobu"
                onClick={() => centerOn(selected || root)}
              />
            </span>
          </div>
        </div>
        {/* The tree canvas: drag to pan, wheel or pinch to zoom, arrows to walk. */}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div
          ref={viewport}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClickCapture={(event) => {
            if (drag.current.moved) {
              drag.current.moved = false
              event.stopPropagation()
              event.preventDefault()

              return
            }
            // A click on the empty canvas (not a card or a control) clears the selection.
            // Dialogs opened from inside are portaled out: their clicks still bubble here
            // through React, but are not in the canvas DOM, so they are left alone.
            const target = event.target as HTMLElement
            if (
              event.currentTarget.contains(target) &&
              !target.closest(
                'button, a, input, select, [role="group"], [data-no-pan]',
              )
            ) {
              setSelected('')
            }
          }}
          onKeyDown={onKeyDown}
          className={`relative cursor-grab touch-none overflow-clip bg-kr-paper bg-[radial-gradient(#e3d9c8_1px,transparent_1px)] bg-size-[22px_22px] select-none active:cursor-grabbing md:h-[min(72vh,760px)] ${
            // Phones: everything between the top bar + this toolbar and the tab bar (+ edit strip).
            editing
              ? 'h-[calc(100dvh-250px-env(safe-area-inset-bottom))]'
              : 'h-[calc(100dvh-186px-env(safe-area-inset-bottom))]'
          }`}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{
              width: layout.width,
              height: layout.height,
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            }}
          >
            <TreeLines layout={layout} hovered={hovered} selected={selected} />
            {layout.nodes.map((node) => {
              const person = family.people.get(node.id)
              if (!person) {
                return null
              }
              const isSelected = node.id === selected
              const questions = questionsAbout(family, node.id).filter(
                (question) => question.open,
              ).length

              return (
                <button
                  key={node.id}
                  id={`card-${node.id}`}
                  type="button"
                  aria-label={`${person.name}, ${person.lifespan}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelected(node.id)}
                  onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(node.id)}
                  onPointerLeave={() => setHovered('')}
                  onDoubleClick={() => router.push(personHref(node.id))}
                  style={{ left: node.x, top: node.y, width: CARD_W, height: CARD_H }}
                  className={`absolute flex cursor-pointer items-center gap-2.5 rounded-[14px] bg-kr-card px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kr-accent ${
                    isSelected
                      ? 'border-2 border-kr-accent shadow-kr'
                      : person.uncertain
                        ? 'border-[1.5px] border-dashed border-kr-edge'
                        : 'border border-kr-line hover:border-kr-edge'
                  }`}
                >
                  <PersonAvatar person={person} size={44} />
                  <span className="flex min-w-0 flex-col gap-px">
                    <span className="truncate font-serif text-[15px]/tight font-semibold text-kr-ink">
                      {person.name}
                    </span>
                    <span className="text-xs font-medium text-kr-body tabular-nums">
                      {person.lifespan || '—'}
                    </span>
                    <span
                      className={`truncate text-[11px] ${questions ? 'text-kr-clay-ink' : 'text-kr-muted'}`}
                    >
                      {questions
                        ? `${questions} ${questions === 1 ? 'otázka' : 'otázky'}`
                        : person.row.birthSurname
                          ? `rod. ${person.row.birthSurname}`
                          : person.living
                            ? 'žijúci'
                            : (person.birth?.place?.name ?? '')}
                    </span>
                  </span>
                </button>
              )
            })}
            <ExpandBadges
              mode={mode}
              nodes={layout.nodes}
              expanded={expanded}
              onToggle={toggleExpanded}
            />
            {editing && selectedNode ? (
              <div
                role="group"
                aria-label={`Pridať príbuzného k osobe ${family.people.get(selected)?.name ?? ''}`}
                className="absolute flex -translate-x-1/2 gap-1 rounded-full border border-kr-line bg-kr-card p-1 shadow-kr"
                style={{ left: selectedNode.x + CARD_W / 2, top: selectedNode.y + CARD_H + 10 }}
              >
                {(['rodic', 'partner', 'dieta', 'surodenec'] as RelativeKind[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setAdding(kind)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap text-kr-accent hover:bg-kr-accent-tint"
                  >
                    <Icon name="plus" className="size-3.5" />
                    {relativeLabels[kind]}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {/* Phones: zoom on the tree itself (pinch works too), the selected person below. */}
          <div data-no-pan className="absolute top-3 right-3 flex flex-col gap-1.5 md:hidden">
            <IconBtn
              icon="zoomin"
              label="Priblížiť"
              onClick={() => zoomBy(1.18)}
              className="size-11! rounded-full shadow-kr"
            />
            <IconBtn
              icon="zoomout"
              label="Oddialiť"
              onClick={() => zoomBy(0.85)}
              className="size-11! rounded-full shadow-kr"
            />
            <IconBtn
              icon="target"
              label="Vycentrovať na vybranú osobu"
              onClick={() => centerOn(selected || root)}
              className="size-11! rounded-full shadow-kr"
            />
          </div>
          {selected ? (
            <PersonPeek id={selected} isRoot={selected === root} onRoot={() => reroot(selected)} />
          ) : null}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-kr-line px-4 py-3 text-xs text-kr-muted max-md:hidden">
          {family.branches.slice(0, 3).map((branch, index) => (
            <span key={branch} className="flex items-center gap-1.5">
              <span
                className={`size-2.5 rounded-full ${['bg-kr-accent', 'bg-kr-clay', 'bg-kr-ochre'][index]}`}
              />
              {branch}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-[18px] rounded-sm border-[1.5px] border-dashed border-kr-edge" />
            neisté údaje
          </span>
          <span>~ približný dátum</span>
          {mode === 'vsetci' ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-flex h-4 items-center rounded-full border border-kr-edge px-1 text-[10px] font-semibold text-kr-accent">
                +2
              </span>
              rozbalí rodinu partnera
            </span>
          ) : null}
          <span className="ml-auto max-md:hidden">
            Ťahaním posúvate · kolieskom približujete · šípky prechádzajú medzi príbuznými
          </span>
        </div>
      </section>
      {selected ? (
        <PersonPanel id={selected} isRoot={selected === root} onRoot={() => reroot(selected)} />
      ) : null}
      {adding && family.people.get(selected) ? (
        <AddRelativeDialog
          person={family.people.get(selected)!}
          kind={adding}
          onClose={() => setAdding(null)}
        />
      ) : null}
      {creating ? <PersonEditor person={null} onClose={() => setCreating(false)} /> : null}
    </div>
  )
}
