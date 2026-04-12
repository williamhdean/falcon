import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { approvePR } from '@/lib/github'

export async function POST(request: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { repo, pullNumber } = await request.json()
  if (!repo || !pullNumber) {
    return NextResponse.json({ error: 'repo and pullNumber are required' }, { status: 400 })
  }

  try {
    await approvePR(repo, pullNumber)
    return NextResponse.json({ ok: true })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[approve PR]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
