'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type ReactNode, useState } from 'react'

import PasswordForm from '@/app/_components/PasswordForm'
import { Icon, type IconName, Sheet } from '@/app/jednotka/alumni/_components/ui'
import { ROUTE, type SaveState, useAlumniContext } from '@/app/jednotka/alumni/_lib/AlumniContext'
import { signOut } from '@/lib/access/client'

const sections: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: ROUTE, label: 'Adresár', short: 'Adresár', icon: 'book' },
  { href: `${ROUTE}/linia`, label: 'Kto bol kto', short: 'Kto bol kto', icon: 'lineage' },
  { href: `${ROUTE}/kruhy`, label: 'Kruhy a spojky', short: 'Kruhy', icon: 'circles' },
  { href: `${ROUTE}/oslovenia`, label: 'Oslovenia', short: 'Oslovenia', icon: 'signal' },
]

const isActive = (pathname: string, href: string) =>
  href === ROUTE
    ? pathname === ROUTE || pathname.startsWith(`${ROUTE}/osoba`)
    : pathname === href || pathname.startsWith(`${href}/`)

const SAVE_LABELS: Record<SaveState, string> = {
  idle: 'Údaje z tabuľky',
  saving: 'Ukladám…',
  saved: 'Uložené v tabuľke',
  error: 'Posledná zmena sa neuložila',
}

const EditToggle = () => {
  const { editing, canEdit, setEditing, unlockEdit } = useAlumniContext()
  const [asking, setAsking] = useState(false)

  return (
    <>
      <button
        type="button"
        aria-pressed={editing}
        onClick={() => {
          if (editing) {
            setEditing(false)
          } else if (canEdit === 'open') {
            setEditing(true)
          } else {
            setAsking(true)
          }
        }}
        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-[1.5px] px-3.5 text-sm font-medium ${
          editing
            ? 'border-(--al-nav-accent) bg-(--al-nav-accent) text-(--al-ink)'
            : 'border-[#8fa898] bg-transparent text-(--al-paper)'
        } al-display`}
      >
        <Icon name={editing ? 'unlock' : 'lock'} className="size-4" />
        <span className="max-sm:sr-only">{editing ? 'Úpravy zapnuté' : 'Upravovať'}</span>
      </button>
      <Sheet isOpen={asking} onClose={() => setAsking(false)} title="Heslo na úpravy">
        <p className="m-0 text-sm text-(--al-body)">
          Prezerať môže každý s heslom k alumni. Zapisovať ľudí, kontakty, kruhy a oslovenia môže
          len ten, kto pozná heslo na úpravy.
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
      </Sheet>
    </>
  )
}

const EditBar = () => {
  const { setEditing, saveState, sheetUrl, reload, isReloading } = useAlumniContext()

  return (
    <div className="border-b-[1.5px] border-(--al-ink) bg-(--al-orange-tint)">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm text-(--al-orange-deep) md:px-6">
        <Icon name="unlock" className="size-4" />
        <span className="min-w-0 flex-[1_1_280px]">
          <strong>Režim úprav.</strong> Pri ľuďoch, kruhoch a osloveniach sa objavia tlačidlá na
          úpravy. Zmeny idú hneď do tabuľky.
        </span>
        <span className="ml-auto flex items-center gap-2">
          <span role="status" className={saveState === 'error' ? 'font-semibold' : ''}>
            {SAVE_LABELS[saveState]}
          </span>
          {sheetUrl ? (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Otvoriť tabuľku"
              title="Otvoriť tabuľku"
              className="flex size-10 items-center justify-center rounded-full border border-(--al-orange) text-(--al-orange-deep)"
            >
              <Icon name="sheet" className="size-4" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={reload}
            disabled={isReloading}
            aria-label="Načítať znova z tabuľky"
            title="Načítať znova z tabuľky"
            className="flex size-10 cursor-pointer items-center justify-center rounded-full border border-(--al-orange) bg-transparent text-(--al-orange-deep)"
          >
            <Icon name="refresh" className={`size-4 ${isReloading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="min-h-10 cursor-pointer bg-transparent px-1 font-semibold text-(--al-orange-deep) underline underline-offset-2"
          >
            Ukončiť úpravy
          </button>
        </span>
      </div>
    </div>
  )
}

export const AlumniHeader = () => {
  const pathname = usePathname()
  const { editing, demo } = useAlumniContext()

  return (
    <>
      <header className="bg-(--al-green) text-(--al-paper)">
        <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-1 px-4 md:gap-x-7 md:px-6">
          <Link href={ROUTE} className="flex items-center gap-2.5 py-2 text-(--al-paper) no-underline">
            <Icon name="compass" className="size-7" />
            <span className="flex flex-col leading-[1.1]">
              <span className="al-display text-lg font-bold tracking-[0.02em]">Jednotka · Alumni</span>
              <span className="al-mono text-[11px] opacity-85 max-sm:hidden">1. zbor Baden-Powella · od 1999</span>
            </span>
          </Link>
          <nav aria-label="Alumni sekcie" className="flex flex-1 gap-1 max-md:hidden">
            {sections.map((section) => {
              const active = isActive(pathname, section.href)

              return (
                <Link
                  key={section.href}
                  href={section.href}
                  aria-current={active ? 'page' : undefined}
                  className={`al-display border-b-[3px] px-3 pt-5 pb-[17px] text-sm tracking-[0.08em] uppercase no-underline ${
                    active
                      ? 'border-(--al-nav-accent) font-semibold text-(--al-paper)'
                      : 'border-transparent font-medium text-(--al-nav-ink) hover:text-(--al-paper)'
                  }`}
                >
                  {section.label}
                </Link>
              )
            })}
          </nav>
          <div className="ml-auto flex items-center gap-3 py-2">
            <EditToggle />
            <button
              type="button"
              onClick={() => signOut()}
              title="Zabudnúť heslá v tomto prehliadači"
              className="min-h-11 cursor-pointer bg-transparent text-sm text-(--al-nav-ink) underline-offset-2 hover:underline"
            >
              Odhlásiť
            </button>
          </div>
        </div>
      </header>
      {editing ? <EditBar /> : null}
      {demo ? (
        <p className="m-0 bg-(--al-green-tint) px-4 py-2 text-center text-[13px] text-(--al-green-700)">
          Ukážkový režim (ALUMNI_DEMO=1): vymyslení ľudia zo <code>seed.json</code>, zmeny vydržia do
          reštartu servera. Heslá: <code>demo</code>.
        </p>
      ) : null}
    </>
  )
}

/** The phone's tab bar, fixed to the bottom of the screen. */
export const AlumniTabBar = () => {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Alumni sekcie"
      className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 bg-(--al-ink) pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {sections.map((section) => {
        const active = isActive(pathname, section.href)

        return (
          <Link
            key={section.href}
            href={section.href}
            aria-current={active ? 'page' : undefined}
            className={`al-display flex min-h-16 flex-col items-center justify-center gap-1 border-t-[3px] text-xs no-underline ${
              active
                ? 'border-(--al-nav-accent) font-semibold text-[#f3c9a6]'
                : 'border-transparent font-medium text-[#d6d0c0]'
            }`}
          >
            <Icon name={section.icon} className="size-[22px]" />
            {section.short}
          </Link>
        )
      })}
    </nav>
  )
}

/** Loading / error states in place of a page until the data is here. */
export const AlumniGate = ({ children }: { children: ReactNode }) => {
  const { status, reload } = useAlumniContext()

  if (status.state === 'loading') {
    return (
      <p role="status" className="py-24 text-center text-sm text-(--al-muted)">
        Listujem v zápisníku…
      </p>
    )
  }
  if (status.state === 'error') {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
        <p className="m-0">{status.message}</p>
        <button type="button" className="al-btn al-btn-green" onClick={reload}>
          Skúsiť znova
        </button>
      </div>
    )
  }

  return <>{children}</>
}
