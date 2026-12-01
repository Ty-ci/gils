'use client'

import { usePathname } from 'next/navigation'

import Container from '@/app/_components/Container'
import { hasOwnChrome } from '@/app/_components/SiteHeader'
import { site } from '@/lib/site'

// One quiet line - the pages say what they need themselves.
const SiteFooter = () => {
  const pathname = usePathname()
  if (hasOwnChrome(pathname)) {
    return null
  }

  return (
    <footer className="py-6 text-xs text-muted">
      <Container>{site.name}</Container>
    </footer>
  )
}

export default SiteFooter
