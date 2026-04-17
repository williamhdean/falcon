import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { syncPRs } from '@/lib/github-cache'

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const prs = await syncPRs()
  return NextResponse.json({ ok: true, count: prs.length, syncedAt: Date.now() })
}
