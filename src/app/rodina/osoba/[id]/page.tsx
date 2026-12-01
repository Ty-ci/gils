import { ProfileView } from '@/app/rodina/_components/ProfileView'

export const metadata = { title: 'Osoba' }

const PersonPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params

  return <ProfileView id={decodeURIComponent(id)} />
}

export default PersonPage
