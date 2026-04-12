import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { listRepoIssues } from '@/lib/github'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ repo: string }> }
) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { repo } = await params
  const state = (request.nextUrl.searchParams.get('state') ?? 'open') as 'open' | 'closed' | 'all'

  try {
    const issues = await listRepoIssues(repo, state)
    return NextResponse.json(issues)
  } catch (err) {
    console.error('GitHub issues error:', err)
    return NextResponse.json({ error: 'Failed to fetch issues' }, { status: 500 })
  }
}
