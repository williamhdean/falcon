import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { desc, notInArray, eq } from 'drizzle-orm'
import { commentOnIssue, closeIssue } from '@/lib/github'
import { upsertCheckpointFromDagState } from '@/lib/checkpoints'

const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED']

const TAG_STAGE_MAP: Record<string, string> = {
  start: 'PLANNING', parallel: 'PLANNING', git_init: 'PLANNING',
  plan: 'PLANNING', planning: 'PLANNING', prd: 'PLANNING',
  architecture: 'PLANNING', sprint: 'PLANNING', issue_writing: 'PLANNING',
  coding_loop: 'EXECUTING', coding: 'EXECUTING', coder: 'EXECUTING',
  review: 'EXECUTING', qa: 'EXECUTING', qa_synthesis: 'EXECUTING',
  issue_advisor: 'EXECUTING', retry_advisor: 'EXECUTING',
  replanning: 'EXECUTING', merge: 'EXECUTING', integration: 'EXECUTING',
  verify: 'VERIFYING', verification: 'VERIFYING', finalize: 'VERIFYING',
  github_pr: 'COMPLETED',
}
const STAGE_ORDER = ['PENDING', 'PLANNING', 'EXECUTING', 'VERIFYING', 'COMPLETED']

interface Note { tags: string[] }

function deriveStage(notes: Note[], coarseStatus: string): string {
  if (coarseStatus === 'COMPLETED') return 'COMPLETED'
  if (coarseStatus === 'CANCELLED') return 'CANCELLED'
  if (coarseStatus === 'FAILED') return 'FAILED'
  if (notes.length === 0) return coarseStatus
  let maxIdx = 0
  for (const note of notes) {
    for (const tag of note.tags) {
      const idx = STAGE_ORDER.indexOf(TAG_STAGE_MAP[tag] ?? '')
      if (idx > maxIdx) maxIdx = idx
    }
  }
  return STAGE_ORDER[maxIdx] ?? 'PLANNING'
}

async function refreshExecution(id: string, serverUrl: string, apiKey: string) {
  const base = `${serverUrl}/api/v1/executions/${id}`
  const headers = { Authorization: `Bearer ${apiKey}` }

  const [agentData, notesData] = await Promise.all([
    fetch(base, { headers, cache: 'no-store' })
      .then(r => r.ok ? r.json() as Promise<Record<string, unknown>> : null)
      .catch(() => null),
    fetch(`${base}/notes`, { headers, cache: 'no-store' })
      .then(r => r.ok ? r.json() as Promise<{ notes?: Note[] }> : null)
      .catch(() => null),
  ])

  if (!agentData) return

  const rawStatus = (agentData.status ?? agentData.state) as string | undefined
  if (!rawStatus) return

  let coarse: string
  if (['completed', 'success', 'succeeded'].includes(rawStatus.toLowerCase())) coarse = 'COMPLETED'
  else if (['failed', 'error', 'agent_error'].includes(rawStatus.toLowerCase())) coarse = 'FAILED'
  else if (['cancelled', 'canceled'].includes(rawStatus.toLowerCase())) coarse = 'CANCELLED'
  else coarse = 'RUNNING'

  const notes: Note[] = notesData?.notes ?? []
  const status = deriveStage(notes, coarse)

  const update: Partial<typeof executions.$inferInsert> = {
    updatedAt: Date.now(),
    status,
    dagState: JSON.stringify(agentData),
  }
  const buildResult = agentData?.result as Record<string, unknown> | undefined
  const prResults = buildResult?.pr_results as Array<{ pr_url?: string }> | undefined
  if (prResults?.[0]?.pr_url) update.prUrl = prResults[0].pr_url

  const branch =
    ((agentData?.result as Record<string, unknown>)?.dag_state as Record<string, unknown>)?.git_integration_branch as string
    ?? (agentData?.dag_state as Record<string, unknown>)?.git_integration_branch as string
    ?? agentData?.git_integration_branch as string
  if (branch) update.integrationBranch = branch

  await db.update(executions).set(update).where(eq(executions.id, id))
  await upsertCheckpointFromDagState(id, agentData)
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const active = await db
    .select()
    .from(executions)
    .where(notInArray(executions.status, TERMINAL))
    .orderBy(desc(executions.launchedAt))
    .limit(20)

  if (active.length > 0) {
    const serverUrl = process.env.AGENTFIELD_SERVER_URL ?? ''
    const apiKey = process.env.AGENTFIELD_API_KEY ?? ''
    await Promise.all(active.map(op => refreshExecution(op.id, serverUrl, apiKey)))

    // After refresh, run completion hooks for any ops that just flipped to COMPLETED
    const refreshed = await db
      .select()
      .from(executions)
      .where(notInArray(executions.status, TERMINAL))
      .orderBy(desc(executions.launchedAt))
      .limit(20)

    // Fire issue closure for newly-completed ops that slipped through
    const justCompleted = await db
      .select()
      .from(executions)
      .where(eq(executions.status, 'COMPLETED'))

    await Promise.allSettled(
      justCompleted
        .filter(ex => ex.notified === 0 && ex.prUrl && ex.issueNumbers)
        .map(async (ex) => {
          const issueNums: number[] = JSON.parse(ex.issueNumbers!)
          const repoSlug = ex.repo.includes('/') ? ex.repo.split('/')[1] : ex.repo
          await Promise.allSettled(issueNums.map(async (num) => {
            await commentOnIssue(repoSlug, num,
              `✅ **Resolved by Falcon** — [PR created](${ex.prUrl})\n\n` +
              `This issue was addressed by an automated SWE-AF build. ` +
              `Please review the pull request before merging.`
            )
            await closeIssue(repoSlug, num)
          }))
          await db.update(executions).set({ notified: 1, issuesClosed: 1 }).where(eq(executions.id, ex.id))
        })
    )

    return NextResponse.json(refreshed)
  }

  return NextResponse.json(active)
}
