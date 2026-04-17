import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { notInArray } from 'drizzle-orm'

let cache: { ts: number; data: AgentFieldStatusResult } | null = null
const CACHE_TTL_MS = 30 * 1000 // 30s — ops infra, keep fresh

const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED']

export interface ExecStats {
  running: number
  succeeded: number
  failed: number
  cancelled: number
  total: number
  since: string
}

export interface AgentFieldStatusResult {
  ok: boolean
  error: string | null
  agents: { active: number; total: number } | null
  executions24h: ExecStats | null
  falconActive: number       // non-terminal ops in Falcon DB
  external: number           // running on AF but not tracked by Falcon
  uptime: number | null      // seconds
  goroutines: number | null
  checkedAt: number
}

async function fetchStatus(): Promise<AgentFieldStatusResult> {
  const serverUrl = process.env.AGENTFIELD_SERVER_URL
  const apiKey    = process.env.AGENTFIELD_API_KEY

  if (!serverUrl || !apiKey) {
    return {
      ok: false, error: 'AGENTFIELD_SERVER_URL or AGENTFIELD_API_KEY not set',
      agents: null, executions24h: null, falconActive: 0, external: 0,
      uptime: null, goroutines: null, checkedAt: Date.now(),
    }
  }

  const [statusRes, falconActiveRes] = await Promise.allSettled([
    fetch(`${serverUrl}/api/v1/agentic/status`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
    }).then(r => r.ok ? r.json() : null).catch(() => null),
    db.select({ id: executions.id }).from(executions).where(notInArray(executions.status, TERMINAL)).then(r => r.length),
  ])

  const raw        = statusRes.status      === 'fulfilled' ? statusRes.value      : null
  const falconActive = falconActiveRes.status === 'fulfilled' ? falconActiveRes.value : 0

  if (!raw?.ok) {
    return {
      ok: false, error: 'AgentField unreachable',
      agents: null, executions24h: null, falconActive, external: 0,
      uptime: null, goroutines: null, checkedAt: Date.now(),
    }
  }

  const d = raw.data
  const afRunning = d?.executions_24h?.statuses?.running ?? 0
  const external  = Math.max(0, afRunning - falconActive)

  return {
    ok: true, error: null,
    agents: d?.agents ?? null,
    executions24h: d?.executions_24h
      ? {
          running:   d.executions_24h.statuses?.running   ?? 0,
          succeeded: d.executions_24h.statuses?.succeeded ?? 0,
          failed:    d.executions_24h.statuses?.failed    ?? 0,
          cancelled: d.executions_24h.statuses?.cancelled ?? 0,
          total:     d.executions_24h.total    ?? 0,
          since:     d.executions_24h.since    ?? '',
        }
      : null,
    falconActive,
    external,
    uptime:     d?.server?.uptime_seconds ?? null,
    goroutines: d?.server?.goroutines     ?? null,
    checkedAt: Date.now(),
  }
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (cache && Date.now() - cache.ts < CACHE_TTL_MS) return NextResponse.json(cache.data)

  const result = await fetchStatus()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  cache = null
  const result = await fetchStatus()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}
