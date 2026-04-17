import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

let cache: { ts: number; data: CoolifyResult } | null = null
const CACHE_TTL_MS = 5 * 60 * 1000

export interface CoolifyServer {
  uuid: string
  name: string
  description: string | null
  ip: string
  is_reachable: boolean
  is_usable: boolean
}

export interface CoolifyResult {
  status: 'ok' | 'warn' | 'error'
  servers: CoolifyServer[]
  error: string | null
  checkedAt: number
}

async function checkCoolify(): Promise<CoolifyResult> {
  const rawUrl = process.env.COOLIFY_URL
  const apiKey = process.env.COOLIFY_API_KEY

  if (!rawUrl || !apiKey) {
    return { status: 'error', servers: [], error: 'COOLIFY_URL or COOLIFY_API_KEY not set', checkedAt: Date.now() }
  }

  const base = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }

  try {
    const res = await fetch(`${base}/api/v1/servers`, { headers, cache: 'no-store' })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      const message = body?.message ?? `HTTP ${res.status}`
      return { status: 'error', servers: [], error: message, checkedAt: Date.now() }
    }

    const servers: CoolifyServer[] = await res.json()
    const anyDown = servers.some(s => !s.is_reachable || !s.is_usable)
    const status = servers.length === 0 ? 'warn' : anyDown ? 'warn' : 'ok'

    return { status, servers, error: null, checkedAt: Date.now() }
  } catch (e) {
    return {
      status: 'error',
      servers: [],
      error: e instanceof Error ? e.message : 'Network error',
      checkedAt: Date.now(),
    }
  }
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (cache && Date.now() - cache.ts < CACHE_TTL_MS) {
    return NextResponse.json(cache.data)
  }

  const result = await checkCoolify()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  cache = null
  const result = await checkCoolify()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}
