'use client'

import Link from 'next/link'

import { useFamily } from '@/app/rodina/_lib/FamilyContext'

/**
 * Phones only: the tab bar's „Rozhovory“ holds both interviews and the open
 * questions (who to ask what), switched here at the top of either page.
 */
export const TalkTabs = ({ current }: { current: 'rozhovory' | 'otazky' }) => {
  const family = useFamily()
  const open = family.questions.filter((question) => question.open).length
  const items = [
    { key: 'rozhovory', href: '/rodina/rozhovory', label: 'Rozhovory', count: family.interviews.length },
    { key: 'otazky', href: '/rodina/otazky', label: 'Otázky', count: open },
  ] as const

  return (
    <nav
      aria-label="Rozhovory a otázky"
      className="grid grid-cols-2 gap-1 rounded-full border border-kr-line bg-kr-card p-1 md:hidden"
    >
      {items.map((item) => {
        const active = item.key === current

        return (
          <Link
            key={item.key}
            href={item.href}
            replace
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold ${
              active ? 'bg-kr-ink text-kr-card' : 'text-kr-body'
            }`}
          >
            {item.label}
            {item.count ? (
              <span
                className={`rounded-full px-1.5 text-[11px]/[18px] ${
                  active
                    ? 'bg-kr-card/20'
                    : item.key === 'otazky'
                      ? 'bg-kr-clay-tint text-kr-clay-ink'
                      : 'bg-kr-paper text-kr-muted'
                }`}
              >
                {item.count}
              </span>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}
