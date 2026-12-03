import '@/app/badge-lane.css'
import './alumni.css'

import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { AlumniGate, AlumniHeader, AlumniTabBar } from '@/app/jednotka/alumni/_components/AlumniHeader'
import { AlumniProvider } from '@/app/jednotka/alumni/_lib/AlumniContext'
import { fontVariables } from '@/app/jednotka/alumni/_lib/fonts'

export const metadata: Metadata = {
  title: { default: 'Alumni Jednotky', template: '%s · Alumni Jednotky' },
}

// Rendered inside the root layout's AccessGate, so only for browsers holding
// the `alumni-view` password; the data itself is checked again on the server.
const AlumniLayout = ({ children }: { children: ReactNode }) => (
  <div className={`al-root ${fontVariables} pb-[calc(5rem+var(--phone-bottom))] md:pb-0`}>
    <AlumniProvider>
      <AlumniHeader />
      <AlumniGate>{children}</AlumniGate>
      <AlumniTabBar />
    </AlumniProvider>
  </div>
)

export default AlumniLayout
