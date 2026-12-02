import type { Metadata } from 'next'

import { OutreachList } from '@/app/jednotka/alumni/_components/Outreaches'

export const metadata: Metadata = { title: 'Oslovenia' }

const OutreachesPage = () => <OutreachList />

export default OutreachesPage
