import { auth, currentUser } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions, repoAnalyses } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = await currentUser()
  const body = await request.json()
  const { repo, goal, context, issueNumber, issueTitle, issueTitles: issuesTitlesRaw,
          useAuth, payload, enableReplanning, enableGithubPr, enableIntegrationTests, modelPlanning } = body

  // Parse all issue numbers from CSV or array
  const parsedIssueNumbers: number[] = issueNumber
    ? String(issueNumber).split(',').map(n => parseInt(n.trim())).filter(n => !isNaN(n))
    : []

  // Parse all issue titles — launcher may send a JSON array for multi-issue composes
  const parsedIssueTitles: string[] = (() => {
    if (issuesTitlesRaw && Array.isArray(issuesTitlesRaw)) return issuesTitlesRaw as string[]
    if (issueTitle) return [issueTitle]
    return []
  })()

  if (!goal || !repo) {
    return NextResponse.json({ error: 'repo and goal are required' }, { status: 400 })
  }

  // Inject repo analysis as additional context if available
  const fullRepo = repo.includes('/') ? repo : `no-limitz/${repo}`
  const [savedAnalysis] = await db.select().from(repoAnalyses).where(eq(repoAnalyses.repo, fullRepo)).limit(1)
  if (savedAnalysis) {
    const analysisBlock = `\n\n---\n## Repo Context (from Falcon analysis)\n${savedAnalysis.content}`
    if (payload?.input) {
      payload.input.additional_context = ((payload.input.additional_context ?? '') + analysisBlock).trim()
    }
  }

  const agentfieldUrl = `${process.env.AGENTFIELD_SERVER_URL}/api/v1/execute/async/falcon-swe-planner.build`

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (useAuth && process.env.AGENTFIELD_API_KEY) {
    headers['Authorization'] = `Bearer ${process.env.AGENTFIELD_API_KEY}`
  }

  let agentRes: Response
  try {
    agentRes = await fetch(agentfieldUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
  } catch (err) {
    console.error('AgentField connection error:', err)
    return NextResponse.json({ error: 'Could not reach AgentField endpoint' }, { status: 502 })
  }

  if (!agentRes.ok) {
    const text = await agentRes.text()
    console.error('[launch] AgentField error', agentRes.status, text)
    return NextResponse.json(
      { error: `AgentField returned ${agentRes.status}: ${text}` },
      { status: agentRes.status }
    )
  }

  let agentData: Record<string, unknown>
  try {
    agentData = await agentRes.json()
  } catch {
    const raw = await agentRes.text().catch(() => '(empty)')
    return NextResponse.json(
      { error: `AgentField returned non-JSON response: ${raw.slice(0, 200)}` },
      { status: 502 }
    )
  }
  const executionId: string =
    (agentData.execution_id as string) ?? (agentData.id as string) ?? (agentData.task_id as string) ?? crypto.randomUUID()

  // AgentField wraps fields under "input" key
  const input = payload.input ?? payload
  await db.insert(executions).values({
    id: executionId,
    repo,
    goal,
    additionalContext: context ?? null,
    issueNumber: parsedIssueNumbers[0] ?? null,
    issueTitle: parsedIssueTitles[0] ?? null,
    issueNumbers: parsedIssueNumbers.length > 0 ? JSON.stringify(parsedIssueNumbers) : null,
    issueTitles: parsedIssueTitles.length > 0 ? JSON.stringify(parsedIssueTitles) : null,
    runtime: input.config?.runtime ?? 'claude_code',
    modelPlanning: modelPlanning ?? input.config?.models?.planner ?? 'opus',
    modelDefault: input.config?.models?.default ?? 'sonnet',
    modelCoder: input.config?.models?.coder ?? 'sonnet',
    enableReplanning: enableReplanning !== false ? 1 : 0,
    enableGithubPr: enableGithubPr !== false ? 1 : 0,
    enableIntegrationTests: enableIntegrationTests ? 1 : 0,
    status: 'PENDING',
    launchedBy: userId,
    launchedByName: user?.firstName ?? user?.emailAddresses?.[0]?.emailAddress ?? 'unknown',
  })

  return NextResponse.json({ executionId })
}
