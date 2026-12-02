import type { Metadata } from 'next'

import { OutreachDetail } from '@/app/jednotka/alumni/_components/Outreaches'

export const metadata: Metadata = { title: 'Oslovenie' }

const OutreachPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params

  return <OutreachDetail id={decodeURIComponent(id)} />
}

export default OutreachPage
