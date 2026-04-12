import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  // First fetch the execution details to get the workflow_id
  const detailsRes = await fetch(
    `${process.env.AGENTFIELD_SERVER_URL}/api/ui/v1/executions/${id}/details`,
    { cache: 'no-store' }
  ).catch(() => null)

  if (!detailsRes?.ok) {
    return NextResponse.json({ error: 'Execution not found' }, { status: 404 })
  }

  const details = await detailsRes.json()
  const workflowId = details?.workflow_id
  if (!workflowId) {
    return NextResponse.json({ error: 'No workflow_id in execution details' }, { status: 404 })
  }

  try {
    const res = await fetch(
      `${process.env.AGENTFIELD_SERVER_URL}/api/ui/v1/workflows/${workflowId}/dag`,
      { cache: 'no-store' }
    )
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: 'Failed to reach AgentField' }, { status: 502 })
  }
}
