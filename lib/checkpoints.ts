import { db } from '@/lib/db'
import { checkpoints } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

function dig(dag: Record<string, unknown>, key: string): unknown {
  const viaResult = ((dag?.result as Record<string, unknown>)?.dag_state as Record<string, unknown>)?.[key]
  if (viaResult !== undefined) return viaResult
  const viaDag = (dag?.dag_state as Record<string, unknown>)?.[key]
  if (viaDag !== undefined) return viaDag
  return dag?.[key]
}

function deriveStep(dag: Record<string, unknown>): string {
  const completedIssues = (dig(dag, 'completed_issues') as unknown[])?.length ?? 0
  const pendingIssues = (dig(dag, 'pending_issues') as unknown[])?.length ?? 0
  const allIssues = (dig(dag, 'all_issues') as unknown[])?.length ?? 0

  if (completedIssues === 0 && pendingIssues === 0 && allIssues === 0) return 'UNKNOWN'
  if (completedIssues > 0 && pendingIssues === 0) return 'VERIFYING'
  if (completedIssues > 0) return 'CODING'
  return 'PLANNING'
}

export async function upsertCheckpointFromDagState(
  executionId: string,
  agentData: Record<string, unknown> | null,
): Promise<void> {
  if (!agentData) return

  try {
    const dag = agentData
    const repoPath = dig(dag, 'repo_path') as string | undefined
    if (!repoPath) return

    const completedIssues = dig(dag, 'completed_issues') as unknown[] | undefined
    const allIssues = dig(dag, 'all_issues') as unknown[] | undefined
    const pendingIssues = dig(dag, 'pending_issues') as unknown[] | undefined

    const completedCount = completedIssues?.length ?? 0
    const totalCount = allIssues?.length
      ?? (completedIssues && pendingIssues ? completedIssues.length + pendingIssues.length : 0)

    const integrationBranch = (dig(dag, 'git_integration_branch') as string) ?? null
    const buildId = (dig(dag, 'build_id') as string) ?? null
    const initialCommitSha = (dig(dag, 'initial_commit_sha') as string) ?? null
    const artifactsDir = (dig(dag, 'artifacts_dir') as string) ?? '.artifacts'
    const step = deriveStep(dag)

    const existing = await db
      .select()
      .from(checkpoints)
      .where(eq(checkpoints.executionId, executionId))
      .limit(1)

    const data = {
      executionId,
      step,
      status: 'ACTIVE' as const,
      repoPath,
      buildId,
      integrationBranch,
      initialCommitSha,
      artifactsDir,
      currentLevel: (dig(dag, 'current_level') as number) ?? null,
      completedCount,
      totalCount,
      metadata: JSON.stringify(agentData),
      updatedAt: Date.now(),
    }

    if (existing.length > 0) {
      await db
        .update(checkpoints)
        .set(data)
        .where(eq(checkpoints.id, existing[0].id))
    } else {
      await db.insert(checkpoints).values({
        id: crypto.randomUUID(),
        ...data,
      })
    }
  } catch (err) {
    console.warn('[checkpoints] upsertCheckpointFromDagState failed:', err)
  }
}
