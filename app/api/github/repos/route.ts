import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { getCachedRepos, syncRepoCache } from '@/lib/repo-sync'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const cached = await getCachedRepos()
    if (cached) return NextResponse.json(cached.repos)

    // No cache yet — fetch live and store
    const repos = await syncRepoCache()
    return NextResponse.json(repos)
  } catch (err) {
    console.error('GitHub repos error:', err)
    return NextResponse.json({ error: 'Failed to fetch repos' }, { status: 500 })
  }
}
