import { Suspense } from 'react'

import { TreeView } from '@/app/rodina/_components/TreeView'

export const metadata = { title: 'Strom' }

const TreePage = () => (
  <Suspense>
    <TreeView />
  </Suspense>
)

export default TreePage
