'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'

import PasswordForm from '@/app/_components/PasswordForm'
import { PersonAvatar, personHref } from '@/app/rodina/_components/people'
import {
  Btn,
  CenterDialog,
  Icon,
  type IconKey,
  inputClass,
  isTyping,
} from '@/app/rodina/_components/ui'
import { isDialogOpen, navigatingAway } from '@/app/rodina/_lib/backToClose'
import {
  type HistoryControls,
  type SaveState,
  useFamilyContext,
} from '@/app/rodina/_lib/FamilyContext'
import { signOut } from '@/lib/access/client'
import { searchFamily } from '@/lib/rodina/graph'

const tabs: { href: string; label: string; icon: IconKey }[] = [
  { href: '/rodina', label: 'Strom', icon: 'tree' },
  { href: '/rodina/ludia', label: 'Ľudia', icon: 'users' },
  { href: '/rodina/os', label: 'Časová os', icon: 'clock' },
  { href: '/rodina/mapa', label: 'Mapa', icon: 'map' },
  { href: '/rodina/rozhovory', label: 'Rozhovory', icon: 'mic' },
  { href: '/rodina/otazky', label: 'Otázky', icon: 'help' },
]

/** The phone's tab bar has room for five: Otázky lives under Rozhovory there. */
const phoneTabs = tabs.filter((tab) => tab.href !== '/rodina/otazky')

const isActive = (pathname: string, href: string) =>
  href === '/rodina'
    ? pathname === '/rodina'
    : pathname === href ||
      pathname.startsWith(`${href}/`) ||
      (href === '/rodina/ludia' && pathname.startsWith('/rodina/osoba'))

const isPhoneActive = (pathname: string, href: string) =>
  isActive(pathname, href) ||
  (href === '/rodina/rozhovory' && isActive(pathname, '/rodina/otazky'))

const SearchDialog = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { family } = useFamilyContext()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const results = useMemo(
    () => (family ? searchFamily(family, query) : { people: [], places: [] }),
    [family, query],
  )

  return (
    <CenterDialog isOpen={isOpen} onClose={onClose} title="Hľadať v kronike" atTop>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const first = results.people[0]
          if (first) {
            // In place of the dialog's history entry: Back then returns to where the search began.
            navigatingAway()
            router.replace(personHref(first.id))
            onClose()
          }
        }}
      >
        <input
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          aria-label="Meno, priezvisko, rok alebo miesto"
          placeholder="Meno, priezvisko, rok alebo miesto…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={inputClass}
        />
      </form>
      <ul className="mt-3 flex flex-col">
        {results.people.map((person) => (
          <li key={person.id}>
            <Link
              href={personHref(person.id)}
              replace
              onClick={onClose}
              className="flex min-h-11 items-center gap-3 rounded-xl p-2 hover:bg-kr-paper focus-visible:outline-2 focus-visible:outline-kr-accent"
            >
              <PersonAvatar person={person} size={36} />
              <span className="flex flex-col">
                <span className="font-serif font-semibold text-kr-ink">{person.name}</span>
                <span className="text-xs text-kr-muted">
                  {[person.row.birthSurname && `rod. ${person.row.birthSurname}`, person.lifespan]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {results.places.map((place) => (
          <li key={place.id}>
            <Link
              href={`/rodina/mapa?miesto=${encodeURIComponent(place.id)}`}
              replace
              onClick={onClose}
              className="flex min-h-11 items-center gap-3 rounded-xl p-2 text-kr-body hover:bg-kr-paper"
            >
              <Icon name="pin" className="size-5 text-kr-muted" />
              {place.name}
            </Link>
          </li>
        ))}
        {query && results.people.length === 0 && results.places.length === 0 ? (
          <li className="p-2 text-sm text-kr-muted">Nič sa nenašlo.</li>
        ) : null}
      </ul>
    </CenterDialog>
  )
}

const EditToggle = () => {
  const { editing, canEdit, setEditing, unlockEdit } = useFamilyContext()
  const [asking, setAsking] = useState(false)

  return (
    <>
      <Btn
        icon={editing ? 'unlock' : 'lock'}
        aria-pressed={editing}
        aria-label={editing ? 'Režim úprav zapnutý' : 'Upravovať'}
        className={`max-md:size-11 max-md:px-0 ${editing ? 'border-kr-ochre! bg-kr-ochre-tint!' : ''}`}
        onClick={() => {
          if (editing) {
            setEditing(false)
          } else if (canEdit === 'open') {
            setEditing(true)
          } else {
            setAsking(true)
          }
        }}
      >
        <span className="max-md:hidden">
          {editing ? 'Režim úprav zapnutý' : 'Upravovať'}
        </span>
      </Btn>
      <CenterDialog isOpen={asking} onClose={() => setAsking(false)} title="Heslo na úpravy">
        <p className="text-sm text-kr-body">
          Prezerať môže každý s heslom ku kronike. Zapisovať a meniť údaje môže len ten, kto pozná
          heslo na úpravy.
        </p>
        <PasswordForm
          className="mt-4"
          submitLabel="Povoliť úpravy"
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onUnlock={async (password) => {
            const ok = await unlockEdit(password)
            if (ok) {
              setAsking(false)
            }

            return ok
          }}
        />
      </CenterDialog>
    </>
  )
}

const SAVE_LABELS: Record<SaveState, string> = {
  idle: 'Údaje z tabuľky',
  saving: 'Ukladám…',
  saved: 'Uložené v tabuľke',
  error: 'Posledná zmena sa neuložila',
}

const BAR_BUTTON =
  'inline-flex size-10 shrink-0 md:size-9 cursor-pointer items-center justify-center rounded-full border border-[#e3cfa3] bg-kr-card text-kr-ochre-ink hover:border-kr-ochre focus-visible:outline-2 focus-visible:outline-kr-accent disabled:cursor-not-allowed disabled:opacity-40'

/**
 * Undo / redo of saved changes; also Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y outside
 * text fields while no dialog is open (an open editor undoes its own form).
 */
const UndoRedo = ({ history }: { history: HistoryControls }) => {
  const latest = useRef(history)
  useEffect(() => {
    latest.current = history
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        (key !== 'z' && key !== 'y') ||
        isTyping(event.target) ||
        isDialogOpen()
      ) {
        return
      }
      event.preventDefault()
      if (latest.current.isBusy) {
        return
      }
      if (key === 'y' || event.shiftKey) {
        latest.current.redo()
      } else {
        latest.current.undo()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const { undoLabel, redoLabel, isBusy, undo, redo } = history
  const undoTitle = undoLabel ? `Späť: ${undoLabel} (Ctrl+Z)` : 'Nie je čo vrátiť'
  const redoTitle = redoLabel ? `Znova: ${redoLabel} (Ctrl+Shift+Z)` : 'Nie je čo zopakovať'

  return (
    <span className="flex shrink-0 gap-1">
      <button
        type="button"
        onClick={undo}
        disabled={!undoLabel || isBusy}
        aria-label={undoTitle}
        title={undoTitle}
        className={BAR_BUTTON}
      >
        <Icon name="undo" className="size-4" />
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={!redoLabel || isBusy}
        aria-label={redoTitle}
        title={redoTitle}
        className={BAR_BUTTON}
      >
        <Icon name="redo" className="size-4" />
      </button>
    </span>
  )
}

/**
 * The edit mode's strip: what it does, undo / redo, whether changes are
 * saved, reload, done. On phones a pill floating above the tab bar, without
 * the explanation, so the page keeps its room.
 */
const EditBar = () => {
  const { setEditing, history, saveState, sheetUrl, reload, isReloading } = useFamilyContext()
  const reloadLabel = isReloading ? 'Načítavam…' : 'Načítať znova z tabuľky'

  return (
    <div className="fixed inset-x-2 bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 rounded-full border border-[#e3cfa3] bg-kr-ochre-tint shadow-kr md:static md:rounded-none md:border-x-0 md:border-t-0 md:shadow-none">
      <div className="mx-auto flex max-w-[1376px] items-center gap-1.5 px-2 py-1.5 text-sm text-kr-ochre-ink md:flex-wrap md:gap-x-4 md:gap-y-2 md:px-8 md:py-2">
        <Icon name="unlock" className="size-4 max-md:hidden" />
        <span className="min-w-0 flex-[1_1_320px] max-md:hidden">
          <strong className="font-semibold">Režim úprav.</strong> Pri osobách a udalostiach sa
          objavia tlačidlá na úpravu a „+“ na pridanie príbuzných. Zmeny sa zapisujú do tabuľky
          hneď.
        </span>
        <span className="flex w-full min-w-0 items-center gap-1.5 md:ml-auto md:w-auto md:gap-2">
          <UndoRedo history={history} />
          <span
            role="status"
            className={`min-w-0 flex-1 truncate px-1 text-center text-xs md:flex-none ${saveState === 'error' ? 'font-semibold text-kr-clay-ink' : ''}`}
          >
            {SAVE_LABELS[saveState]}
          </span>
          {sheetUrl ? (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Otvoriť tabuľku"
              title="Otvoriť tabuľku"
              className={BAR_BUTTON}
            >
              <Icon name="sheet" className="size-4" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={reload}
            disabled={isReloading}
            aria-label={reloadLabel}
            title={reloadLabel}
            className={BAR_BUTTON}
          >
            <Icon name="refresh" className={`size-4 ${isReloading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="ml-1 min-h-10 shrink-0 cursor-pointer rounded-full font-semibold underline underline-offset-2 max-md:bg-kr-card max-md:px-3.5 max-md:no-underline"
          >
            <span className="max-md:hidden">Ukončiť úpravy</span>
            <span className="md:hidden">Hotovo</span>
          </button>
        </span>
      </div>
    </div>
  )
}

export const RodinaHeader = () => {
  const pathname = usePathname()
  const { family, editing, demo } = useFamilyContext()
  const [searching, setSearching] = useState(false)
  const openQuestions = family?.questions.filter((question) => question.open).length ?? 0

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener('keydown', onKey)

    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      {/* On phones a slim bar that stays on top; the sections are in the tab bar below. */}
      <div className="sticky top-0 z-40 border-b border-kr-line bg-kr-card md:static">
        <div className="mx-auto flex min-h-14 max-w-[1376px] items-center gap-x-2 px-4 md:flex-wrap md:gap-x-8 md:gap-y-2 md:px-8">
          <Link href="/rodina" className="flex min-w-0 items-baseline gap-2.5 py-2 md:py-3">
            <span className="truncate font-serif text-[21px]/none font-semibold tracking-[-0.01em] text-kr-ink md:text-[26px]/none">
              Rodinná kronika
            </span>
            {family && family.branches.length > 0 ? (
              <span className="text-[13px] text-kr-muted max-lg:hidden">
                {family.branches.join(' a ')}
              </span>
            ) : null}
          </Link>
          <nav aria-label="Sekcie kroniky" className="-mb-px flex flex-wrap gap-x-6 gap-y-1 max-md:hidden">
            {tabs.map((tab) => {
              const active = isActive(pathname, tab.href)

              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-2 border-b-2 py-3.5 text-[15px] ${
                    active
                      ? 'border-kr-ochre font-semibold text-kr-ink'
                      : 'border-transparent font-medium text-kr-muted hover:text-kr-ink'
                  }`}
                >
                  <Icon name={tab.icon} className="size-[17px]" />
                  {tab.label}
                  {tab.href === '/rodina/otazky' && openQuestions > 0 ? (
                    <span className="rounded-full bg-kr-clay-tint px-1.5 text-[11px] font-semibold text-kr-clay-ink">
                      {openQuestions}
                    </span>
                  ) : null}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 py-1.5 md:gap-2.5 md:py-2.5">
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="inline-flex size-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-kr-line bg-kr-paper text-sm text-kr-muted md:size-auto md:min-h-10 md:min-w-[200px] md:justify-start md:px-3"
            >
              <Icon name="search" className="size-[18px] md:size-4" />
              <span className="max-md:sr-only">Hľadať osobu, miesto…</span>
              <span className="ml-auto rounded-md border border-kr-line px-1.5 text-xs max-md:hidden">
                Ctrl K
              </span>
            </button>
            <EditToggle />
            {/* The site's header (and its access menu) stays off these pages. */}
            <button
              type="button"
              onClick={() => signOut()}
              title="Zabudnúť heslá v tomto prehliadači"
              className="min-h-11 cursor-pointer pl-1 text-[13px] font-medium text-kr-muted underline-offset-2 hover:text-kr-ink hover:underline md:min-h-0 md:pl-0 md:text-sm"
            >
              Odhlásiť
            </button>
          </div>
        </div>
      </div>
      {editing ? <EditBar /> : null}
      {demo ? (
        <div className="bg-kr-accent-tint">
          <p className="mx-auto max-w-[1376px] px-4 py-2 text-[13px] text-kr-accent max-md:truncate max-md:py-1.5 max-md:text-xs md:px-8">
            <span className="max-md:hidden">
              Ukážkový režim (RODINA_DEMO=1): vymyslená rodina z <code>seed.json</code>, zmeny
              vydržia len do reštartu servera. Heslá: <code>demo</code>.
            </span>
            <span className="md:hidden">
              Ukážka: zmeny vydržia do reštartu servera · heslo <code>demo</code>
            </span>
          </p>
        </div>
      ) : null}
      <RodinaTabBar openQuestions={openQuestions} />
      <SearchDialog isOpen={searching} onClose={() => setSearching(false)} />
    </>
  )
}

/** The phone's sections, fixed to the bottom of the screen. */
const RodinaTabBar = ({ openQuestions }: { openQuestions: number }) => {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Sekcie kroniky"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-kr-line bg-kr-card pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(42_36_32/0.06)] md:hidden"
    >
      {phoneTabs.map((tab) => {
        const active = isPhoneActive(pathname, tab.href)

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px]/none ${
              active ? 'font-semibold text-kr-ink' : 'font-medium text-kr-muted'
            }`}
          >
            <span
              className={`relative flex h-8 w-14 items-center justify-center rounded-full ${active ? 'bg-kr-ochre-tint' : ''}`}
            >
              <Icon name={tab.icon} className="size-5" />
              {tab.href === '/rodina/rozhovory' && openQuestions > 0 ? (
                <span className="absolute -top-0.5 right-1 min-w-[18px] rounded-full bg-kr-clay px-1 text-center text-[10px]/[18px] font-semibold text-white">
                  {openQuestions}
                  <span className="sr-only"> otvorených otázok</span>
                </span>
              ) : null}
            </span>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}

/**
 * Room at the end of every page for what floats at the bottom of a phone:
 * the tab bar and, in edit mode, the edit strip above it.
 */
export const PhoneBottomSpace = () => {
  const { editing } = useFamilyContext()

  return (
    <div
      aria-hidden="true"
      className={`md:hidden ${
        editing
          ? 'h-[calc(136px+env(safe-area-inset-bottom))]'
          : 'h-[calc(72px+env(safe-area-inset-bottom))]'
      }`}
    />
  )
}

/** Loading / error states in place of a page until the family is here. */
export const FamilyGate = ({ children }: { children: ReactNode }) => {
  const { status, reload } = useFamilyContext()

  if (status.state === 'loading') {
    return (
      <p role="status" className="py-24 text-center text-sm text-kr-muted">
        Načítavam kroniku…
      </p>
    )
  }
  if (status.state === 'error') {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
        <p className="text-kr-body">{status.message}</p>
        <Btn variant="primary" onClick={reload}>
          Skúsiť znova
        </Btn>
      </div>
    )
  }

  return <>{children}</>
}
