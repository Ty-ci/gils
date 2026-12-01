'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { type ReactNode, useEffect, useMemo, useState } from 'react'

import PasswordForm from '@/app/_components/PasswordForm'
import { PersonAvatar, personHref } from '@/app/rodina/_components/people'
import { Btn, CenterDialog, Icon, type IconKey, inputClass } from '@/app/rodina/_components/ui'
import { useFamilyContext } from '@/app/rodina/_lib/FamilyContext'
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
            router.push(personHref(first.id))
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

export const RodinaHeader = () => {
  const pathname = usePathname()
  const { family, editing, setEditing, demo } = useFamilyContext()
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
          </div>
        </div>
      </div>
      {editing ? (
        <div className="border-b border-[#e3cfa3] bg-kr-ochre-tint">
          <div className="mx-auto flex max-w-[1376px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-sm text-kr-ochre-ink sm:px-8">
            <Icon name="unlock" className="size-4" />
            <span>
              <strong className="font-semibold">Režim úprav.</strong> Pri osobách a udalostiach sa
              objavia tlačidlá na úpravu a „+“ na pridanie príbuzných. Zmeny sa zapisujú do tabuľky.
            </span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="ml-auto cursor-pointer font-semibold underline underline-offset-2"
            >
              Ukončiť úpravy
            </button>
          </div>
        </div>
      ) : null}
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
