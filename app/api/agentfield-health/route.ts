import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { notInArray } from 'drizzle-orm'

let cache: { ts: number; data: AgentFieldHealthResult } | null = null
const CACHE_TTL_MS = 60 * 1000

const TERMINAL = ['COMPLETED', 'FAILED', 'CANCELLED']

export interface AgentNode {
  id: string
  // 'active' | 'inactive' | 'unknown' | 'starting' — we normalise inactive→offline, unknown→starting
  health_status: string
  reasonerCount: number
  skillCount: number
}

export interface HealthCheck {
  status: 'healthy' | 'unhealthy' | 'unknown'
  message?: string
  response_time?: number
}

export interface AgentFieldHealthResult {
  status: 'ok' | 'warn' | 'error'
  version: string | null
  checks: { cache: HealthCheck; storage: HealthCheck }
  agents: AgentNode[]
  totalReasoners: number
  totalSkills: number
  activeOps: number
  totalOps: number
  error: string | null
  checkedAt: number
}

async function checkAgentField(): Promise<AgentFieldHealthResult> {
  const serverUrl = process.env.AGENTFIELD_SERVER_URL
  const apiKey    = process.env.AGENTFIELD_API_KEY

  const empty = (error: string): AgentFieldHealthResult => ({
    status: 'error', version: null,
    checks: { cache: { status: 'unknown' }, storage: { status: 'unknown' } },
    agents: [], totalReasoners: 0, totalSkills: 0,
    activeOps: 0, totalOps: 0, error, checkedAt: Date.now(),
  })

  if (!serverUrl || !apiKey) return empty('AGENTFIELD_SERVER_URL or AGENTFIELD_API_KEY not set')

  const headers = { Authorization: `Bearer ${apiKey}` }

  const [healthRes, capRes, activeRes, totalRes] = await Promise.allSettled([
    fetch(`${serverUrl}/health`,                          { headers, cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${serverUrl}/api/v1/discovery/capabilities`,  { headers, cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
    db.select({ id: executions.id }).from(executions).where(notInArray(executions.status, TERMINAL)).then(r => r.length),
    db.select({ id: executions.id }).from(executions).then(r => r.length),
  ])

  const health  = healthRes.status  === 'fulfilled' ? healthRes.value  : null
  const cap     = capRes.status     === 'fulfilled' ? capRes.value     : null
  const active  = activeRes.status  === 'fulfilled' ? activeRes.value  : 0
  const total   = totalRes.status   === 'fulfilled' ? totalRes.value   : 0

  if (!health) return { ...empty('AgentField unreachable'), activeOps: active, totalOps: total }

  const cacheOk   = health.checks?.cache?.status   === 'healthy'
  const storageOk = health.checks?.storage?.status === 'healthy'
  const overallOk = health.status === 'healthy'

  // Map capability entries to AgentNode — normalise unknown→starting
  const agents: AgentNode[] = (cap?.capabilities ?? []).map((a: Record<string, unknown>) => ({
    id:            a.agent_id as string,
    health_status: a.health_status === 'unknown' ? 'starting' : a.health_status as string,
    reasonerCount: Array.isArray(a.reasoners) ? a.reasoners.length : 0,
    skillCount:    Array.isArray(a.skills)    ? a.skills.length    : 0,
  }))

  const anyActive   = agents.some(a => a.health_status === 'active')
  const anyStarting = agents.some(a => a.health_status === 'starting')

  // ok = server healthy + at least one active agent; warn = server ok but no active agents
  const status = !overallOk || (!cacheOk || !storageOk) ? 'error'
               : anyActive ? 'ok'
               : anyStarting ? 'warn'
               : 'warn'

  return {
    status,
    version: health.version ?? null,
    checks: {
      cache:   { status: cacheOk   ? 'healthy' : 'unhealthy', message: health.checks?.cache?.message,   response_time: health.checks?.cache?.response_time },
      storage: { status: storageOk ? 'healthy' : 'unhealthy', message: health.checks?.storage?.message, response_time: health.checks?.storage?.response_time },
    },
    agents,
    totalReasoners: cap?.total_reasoners ?? 0,
    totalSkills:    cap?.total_skills    ?? 0,
    activeOps: active,
    totalOps:  total,
    error: null,
    checkedAt: Date.now(),
  }
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (cache && Date.now() - cache.ts < CACHE_TTL_MS) return NextResponse.json(cache.data)

  const result = await checkAgentField()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  cache = null
  const result = await checkAgentField()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}
