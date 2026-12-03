'use client'

// Small building blocks of the chronicle: icons, avatars, chips, buttons,
// form fields and the dialog shell. The look is the paper-and-ink one from the
// design canvas; tokens are the `kr-*` colours in globals.css.

import Link from 'next/link'
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'

import { useBackToClose } from '@/app/rodina/_lib/backToClose'
import type { DraftControls } from '@/app/rodina/_lib/useDraft'

// ── Screen ───────────────────────────────────────────────────────────────────

const PHONE_QUERY = '(max-width: 767.98px)'

/** Below Tailwind's `md`: the phone layout. False on the server. */
export const useIsPhone = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(PHONE_QUERY)
      query.addEventListener('change', onChange)

      return () => query.removeEventListener('change', onChange)
    },
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  )

/** An element's current width in px (0 until measured). */
export const useWidth = (ref: RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const element = ref.current
    if (!element) {
      return undefined
    }
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(element)

    return () => observer.disconnect()
  }, [ref])

  return width
}

// ── Icons ────────────────────────────────────────────────────────────────────

const paths = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-2',
  plus: 'M12 5v14M5 12h14',
  photo: 'M3 5h18v14H3zM21 16l-5-5-8 8M9 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
  mic: 'M9 3h6v11H9zM5 11a7 7 0 0 0 14 0M12 18v3',
  video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11ZM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',
  tree: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  users:
    'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 20a6.5 6.5 0 0 1 13 0M17 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M16 14.5a5 5 0 0 1 5.5 5',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  play: 'M7 5v14l12-7L7 5Z',
  pause: 'M8 5v14M16 5v14',
  chev: 'm9 6 6 6-6 6',
  back: 'm15 6-6 6 6 6',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'm5 12 5 5 9-10',
  zoomin: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5M8 11h6M11 8v6',
  zoomout: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5M8 11h6',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5ZM4 19a2 2 0 0 1 2-2h13',
  school: 'm2 9 10-5 10 5-10 5L2 9ZM6 11v5c3 2 9 2 12 0v-5',
  work: 'M3 7h18v13H3zM9 7V5h6v2',
  home: 'M4 11 12 4l8 7v9H4v-9ZM10 20v-5h4v5',
  star: 'm12 4 2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.2 7 19l1.2-5.6L4 9.6 9.6 9 12 4Z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  drive: 'm8 4h8l6 10-4 6H6l-4-6 6-10ZM8 4l6 10M16 4l-6 10M2 14h20',
  quote: 'M7 7h4v4c0 3-2 5-4 5M14 7h4v4c0 3-2 5-4 5',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  baby: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 21a7 7 0 0 1 14 0',
  cross: 'M12 3v18M7 8h10',
  rings: 'M9 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM15 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10',
  move: 'M5 12h14M13 6l6 6-6 6',
  layers: 'm12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  doc: 'M6 3h9l4 4v14H6zM14 3v5h5',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'm15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  refresh: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
  sheet: 'M4 3h16v18H4zM4 9h16M4 15h16M10 3v18',
} as const

export type IconKey = keyof typeof paths

export const Icon = ({
  name,
  className = 'size-[18px]',
}: {
  name: IconKey
  className?: string
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <path d={paths[name]} />
  </svg>
)

// ── Avatars and chips ────────────────────────────────────────────────────────

export type Tone = 'accent' | 'clay' | 'ochre'

const toneClasses: Record<Tone, string> = {
  accent: 'bg-kr-accent-tint text-kr-accent',
  clay: 'bg-kr-clay-tint text-kr-clay-ink',
  ochre: 'bg-kr-ochre-tint text-kr-ochre-ink',
}

export const Avatar = ({
  initials,
  tone = 'ochre',
  size = 44,
  uncertain = false,
  src,
}: {
  initials: string
  tone?: Tone
  size?: number
  uncertain?: boolean
  src?: string | null
}) => (
  <span
    aria-hidden="true"
    style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-serif font-semibold ${toneClasses[tone]} ${
      uncertain ? 'border-[1.5px] border-dashed border-kr-muted' : 'border border-kr-line'
    }`}
  >
    {src ? <img src={src} alt="" className="size-full object-cover" loading="lazy" /> : initials}
  </span>
)

export const Chip = ({
  children,
  icon,
  tone = 'plain',
  className = '',
}: {
  children: ReactNode
  icon?: IconKey
  tone?: 'plain' | 'clay' | 'ochre' | 'accent' | 'green' | 'dark'
  className?: string
}) => {
  const tones = {
    plain: 'bg-kr-paper text-kr-body border-kr-line',
    clay: 'bg-kr-clay-tint text-kr-clay-ink border-kr-clay-tint',
    ochre: 'bg-kr-ochre-tint text-kr-ochre-ink border-kr-ochre-tint',
    accent: 'bg-kr-accent-tint text-kr-accent border-kr-accent-tint',
    green: 'bg-kr-green-tint text-kr-green border-kr-green-tint',
    dark: 'bg-kr-ink text-kr-card border-kr-ink',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs/none font-medium whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {icon ? <Icon name={icon} className="size-3.5" /> : null}
      {children}
    </span>
  )
}

export const SourceLine = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5 text-xs/snug text-kr-muted">
    <Icon name="quote" className="size-3" />
    <span>{children}</span>
  </span>
)

export const Eyebrow = ({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) => (
  <p className={`text-[11px] font-semibold tracking-[0.08em] text-kr-muted uppercase ${className}`}>
    {children}
  </p>
)

// ── Buttons ──────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark'

const variantClasses: Record<Variant, string> = {
  primary: 'bg-kr-accent text-white hover:bg-kr-accent-700 border border-kr-accent',
  secondary: 'bg-kr-card text-kr-body border border-kr-line hover:border-kr-edge',
  ghost: 'bg-transparent text-kr-accent hover:bg-kr-accent-tint border border-transparent',
  danger: 'bg-kr-card text-kr-clay-ink border border-kr-clay-tint hover:bg-kr-clay-tint',
  dark: 'bg-kr-ink text-kr-card border border-kr-ink',
}

const btnBase =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kr-accent disabled:cursor-not-allowed disabled:opacity-50'

export const btn = (variant: Variant = 'secondary', extra = '') =>
  `${btnBase} ${variantClasses[variant]} ${extra}`

export const Btn = ({
  variant = 'secondary',
  icon,
  children,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconKey }) => (
  <button type="button" className={btn(variant, className)} {...rest}>
    {icon ? <Icon name={icon} className="size-4" /> : null}
    {children}
  </button>
)

export const BtnLink = ({
  href,
  variant = 'secondary',
  icon,
  children,
  className = '',
}: {
  href: string
  variant?: Variant
  icon?: IconKey
  children: ReactNode
  className?: string
}) => (
  <Link href={href} className={btn(variant, className)}>
    {icon ? <Icon name={icon} className="size-4" /> : null}
    {children}
  </Link>
)

export const IconBtn = ({
  icon,
  label,
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconKey; label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-kr-line bg-kr-card text-kr-body hover:border-kr-edge focus-visible:outline-2 focus-visible:outline-kr-accent ${className}`}
    {...rest}
  >
    <Icon name={icon} className="size-[18px]" />
  </button>
)

/** A row of mutually exclusive pills (aria-pressed). */
export const Segmented = <T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: {
  options: { value: T; label: string; icon?: IconKey }[]
  value: T
  onChange: (value: T) => void
  label: string
  size?: 'sm' | 'md'
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
    {options.map((option) => {
      const on = option.value === value

      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={on}
          onClick={() => onChange(option.value)}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-kr-accent ${
            size === 'sm' ? 'min-h-8' : 'min-h-9'
          } ${on ? 'border-kr-ink bg-kr-ink text-kr-card' : 'border-kr-line bg-kr-card text-kr-body hover:border-kr-edge'}`}
        >
          {option.icon ? <Icon name={option.icon} className="size-3.5" /> : null}
          {option.label}
        </button>
      )
    })}
  </div>
)

// ── Cards and layout ─────────────────────────────────────────────────────────

export const Card = ({
  children,
  className = '',
  as: Tag = 'section',
  ...rest
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'aside' | 'article'
  'aria-label'?: string
  'aria-labelledby'?: string
  id?: string
}) => (
  <Tag className={`rounded-[20px] border border-kr-line bg-kr-card ${className}`} {...rest}>
    {children}
  </Tag>
)

export const PageTitle = ({
  title,
  sub,
  actions,
}: {
  title: string
  sub?: ReactNode
  actions?: ReactNode
}) => (
  <div className="flex flex-wrap items-end gap-4">
    <div>
      <h1 className="font-serif text-[40px]/[1.1] font-semibold text-kr-ink max-md:text-[30px]">
        {title}
      </h1>
      {sub ? <p className="mt-1.5 text-kr-muted">{sub}</p> : null}
    </div>
    {actions ? <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div> : null}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl border border-dashed border-kr-edge bg-kr-paper p-4 text-sm text-kr-muted">
    {children}
  </p>
)

// ── Form fields ──────────────────────────────────────────────────────────────

export const inputClass =
  'block min-h-11 w-full rounded-[10px] border border-kr-edge bg-kr-card px-3 text-[15px] text-kr-ink placeholder:text-kr-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-kr-accent'

export const Field = ({
  label,
  hint,
  children,
  className = '',
}: {
  label: string
  hint?: ReactNode
  children: ReactNode
  className?: string
}) => (
  <label
    className={`flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-kr-body ${className}`}
  >
    {label}
    {children}
    {hint ? <span className="text-xs font-normal text-kr-muted">{hint}</span> : null}
  </label>
)

export const TextInput = ({
  label,
  hint,
  value,
  onChange,
  placeholder,
  type = 'text',
  className,
}: {
  label: string
  hint?: ReactNode
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  className?: string
}) => (
  <Field label={label} hint={hint} className={className}>
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    />
  </Field>
)

export const TextArea = ({
  label,
  hint,
  value,
  onChange,
  rows = 3,
  className,
}: {
  label: string
  hint?: ReactNode
  value: string
  onChange: (value: string) => void
  rows?: number
  className?: string
}) => (
  <Field label={label} hint={hint} className={className}>
    <textarea
      rows={rows}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${inputClass} resize-y py-2.5 leading-normal`}
    />
  </Field>
)

export const Select = ({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  className?: string
}) => (
  <Field label={label} className={className}>
    <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </Field>
)

export const SectionLabel = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-2 text-[11px] font-semibold tracking-[0.08em] text-kr-muted uppercase">
    {children}
  </h3>
)

// ── Dialog ───────────────────────────────────────────────────────────────────

/** Whether a key press lands in a text field - its own undo then wins. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/**
 * Undo / redo of a dialog's unsaved form, next to its ×. Ctrl+Z and
 * Ctrl+Shift+Z (or Ctrl+Y) step too - outside text fields, which keep their
 * own undo - while the dialog is the top-most one.
 */
const DraftButtons = ({ draft, isTop }: { draft: DraftControls; isTop: () => boolean }) => {
  const latest = useRef({ draft, isTop })
  useEffect(() => {
    latest.current = { draft, isTop }
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        (key !== 'z' && key !== 'y') ||
        isTyping(event.target) ||
        !latest.current.isTop()
      ) {
        return
      }
      event.preventDefault()
      if (key === 'y' || event.shiftKey) {
        latest.current.draft.redo()
      } else {
        latest.current.draft.undo()
      }
    }
    window.addEventListener('keydown', listener)

    return () => window.removeEventListener('keydown', listener)
  }, [])

  return (
    <span className="flex gap-1">
      <IconBtn
        icon="undo"
        label="Späť (Ctrl+Z)"
        onClick={draft.undo}
        disabled={!draft.canUndo}
        className="rounded-full disabled:cursor-not-allowed disabled:opacity-40"
      />
      <IconBtn
        icon="redo"
        label="Znova (Ctrl+Shift+Z)"
        onClick={draft.redo}
        disabled={!draft.canRedo}
        className="rounded-full disabled:cursor-not-allowed disabled:opacity-40"
      />
    </span>
  )
}

type DialogProps = {
  isOpen: boolean
  /**
   * Called on ×, Escape, the overlay and the browser's Back. May ask first
   * (`useGuardedClose`) and resolve once answered.
   */
  onClose: () => unknown
  title: string
  children: ReactNode
  /** An edit form's unsaved state: adds undo / redo of it. */
  draft?: DraftControls
}

/**
 * A side drawer (wide screens) / full sheet (phones) with a title, a body and
 * a footer of actions. Closes on Escape, on the overlay and on Back.
 */
export const Drawer = ({
  isOpen,
  onClose,
  title,
  eyebrow,
  children,
  footer,
  wide = false,
  side = 'right',
  draft,
}: DialogProps & {
  eyebrow?: string
  footer?: ReactNode
  wide?: boolean
  /** The edge it slides from on wide screens; phones always get the full sheet. */
  side?: 'left' | 'right'
}) => {
  const { isTop } = useBackToClose(isOpen, onClose)

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      isDismissable
      className={`fixed inset-0 z-60 flex justify-end bg-kr-ink/30 ${side === 'left' ? 'md:justify-start' : ''}`}
    >
      <Modal
        className={`flex size-full flex-col bg-kr-card shadow-kr outline-none ${wide ? 'max-w-[760px]' : 'max-w-[560px]'}`}
      >
        <Dialog className="flex h-full min-h-0 flex-col outline-none">
          <div className="flex items-center gap-3 border-b border-kr-line px-5 py-4">
            <div className="min-w-0">
              {eyebrow ? <p className="text-xs text-kr-muted">{eyebrow}</p> : null}
              <Heading
                slot="title"
                className="truncate font-serif text-[22px] font-semibold text-kr-ink"
              >
                {title}
              </Heading>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {draft ? <DraftButtons draft={draft} isTop={isTop} /> : null}
              <IconBtn
                icon="x"
                label="Zavrieť"
                onClick={() => {
                  onClose()
                }}
                className="rounded-full"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center gap-2.5 border-t border-kr-line bg-kr-paper px-5 py-4 max-md:pb-[max(16px,var(--phone-bottom))]">
              {footer}
            </div>
          ) : null}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

/**
 * Centered dialog for short confirmations, pickers and small forms; on phones
 * a sheet from the bottom, within thumb reach. Closes on Back too.
 */
export const CenterDialog = ({
  isOpen,
  onClose,
  title,
  children,
  draft,
  atTop = false,
}: DialogProps & {
  /** Phones: hang from the top instead (search - the keyboard covers the bottom). */
  atTop?: boolean
}) => {
  const { isTop } = useBackToClose(isOpen, onClose)

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
      isDismissable
      className={`fixed inset-0 z-60 flex justify-center bg-kr-ink/30 md:items-start md:overflow-y-auto md:p-4 md:pt-[10vh] ${
        atTop ? 'items-start' : 'items-end'
      }`}
    >
      <Modal
        className={`flex max-h-[88dvh] w-full max-w-[560px] flex-col border-kr-line bg-kr-card shadow-kr outline-none md:max-h-none md:rounded-[20px] md:border ${
          atTop ? 'rounded-b-[20px] border-b' : 'rounded-t-[20px] border-t'
        }`}
      >
        <Dialog className="flex min-h-0 flex-col outline-none">
          {atTop ? null : (
            <span
              aria-hidden="true"
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-kr-line md:hidden"
            />
          )}
          <div className="flex shrink-0 items-center gap-3 border-b border-kr-line px-5 py-3 md:py-3.5">
            <Heading slot="title" className="font-serif text-xl font-semibold text-kr-ink">
              {title}
            </Heading>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {draft ? <DraftButtons draft={draft} isTop={isTop} /> : null}
              <IconBtn
                icon="x"
                label="Zavrieť"
                onClick={() => {
                  onClose()
                }}
                className="rounded-full"
              />
            </div>
          </div>
          <div className="min-h-0 overflow-y-auto p-5 max-md:pb-[max(20px,var(--phone-bottom))] md:overflow-visible">
            {children}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

export const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-[10px] bg-kr-clay-tint px-3 py-2.5 text-sm text-kr-clay-ink">
    {children}
  </p>
)
