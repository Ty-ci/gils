import { InterviewSession } from '@/app/rodina/_components/interviews'

export const metadata = { title: 'Rozhovor' }

const InterviewPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params

  return <InterviewSession id={decodeURIComponent(id)} />
}

export default InterviewPage
