import { Suspense } from 'react'

import { TimelineView } from '@/app/rodina/_components/TimelineView'

export const metadata = { title: 'Časová os' }

const TimelinePage = () => (
  <Suspense>
    <TimelineView />
  </Suspense>
)

export default TimelinePage
