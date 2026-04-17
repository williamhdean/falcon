import { Topbar } from '@/components/nav/topbar'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { desc, notInArray, inArray } from 'drizzle-orm'
import { Activity, Rocket } from 'lucide-react'
import Link from 'next/link'
import { ActiveOpsSection } from './active-section'
import { CompletedSection } from './completed-section'
import { AFStatusPanel } from './af-status-panel'

export const revalidate = 0

const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED']

export default async function OpsPage() {
  const [active, done] = await Promise.all([
    db.select().from(executions).where(notInArray(executions.status, TERMINAL)).orderBy(desc(executions.launchedAt)).limit(20),
    db.select().from(executions).where(inArray(executions.status, TERMINAL)).orderBy(desc(executions.launchedAt)).limit(50),
  ])

  return (
    <>
      <Topbar title="Mission Control" description="SWE-AF operation status" />
      <div className="p-6">
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_220px] gap-6 items-start">

          {/* ── Main ops column ── */}
          <div className="space-y-6">
            {active.length === 0 && done.length === 0 && (
              <div className="text-center py-16 text-muted-foreground">
                <Activity className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm">No operations launched yet.</p>
                <Link href="/launch" className="mt-2 inline-flex items-center gap-1.5 text-sm text-gold hover:underline">
                  <Rocket className="h-3.5 w-3.5" /> Launch your first op
                </Link>
              </div>
            )}

            <ActiveOpsSection initial={active} />

            {done.length > 0 && <CompletedSection ops={done} />}
          </div>

          {/* ── Right column: AgentField status ── */}
          <div className="xl:sticky xl:top-16">
            <AFStatusPanel />
          </div>

        </div>
      </div>
    </>
  )
}
