import { Suspense } from 'react'
import { CollectionDetailView } from '@/views/collection-detail'

export default function Page() {
  return (
    <Suspense>
      <CollectionDetailView />
    </Suspense>
  )
}
