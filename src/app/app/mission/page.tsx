import { Suspense } from 'react'
import { MissionDetailView } from '@/views/mission-detail'

export default function Page() {
  return (
    <Suspense>
      <MissionDetailView />
    </Suspense>
  )
}
