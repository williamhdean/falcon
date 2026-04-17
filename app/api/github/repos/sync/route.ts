import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { syncRepoCache } from '@/lib/repo-sync'

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const repos = await syncRepoCache()
  return NextResponse.json({ ok: true, count: repos.length, syncedAt: Date.now() })
}
