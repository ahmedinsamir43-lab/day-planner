import { Suspense } from 'react'
import { ProjectDetailView } from '@/views/project-detail'

export default function Page() {
  return (
    <Suspense>
      <ProjectDetailView />
    </Suspense>
  )
}
