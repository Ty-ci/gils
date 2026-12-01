import { Suspense } from 'react'

import { MapView } from '@/app/rodina/_components/MapView'

export const metadata = { title: 'Mapa' }

const MapPage = () => (
  <Suspense>
    <MapView />
  </Suspense>
)

export default MapPage
