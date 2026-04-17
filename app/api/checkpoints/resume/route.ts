import { auth, currentUser } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkpoints, executions } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await currentUser()
  const body = await request.json()

  // Two modes:
  // 1. DB-backed: provide executionId → we read dagState for all fields
  // 2. Manual:    provide repoName (+ optional remoteUrl, integrationBranch, initialCommitSha)
  const {
    executionId,
    repoName,
    remoteUrl,
    integrationBranch: manualBranch,
    initialCommitSha: manualSha,
  } = body

  let repo = ''
  let goal = ''
  let repoPath = ''
  let integrationBranch = manualBranch ?? ''
  let initialCommitSha = manualSha ?? ''
  let originalModelDefault = 'sonnet'
  let originalModelCoder = 'sonnet'
  let resumeIssueNumbers: string | null = null
  let resumeIssueTitles: string | null = null

  if (executionId) {
    const [original] = await db.select().from(executions).where(eq(executions.id, executionId))
    if (!original) return NextResponse.json({ error: 'Execution not found' }, { status: 404 })

    repo = original.repo
    goal = original.goal
    originalModelDefault = original.modelDefault
    originalModelCoder = original.modelCoder
    // carry issue associations forward
    resumeIssueNumbers = original.issueNumbers ?? null
    resumeIssueTitles = original.issueTitles ?? null

    if (original.dagState) {
      const dag = JSON.parse(original.dagState) as Record<string, unknown>
      const dig = (key: string): unknown =>
        ((dag?.result as Record<string, unknown>)?.dag_state as Record<string, unknown>)?.[key]
        ?? (dag?.dag_state as Record<string, unknown>)?.[key]
        ?? dag?.[key]

      repoPath = (dig('repo_path') as string) ?? ''
      integrationBranch = manualBranch ?? (dig('git_integration_branch') as string) ?? original.integrationBranch ?? ''
      initialCommitSha = manualSha ?? (dig('initial_commit_sha') as string) ?? ''
    }
  } else if (repoName) {
    // Standalone mode — construct repo_path from name
    repo = repoName.includes('/') ? repoName.split('/').pop()! : repoName
    goal = `Resumed build for ${repo}`
    repoPath = `/workspaces/${repo.replace(/^no-limitz\//, '')}`
  } else {
    return NextResponse.json({ error: 'executionId or repoName is required' }, { status: 400 })
  }

  if (!repoPath) {
    return NextResponse.json(
      { error: 'Cannot resume: repo_path unknown. The execution may not have reached a checkpointable state.' },
      { status: 422 }
    )
  }

  const agentfieldUrl = `${process.env.AGENTFIELD_SERVER_URL}/api/v1/execute/async/falcon-swe-planner.resume_build`

  const gitConfig: Record<string, string> = {
    original_branch: 'main',
    remote_default_branch: 'main',
    mode: 'existing',
  }
  if (integrationBranch) gitConfig.integration_branch = integrationBranch
  if (initialCommitSha) gitConfig.initial_commit_sha = initialCommitSha
  if (remoteUrl) {
    gitConfig.remote_url = remoteUrl
  } else if (repo) {
    // Best-effort: construct GitHub URL from repo name
    const repoSlug = repo.includes('/') ? repo : `no-limitz/${repo}`
    gitConfig.remote_url = `https://github.com/${repoSlug}.git`
  }

  let agentRes: Response
  try {
    agentRes = await fetch(agentfieldUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.AGENTFIELD_API_KEY}`,
      },
      body: JSON.stringify({
        input: {
          repo_path: repoPath,
          config: {
            models: { default: originalModelDefault, coder: originalModelCoder },
          },
          git_config: gitConfig,
        },
      }),
    })
  } catch {
    return NextResponse.json({ error: 'Could not reach AgentField endpoint' }, { status: 502 })
  }

  if (!agentRes.ok) {
    const text = await agentRes.text()
    return NextResponse.json({ error: `AgentField returned ${agentRes.status}: ${text}` }, { status: agentRes.status })
  }

  let agentData: Record<string, unknown>
  try { agentData = await agentRes.json() } catch {
    return NextResponse.json({ error: 'AgentField returned non-JSON response' }, { status: 502 })
  }

  const newId: string = agentData.execution_id as string ?? agentData.id as string ?? crypto.randomUUID()

  await db.insert(executions).values({
    id: newId,
    repo,
    goal,
    additionalContext: executionId ? `Resumed from ${executionId}` : 'Manual resume',
    runtime: 'claude_code',
    modelDefault: originalModelDefault,
    modelCoder: originalModelCoder,
    issueNumbers: resumeIssueNumbers,
    issueTitles: resumeIssueTitles,
    status: 'RUNNING',
    launchedBy: userId,
    launchedByName: user?.firstName ?? user?.emailAddresses?.[0]?.emailAddress ?? 'unknown',
  })

  if (executionId) {
    try {
      await db
        .update(checkpoints)
        .set({ status: 'CONSUMED', updatedAt: Date.now() })
        .where(eq(checkpoints.executionId, executionId))
    } catch {}
  }

  return NextResponse.json({ executionId: newId })
}
