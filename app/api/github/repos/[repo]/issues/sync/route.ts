import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { syncIssues } from '@/lib/github-cache'

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ repo: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { repo } = await params
  const issues = await syncIssues(repo)
  return NextResponse.json({ ok: true, count: issues.length, syncedAt: Date.now() })
}
