import { auth, currentUser } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { checkpoints, executions } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const user = await currentUser()

  // Load the original execution to get repo_path and artifacts_dir from dag_state
  const [original] = await db.select().from(executions).where(eq(executions.id, id))
  if (!original) return NextResponse.json({ error: 'Execution not found' }, { status: 404 })

  const dagState = original.dagState ? JSON.parse(original.dagState) : null
  const repoPath = dagState?.result?.dag_state?.repo_path ?? dagState?.dag_state?.repo_path ?? dagState?.repo_path
  const artifactsDir = dagState?.result?.dag_state?.artifacts_dir ?? dagState?.dag_state?.artifacts_dir ?? dagState?.artifacts_dir ?? '.artifacts'

  if (!repoPath) {
    return NextResponse.json(
      { error: 'Cannot resume: repo_path not found in checkpoint. The execution may not have reached a checkpointable state.' },
      { status: 422 }
    )
  }

  // Fire resume_build on SWE-AF — it loads the checkpoint from {artifacts_dir}/execution/dag_state.json
  const agentfieldUrl = `${process.env.AGENTFIELD_SERVER_URL}/api/v1/execute/async/falcon-swe-planner.resume_build`

  let agentRes: Response
  try {
    agentRes = await fetch(agentfieldUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: {
          repo_path: repoPath,
          artifacts_dir: artifactsDir,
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

  const agentData = await agentRes.json()
  const newExecutionId: string = agentData.execution_id ?? agentData.id ?? crypto.randomUUID()

  // Store the new execution, linking it to the original
  await db.insert(executions).values({
    id: newExecutionId,
    repo: original.repo,
    goal: original.goal,
    additionalContext: `Resumed from ${id}`,
    issueNumber: original.issueNumber,
    issueTitle: original.issueTitle,
    runtime: original.runtime,
    modelDefault: original.modelDefault,
    modelCoder: original.modelCoder,
    status: 'RUNNING',
    launchedBy: userId,
    launchedByName: user?.firstName ?? user?.emailAddresses?.[0]?.emailAddress ?? 'unknown',
  })

  try {
    await db
      .update(checkpoints)
      .set({ status: 'CONSUMED', updatedAt: Date.now() })
      .where(eq(checkpoints.executionId, id))
  } catch {}

  return NextResponse.json({ executionId: newExecutionId })
}
