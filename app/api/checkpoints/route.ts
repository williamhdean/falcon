import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions, checkpoints } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'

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
  lastSeen: number
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({
      executionId: checkpoints.executionId,
      repo: executions.repo,
      goal: executions.goal,
      status: executions.status,
      buildId: checkpoints.buildId,
      currentLevel: checkpoints.currentLevel,
      completedCount: checkpoints.completedCount,
      totalCount: checkpoints.totalCount,
      integrationBranch: checkpoints.integrationBranch,
      initialCommitSha: checkpoints.initialCommitSha,
      repoPath: checkpoints.repoPath,
      lastSeen: checkpoints.updatedAt,
    })
    .from(checkpoints)
    .innerJoin(executions, eq(checkpoints.executionId, executions.id))
    .where(eq(checkpoints.status, 'ACTIVE'))
    .orderBy(desc(checkpoints.updatedAt))

  return NextResponse.json(rows)
}
