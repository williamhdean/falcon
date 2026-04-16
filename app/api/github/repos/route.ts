import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { listOrgRepos } from '@/lib/github'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const repos = await listOrgRepos()
    return NextResponse.json(repos)
  } catch (err) {
    console.error('GitHub repos error:', err)
    return NextResponse.json({ error: 'Failed to fetch repos' }, { status: 500 })
  }
}
