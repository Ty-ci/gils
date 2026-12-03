'use client'

// Small building blocks of the alumni CRM: icons, avatars, the year strip,
// status dots, form fields and the dialog shell. The look is `alumni.css`.

import type { ReactNode } from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'

import { fontVariables } from '@/app/jednotka/alumni/_lib/fonts'
import type { Interval, Person, Status } from '@/lib/alumni/model'

// ── Icons ────────────────────────────────────────────────────────────────────

const paths = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-2',
  plus: 'M12 5v14M5 12h14',
  phone:
    'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  chat: 'M4 18l1.5-4A8 8 0 1 1 9 18.5z',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  signal:
    'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8.5 16a3.5 3.5 0 0 1 7 0',
  lineage: 'M6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4M6 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4M6 7v10M6 12h10',
  circles: 'M8 4a5 5 0 1 0 0 10A5 5 0 0 0 8 4M16 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10',
  filter: 'M4 6h16M7 12h10M10 18h4',
  back: 'm15 5-7 7 7 7',
  chev: 'm9 6 6 6-6 6',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12 5 5 9-10',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  sheet: 'M4 3h16v18H4zM4 9h16M4 15h16M10 3v18',
  refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 4v3M12 17v3M4 12h3M17 12h3M12 8l2.2 4-2.2 4-2.2-4z',
} as const

export type IconName = keyof typeof paths

export const Icon = ({ name, className = '' }: { name: IconName; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`shrink-0 ${className.includes('size-') ? '' : 'size-5'} ${className}`}
  >
    <path d={paths[name]} />
  </svg>
)

// ── People ───────────────────────────────────────────────────────────────────

export const Avatar = ({ person, size = 40 }: { person: Person; size?: number }) => (
  <span
    aria-hidden="true"
    className="al-display flex shrink-0 items-center justify-center rounded-full font-bold"
    style={{
      width: size,
      height: size,
      fontSize: Math.round(size * 0.34),
      background: 'var(--al-paper)',
      border: `${person.isSpojka ? 2 : 1.5}px solid var(--al-ink)`,
      boxShadow: person.isSpojka ? '0 0 0 2px var(--al-card), 0 0 0 4px var(--al-orange)' : 'none',
    }}
  >
    {person.initials}
  </span>
)

const statusStyle: Record<Status, React.CSSProperties> = {
  aktívny: { background: 'var(--al-green)' },
  občas: { background: 'var(--al-sage)', boxShadow: 'inset 0 0 0 2px var(--al-green)' },
  spiaci: { background: 'transparent', boxShadow: 'inset 0 0 0 2px var(--al-muted)' },
  nedohľadateľný: { background: 'transparent', border: '2px dashed var(--al-orange)' },
}

export const StatusDot = ({ status, size = 9 }: { status: Status; size?: number }) => (
  <span
    aria-hidden="true"
    className="inline-block shrink-0 rounded-full"
    style={{ width: size, height: size, boxSizing: 'border-box', ...statusStyle[status] }}
  />
)

export const SpojkaTag = () => (
  <span className="al-spojka-tag" title="Spojka – cez neho/ňu sa správa dostane do kruhu">
    SPOJKA
  </span>
)

/**
 * The years someone was in the troop, on a fixed axis: a thin bar for the
 * whole time, solid where they held a role.
 */
export const YearStrip = ({
  span,
  leads,
  color,
  first,
  last,
  width = 144,
  height = 10,
}: {
  span: Interval | null
  leads: Interval[]
  color: string
  first: number
  last: number
  width?: number
  height?: number
}) => {
  const scale = width / Math.max(1, last - first)
  const x = (year: number) => Math.max(0, Math.min(width, (year - first) * scale))
  const tick = 10 * scale

  return (
    <span
      aria-hidden="true"
      className="al-ticks relative block shrink-0"
      style={{ width, height, ['--al-tick' as string]: `${tick}px` }}
    >
      {span ? (
        <span
          className="absolute"
          style={{
            left: x(span.from),
            width: Math.max(2, x(span.to) - x(span.from)),
            top: height * 0.3,
            height: height * 0.4,
            background: color,
            opacity: 0.45,
          }}
        />
      ) : null}
      {leads.map((lead, index) => (
        <span
          // Two roles can share the same years: the position keeps keys unique.
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          className="absolute top-0"
          style={{
            left: x(lead.from),
            width: Math.max(2, x(lead.to) - x(lead.from)),
            height,
            background: color,
          }}
        />
      ))}
    </span>
  )
}

// ── Layout bits ──────────────────────────────────────────────────────────────

export const PageHead = ({
  kicker,
  title,
  children,
  actions,
}: {
  kicker: string
  title: string
  children?: ReactNode
  actions?: ReactNode
}) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="al-mono text-xs tracking-[0.06em] text-(--al-muted)">{kicker}</span>
      <h1 className="al-display m-0 text-[34px]/none font-bold tracking-[-0.01em] text-(--al-ink) md:text-[44px]">
        {title}
      </h1>
      {children}
    </div>
    {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-lg border-[1.5px] border-dashed border-(--al-dash) p-6 text-center text-sm text-(--al-muted)">
    {children}
  </p>
)

// ── Forms ────────────────────────────────────────────────────────────────────

export const Field = ({
  label,
  hint,
  children,
  className = '',
}: {
  label: string
  hint?: string
  children: ReactNode
  className?: string
}) => (
   
  <label className={`flex flex-col gap-1.5 ${className}`}>
    <span className="al-label">{label}</span>
    {children}
    {hint ? <span className="text-xs text-(--al-muted)">{hint}</span> : null}
  </label>
)

// ── Dialogs ──────────────────────────────────────────────────────────────────

/**
 * A sheet: slides up from the bottom on phones, a centred card on wide
 * screens. Title, scrolling body and a footer of actions.
 */
export const Sheet = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
}: {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) => (
  <ModalOverlay
    isOpen={isOpen}
    onOpenChange={(open) => {
      if (!open) {
        onClose()
      }
    }}
    isDismissable
    className={`al-vars ${fontVariables} fixed inset-0 z-60 flex items-end justify-center bg-[#23251f66] md:items-start md:p-4 md:pt-[8vh]`}
  >
    <Modal className="flex max-h-[92vh] w-full max-w-[600px] flex-col rounded-t-2xl border-[1.5px] border-(--al-ink) bg-(--al-card) outline-none md:rounded-xl md:shadow-[4px_4px_0_var(--al-ink)]">
      <Dialog className="flex min-h-0 flex-col outline-none">
        <div className="flex items-center gap-3 border-b-[1.5px] border-(--al-ink) px-5 py-3">
          <Heading slot="title" className="al-display m-0 text-xl font-bold text-(--al-ink)">
            {title}
          </Heading>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavrieť"
            className="ml-auto flex size-11 cursor-pointer items-center justify-center rounded-full text-(--al-ink) hover:bg-(--al-paper)"
          >
            <Icon name="x" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-(--al-line) bg-(--al-paper) px-5 py-3 pb-[max(12px,var(--phone-bottom))] md:pb-3">
            {footer}
          </div>
        ) : null}
      </Dialog>
    </Modal>
  </ModalOverlay>
)
