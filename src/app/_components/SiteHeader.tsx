'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import AccessMenu from '@/app/_components/AccessMenu'
import Container from '@/app/_components/Container'
import { navRoutes } from '@/lib/navigation'
import { site } from '@/lib/site'

/** Sections with a header of their own: the site's header stays out of their way. */
export const hasOwnChrome = (pathname: string) =>
  ['/rodina', '/jednotka/alumni'].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )

// A deliberately plain bar: the site's name, its pages and who's signed in.
// The active page is the one in bold.
const SiteHeader = () => {
  const pathname = usePathname()
  if (hasOwnChrome(pathname)) {
    return null
  }
  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <header className="border-b border-line bg-white">
      <Container className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 py-2">
        <Link href="/" className="font-semibold text-navy focus-ring">
          {site.name}
        </Link>
        <nav aria-label="Hlavná navigácia" className="ml-auto">
          <ul className="flex flex-wrap items-center gap-x-4">
            {navRoutes
              .filter(({ path }) => path !== '/')
              .map(({ path, label }) => (
                <li key={path}>
                  <Link
                    href={path}
                    aria-current={isActive(path) ? 'page' : undefined}
                    className="text-sm text-navy hover:underline focus-ring aria-[current=page]:font-semibold"
                  >
                    {label}
                  </Link>
                </li>
              ))}
          </ul>
        </nav>
        <AccessMenu />
      </Container>
    </header>
  )
}

export default SiteHeader
