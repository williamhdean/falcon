import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json().catch(() => ({}))

  const res = await fetch(
    `${process.env.AGENTFIELD_SERVER_URL}/api/v1/executions/${id}/cancel`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: body.reason ?? 'Cancelled from Falcon' }),
    }
  )

  const data = await res.json()
  if (res.ok) {
    await db.update(executions).set({ status: 'CANCELLED', updatedAt: Date.now() }).where(eq(executions.id, id))
  }
  return NextResponse.json(data, { status: res.status })
}
