import '@/app/badge-lane.css'

import type { Metadata } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'

import { FamilyGate, PhoneBottomSpace, RodinaHeader } from '@/app/rodina/_components/RodinaHeader'
import { FamilyProvider } from '@/app/rodina/_lib/FamilyContext'
import { FeedbackProvider } from '@/app/rodina/_lib/feedback'

// The chronicle's display face; body text stays the site's sans.
// Self-hosted rather than `next/font/google`: Google sometimes serves Fraunces
// files with extension-less URLs, which crashes the next/font build loader.
// Built from google/fonts' variable Fraunces (OFL): wght 400–600 kept, opsz/
// SOFT/WONK pinned to defaults like Google does, subset to latin + latin-ext.
const fraunces = localFont({
  src: [
    { path: './_fonts/Fraunces-Roman.woff2', weight: '400 600', style: 'normal' },
    { path: './_fonts/Fraunces-Italic.woff2', weight: '400 600', style: 'italic' },
  ],
  display: 'swap',
  variable: '--font-fraunces',
  fallback: ['Georgia', 'serif'],
})

export const metadata: Metadata = {
  title: { default: 'Rodinná kronika', template: '%s · Rodinná kronika' },
}

// Rendered inside the root layout's AccessGate, so only for browsers holding
// the `rodina-view` password; the data itself is checked again on the server.
const RodinaLayout = ({ children }: { children: ReactNode }) => (
  <div className={`${fraunces.variable} min-h-full bg-kr-paper text-[15px]/[1.55] text-kr-body`}>
    <FeedbackProvider>
      <FamilyProvider>
        <RodinaHeader />
        <FamilyGate>{children}</FamilyGate>
        <PhoneBottomSpace />
      </FamilyProvider>
    </FeedbackProvider>
  </div>
)

export default RodinaLayout
