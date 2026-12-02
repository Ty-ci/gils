import type { Metadata } from 'next'

import Profile from '@/app/jednotka/alumni/_components/Profile'

export const metadata: Metadata = { title: 'Profil' }

const ProfilePage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params

  return <Profile id={decodeURIComponent(id)} />
}

export default ProfilePage
