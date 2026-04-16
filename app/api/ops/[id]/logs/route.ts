import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const level = req.nextUrl.searchParams.get('level') ?? ''
  const qs = level ? `?level=${level}` : ''
  const url = `${process.env.AGENTFIELD_SERVER_URL}/api/ui/v1/executions/${id}/logs${qs}`

  try {
    const res = await fetch(url, { cache: 'no-store' })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ error: 'Failed to reach AgentField' }, { status: 502 })
  }
}
