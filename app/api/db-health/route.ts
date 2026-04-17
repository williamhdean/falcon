import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sql } from 'drizzle-orm'

let cache: { ts: number; data: DbHealthResult } | null = null
const CACHE_TTL_MS = 5 * 60 * 1000

export interface DbHealthResult {
  status: 'ok' | 'error'
  mode: 'local' | 'remote'
  url: string | null       // full DATABASE_URL (redacted auth token)
  host: string | null      // hostname for remote
  tursoUrl: string | null  // link to Turso console
  error: string | null
  checkedAt: number
}

function parseDbInfo(): { mode: 'local' | 'remote'; url: string | null; host: string | null; tursoUrl: string | null } {
  const raw = process.env.DATABASE_URL ?? 'file:local.db'

  if (raw.startsWith('file:')) {
    return { mode: 'local', url: raw, host: null, tursoUrl: null }
  }

  // Remote — strip auth token from URL for display, extract host
  let host: string | null = null
  let displayUrl: string | null = raw
  try {
    const parsed = new URL(raw)
    host = parsed.hostname
    // Redact any token in the URL itself (libsql:// URLs can have it)
    parsed.password = ''
    parsed.username = ''
    displayUrl = parsed.toString()
  } catch {
    // Couldn't parse — show as-is, no host
  }

  const tursoUrl = `https://app.turso.tech/williamhdean`

  return { mode: 'remote', url: displayUrl, host, tursoUrl }
}

async function checkDb(): Promise<DbHealthResult> {
  const info = parseDbInfo()

  try {
    await db.run(sql`SELECT 1`)
    return { status: 'ok', ...info, error: null, checkedAt: Date.now() }
  } catch (e) {
    return {
      status: 'error',
      ...info,
      error: e instanceof Error ? e.message : 'Query failed',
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

  const result = await checkDb()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}

export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  cache = null
  const result = await checkDb()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}
