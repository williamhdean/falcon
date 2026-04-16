import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { inArray } from 'drizzle-orm'

// Extract a value from dagState using multiple possible nesting paths.
// AgentField has returned data in different shapes across versions.
function dig(dag: Record<string, unknown>, key: string): unknown {
  const viaResult = ((dag?.result as Record<string, unknown>)?.dag_state as Record<string, unknown>)?.[key]
  if (viaResult !== undefined) return viaResult
  const viaDag = (dag?.dag_state as Record<string, unknown>)?.[key]
  if (viaDag !== undefined) return viaDag
  return dag?.[key]
}

export interface CheckpointRecord {
  executionId: string
  repo: string
  goal: string
  status: string
  buildId: string | null
  currentLevel: number | null
  completedCount: number | null
  totalCount: number | null
  integrationBranch: string | null
  initialCommitSha: string | null
  repoPath: string | null
  lastSeen: number   // ms timestamp
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Look at all failed + running executions — timed-out builds show as FAILED
  const candidates = await db
    .select()
    .from(executions)
    .where(inArray(executions.status, ['FAILED', 'RUNNING', 'EXECUTING', 'VERIFYING', 'PLANNING']))

  const checkpoints: CheckpointRecord[] = []

  for (const ex of candidates) {
    if (!ex.dagState) continue
    let dag: Record<string, unknown>
    try { dag = JSON.parse(ex.dagState) } catch { continue }

    const repoPath = dig(dag, 'repo_path') as string | undefined
    if (!repoPath) continue   // no checkpoint possible without a workspace path

    const completedIssues = dig(dag, 'completed_issues') as unknown[] | undefined
    const allIssues = dig(dag, 'all_issues') as unknown[] | undefined
    const pendingIssues = dig(dag, 'pending_issues') as unknown[] | undefined

    const completedCount = completedIssues?.length ?? null
    const totalCount = allIssues?.length
      ?? (completedIssues && pendingIssues ? completedIssues.length + pendingIssues.length : null)

    checkpoints.push({
      executionId: ex.id,
      repo: ex.repo,
      goal: ex.goal,
      status: ex.status,
      buildId: (dig(dag, 'build_id') as string) ?? null,
      currentLevel: (dig(dag, 'current_level') as number) ?? null,
      completedCount,
      totalCount,
      integrationBranch: (dig(dag, 'git_integration_branch') as string) ?? ex.integrationBranch ?? null,
      initialCommitSha: (dig(dag, 'initial_commit_sha') as string) ?? null,
      repoPath,
      lastSeen: ex.updatedAt,
    })
  }

  // Newest first
  checkpoints.sort((a, b) => b.lastSeen - a.lastSeen)

  return NextResponse.json(checkpoints)
}
