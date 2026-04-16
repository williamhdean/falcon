import { Topbar } from '@/components/nav/topbar'
import { CheckpointsClient } from './checkpoints-client'

export default function CheckpointsPage() {
  return (
    <>
      <Topbar title="Recovery Bay" description="Checkpoint visibility & build resume" />
      <CheckpointsClient />
    </>
  )
}
