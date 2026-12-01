import { Suspense } from 'react'

import { InterviewList } from '@/app/rodina/_components/interviews'

export const metadata = { title: 'Rozhovory' }

const InterviewsPage = () => (
  <Suspense>
    <InterviewList />
  </Suspense>
)

export default InterviewsPage
