import type { Metadata } from 'next'
import { Suspense } from 'react'

import Lineage from '@/app/jednotka/alumni/_components/Lineage'

export const metadata: Metadata = { title: 'Kto bol kto' }

// `Lineage` reads `?zvyraznit=` - search params need a Suspense boundary.
const LineagePage = () => (
  <Suspense>
    <Lineage />
  </Suspense>
)

export default LineagePage
