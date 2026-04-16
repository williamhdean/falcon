import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { desc } from 'drizzle-orm'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const rows = await db
    .select({
      id: executions.id,
      repo: executions.repo,
      goal: executions.goal,
      additionalContext: executions.additionalContext,
      issueNumber: executions.issueNumber,
      issueTitle: executions.issueTitle,
      runtime: executions.runtime,
      modelPlanning: executions.modelPlanning,
      modelDefault: executions.modelDefault,
      modelCoder: executions.modelCoder,
      enableReplanning: executions.enableReplanning,
      enableGithubPr: executions.enableGithubPr,
      enableIntegrationTests: executions.enableIntegrationTests,
      status: executions.status,
      launchedAt: executions.launchedAt,
      launchedByName: executions.launchedByName,
      prUrl: executions.prUrl,
    })
    .from(executions)
    .orderBy(desc(executions.launchedAt))
    .limit(30)

  return NextResponse.json(rows)
}
