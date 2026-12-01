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

const isActive = (pathname: string, href: string) =>
  href === '/rodina'
    ? pathname === '/rodina'
    : pathname === href ||
      pathname.startsWith(`${href}/`) ||
      (href === '/rodina/ludia' && pathname.startsWith('/rodina/osoba'))

const SearchDialog = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { family } = useFamilyContext()
  const router = useRouter()
  const [query, setQuery] = useState('')
  const results = useMemo(
    () => (family ? searchFamily(family, query) : { people: [], places: [] }),
    [family, query],
  )

  return (
    <CenterDialog isOpen={isOpen} onClose={onClose} title="Hľadať v kronike">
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
        className={editing ? 'border-kr-ochre! bg-kr-ochre-tint!' : ''}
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
        <span className={editing ? 'max-sm:sr-only' : ''}>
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
  'inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-[#e3cfa3] bg-kr-card text-kr-ochre-ink hover:border-kr-ochre focus-visible:outline-2 focus-visible:outline-kr-accent disabled:cursor-not-allowed disabled:opacity-40'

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
    <span className="flex gap-1">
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

/** The edit mode's strip: what it does, undo / redo, whether changes are saved, reload, done. */
const EditBar = () => {
  const { setEditing, history, saveState, sheetUrl, reload, isReloading } = useFamilyContext()
  const reloadLabel = isReloading ? 'Načítavam…' : 'Načítať znova z tabuľky'

  return (
    <div className="border-b border-[#e3cfa3] bg-kr-ochre-tint">
      <div className="mx-auto flex max-w-[1376px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm text-kr-ochre-ink sm:px-8">
        <Icon name="unlock" className="size-4" />
        <span className="min-w-0 flex-[1_1_320px]">
          <strong className="font-semibold">Režim úprav.</strong> Pri osobách a udalostiach sa
          objavia tlačidlá na úpravu a „+“ na pridanie príbuzných. Zmeny sa zapisujú do tabuľky
          hneď.
        </span>
        <span className="ml-auto flex items-center gap-2">
          <UndoRedo history={history} />
          <span
            role="status"
            className={`px-1 text-xs ${saveState === 'error' ? 'font-semibold text-kr-clay-ink' : ''}`}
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
            className="ml-1 cursor-pointer font-semibold underline underline-offset-2"
          >
            Ukončiť úpravy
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
      <div className="border-b border-kr-line bg-kr-card">
        <div className="mx-auto flex max-w-[1376px] flex-wrap items-center gap-x-8 gap-y-2 px-4 sm:px-8">
          <Link href="/rodina" className="flex items-baseline gap-2.5 py-3">
            <span className="font-serif text-[26px]/none font-semibold tracking-[-0.01em] text-kr-ink">
              Rodinná kronika
            </span>
            {family && family.branches.length > 0 ? (
              <span className="text-[13px] text-kr-muted max-sm:hidden">
                {family.branches.join(' a ')}
              </span>
            ) : null}
          </Link>
          <nav
            aria-label="Sekcie kroniky"
            className="-mb-px flex gap-x-6 gap-y-1 max-md:-mx-4 max-md:w-[calc(100%+2rem)] max-md:overflow-x-auto max-md:px-4 md:flex-wrap"
          >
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
          <div className="ml-auto flex items-center gap-2.5 py-2.5">
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="inline-flex min-h-10 min-w-[200px] cursor-pointer items-center gap-2 rounded-full border border-kr-line bg-kr-paper px-3 text-sm text-kr-muted max-sm:min-w-0"
            >
              <Icon name="search" className="size-4" />
              <span className="max-sm:sr-only">Hľadať osobu, miesto…</span>
              <span className="ml-auto rounded-md border border-kr-line px-1.5 text-xs max-sm:hidden">
                Ctrl K
              </span>
            </button>
            <EditToggle />
            {/* The site's header (and its access menu) stays off these pages. */}
            <button
              type="button"
              onClick={() => signOut()}
              title="Zabudnúť heslá v tomto prehliadači"
              className="cursor-pointer text-sm font-medium text-kr-muted underline-offset-2 hover:text-kr-ink hover:underline"
            >
              Odhlásiť
            </button>
          </div>
        </div>
      </div>
      {editing ? <EditBar /> : null}
      {demo ? (
        <div className="bg-kr-accent-tint">
          <p className="mx-auto max-w-[1376px] px-4 py-2 text-[13px] text-kr-accent sm:px-8">
            Ukážkový režim (RODINA_DEMO=1): vymyslená rodina z <code>seed.json</code>, zmeny vydržia
            len do reštartu servera. Heslá: <code>demo</code>.
          </p>
        </div>
      ) : null}
      <SearchDialog isOpen={searching} onClose={() => setSearching(false)} />
    </>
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
