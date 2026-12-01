import type { Metadata } from 'next'
import { Fraunces } from 'next/font/google'
import type { ReactNode } from 'react'

import { FamilyGate, RodinaHeader } from '@/app/rodina/_components/RodinaHeader'
import { FamilyProvider } from '@/app/rodina/_lib/FamilyContext'

// The chronicle's display face; body text stays the site's sans.
const fraunces = Fraunces({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-fraunces',
  weight: ['400', '600'],
  style: ['normal', 'italic'],
})

export const metadata: Metadata = {
  title: { default: 'Rodinná kronika', template: '%s · Rodinná kronika' },
}

// Rendered inside the root layout's AccessGate, so only for browsers holding
// the `rodina-view` password; the data itself is checked again on the server.
const RodinaLayout = ({ children }: { children: ReactNode }) => (
  <div className={`${fraunces.variable} min-h-full bg-kr-paper text-[15px]/[1.55] text-kr-body`}>
    <FamilyProvider>
      <RodinaHeader />
      <FamilyGate>{children}</FamilyGate>
    </FamilyProvider>
  </div>
)

export default RodinaLayout
