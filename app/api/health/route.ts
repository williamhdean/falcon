import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

// Simple in-memory cache — resets on server restart but avoids hammering Anthropic
let cache: { ts: number; data: HealthResult } | null = null
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

export interface HealthResult {
  status: 'ok' | 'warn' | 'error'
  balance: number | null       // dollars, null if unavailable
  balanceRaw: string | null    // raw string from API if parsing fails
  error: string | null
  checkedAt: number
}

async function checkAnthropic(): Promise<HealthResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return { status: 'error', balance: null, balanceRaw: null, error: 'ANTHROPIC_API_KEY not set', checkedAt: Date.now() }
  }

  const headers = {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'Content-Type': 'application/json',
  }

  // 1. Check API health via models list — fast, no cost, surfaces billing errors
  let apiOk = false
  let apiError: string | null = null
  try {
    const res = await fetch('https://api.anthropic.com/v1/models', { headers, cache: 'no-store' })
    if (res.ok) {
      apiOk = true
    } else {
      const body = await res.json().catch(() => ({}))
      apiError = body?.error?.message ?? `HTTP ${res.status}`
    }
  } catch (e) {
    apiError = e instanceof Error ? e.message : 'Network error'
  }

  // 2. Attempt credit balance fetch
  // Anthropic exposes balance under the Workspaces/Organizations API.
  // If unavailable (404/403), we fall back to status-only.
  let balance: number | null = null
  let balanceRaw: string | null = null
  try {
    const res = await fetch('https://api.anthropic.com/v1/organizations/me/credits/balance', {
      headers,
      cache: 'no-store',
    })
    if (res.ok) {
      const body = await res.json()
      // Shape varies — try common fields
      const raw = body?.balance ?? body?.credits ?? body?.available_credits ?? body?.amount
      if (typeof raw === 'number') {
        balance = raw / 100 // API returns cents
      } else if (typeof raw === 'string') {
        balanceRaw = raw
        balance = parseFloat(raw)
        if (isNaN(balance)) { balance = null; balanceRaw = raw }
      }
    }
    // Non-OK responses are silently ignored — balance stays null
  } catch {
    // Balance endpoint unavailable — not fatal
  }

  if (!apiOk) {
    const isBilling = apiError?.toLowerCase().includes('credit') || apiError?.toLowerCase().includes('billing')
    return {
      status: 'error',
      balance,
      balanceRaw,
      error: apiError,
      checkedAt: Date.now(),
    }
  }

  const status = balance !== null && balance < 5 ? 'warn' : 'ok'
  return { status, balance, balanceRaw, error: null, checkedAt: Date.now() }
}

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  if (cache && Date.now() - cache.ts < CACHE_TTL_MS) {
    return NextResponse.json(cache.data)
  }

  const result = await checkAnthropic()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}

// Allow force-refresh
export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  cache = null
  const result = await checkAnthropic()
  cache = { ts: Date.now(), data: result }
  return NextResponse.json(result)
}
