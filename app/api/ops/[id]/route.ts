import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { commentOnIssue, closeIssue } from '@/lib/github'
import { upsertCheckpointFromDagState } from '@/lib/checkpoints'

// ─── Stage derivation (mirrors detail page logic) ────────────────────────────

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

function deriveStageFromNotes(notes: Note[], coarseStatus: string): string {
  if (coarseStatus === 'COMPLETED') return 'COMPLETED'
  if (coarseStatus === 'FAILED') return 'FAILED'
  if (coarseStatus === 'CANCELLED') return 'FAILED'
  if (notes.length === 0) return coarseStatus // PENDING or RUNNING with no notes yet

  let maxIdx = 0
  for (const note of notes) {
    for (const tag of note.tags) {
      const mapped = TAG_STAGE_MAP[tag]
      if (mapped) {
        const idx = STAGE_ORDER.indexOf(mapped)
        if (idx > maxIdx) maxIdx = idx
      }
    }
  }
  return STAGE_ORDER[maxIdx] ?? 'PLANNING'
}

// ─────────────────────────────────────────────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const baseUrl = `${process.env.AGENTFIELD_SERVER_URL}/api/v1/executions/${id}`
  const headers = { Authorization: `Bearer ${process.env.AGENTFIELD_API_KEY}` }

  // Fetch execution status and notes in parallel
  const [agentData, notesData] = await Promise.all([
    fetch(baseUrl, { headers, next: { revalidate: 0 } })
      .then(r => r.ok ? r.json() as Promise<Record<string, unknown>> : null)
      .catch(() => null),
    fetch(`${baseUrl}/notes`, { headers, cache: 'no-store' })
      .then(r => r.ok ? r.json() as Promise<{ notes?: Note[] }> : null)
      .catch(() => null),
  ])

  // Coarse status from AgentField
  let coarseStatus: string | undefined
  if (agentData) {
    const rawStatus = (agentData.status ?? agentData.state) as string | undefined
    if (rawStatus) {
      if (['completed', 'success', 'succeeded'].includes(rawStatus.toLowerCase())) coarseStatus = 'COMPLETED'
      else if (['failed', 'error', 'agent_error'].includes(rawStatus.toLowerCase())) coarseStatus = 'FAILED'
      else coarseStatus = 'RUNNING'
    }
  }

  // Granular stage derived from notes
  const notes: Note[] = notesData?.notes ?? []
  const status = coarseStatus
    ? deriveStageFromNotes(notes, coarseStatus)
    : undefined

  // Update DB if we have new info
  if (agentData || status) {
    const updateData: Partial<typeof executions.$inferInsert> = {
      updatedAt: Date.now(),
    }
    if (agentData) updateData.dagState = JSON.stringify(agentData)
    if (status) updateData.status = status

    // Extract PR URL if present
    const buildResult = agentData?.result as Record<string, unknown> | undefined
    const prResults = buildResult?.pr_results as Array<{ pr_url?: string }> | undefined
    if (prResults?.[0]?.pr_url) updateData.prUrl = prResults[0].pr_url

    // Extract integration branch from dagState for checkpoint resume
    if (agentData) {
      const dag = agentData
      const branch =
        ((dag?.result as Record<string, unknown>)?.dag_state as Record<string, unknown>)?.git_integration_branch as string
        ?? (dag?.dag_state as Record<string, unknown>)?.git_integration_branch as string
        ?? dag?.git_integration_branch as string
      if (branch) updateData.integrationBranch = branch
    }

    await db.update(executions).set(updateData).where(eq(executions.id, id))
    if (agentData) {
      await upsertCheckpointFromDagState(id, agentData)
    }
  }

  const [execution] = await db.select().from(executions).where(eq(executions.id, id))
  if (!execution) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // ── Completion hook: comment + close linked issues (fires once) ──────────
  if (
    execution.status === 'COMPLETED' &&
    execution.prUrl &&
    execution.notified === 0 &&
    execution.issueNumbers
  ) {
    try {
      const issueNums: number[] = JSON.parse(execution.issueNumbers)
      const repoSlug = execution.repo.includes('/') ? execution.repo.split('/')[1] : execution.repo

      await Promise.allSettled(issueNums.map(async (num) => {
        await commentOnIssue(repoSlug, num,
          `✅ **Resolved by Falcon** — [PR created](${execution.prUrl})\n\n` +
          `This issue was addressed by an automated SWE-AF build. ` +
          `Please review the pull request before merging.`
        )
        await closeIssue(repoSlug, num)
      }))

      await db.update(executions)
        .set({ notified: 1, issuesClosed: 1 })
        .where(eq(executions.id, id))
    } catch (err) {
      console.error('[completion hook] Failed to close issues:', err)
      // Don't block the response — mark notified to avoid retrying indefinitely
      await db.update(executions).set({ notified: 1 }).where(eq(executions.id, id))
    }
  }

  return NextResponse.json({
    ...execution,
    dagState: execution.dagState ? JSON.parse(execution.dagState) : null,
  })
}
