'use client'

import useSWR from 'swr'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw, Cpu } from 'lucide-react'

interface HealthResult {
  status: 'ok' | 'warn' | 'error'
  balance: number | null
  balanceRaw: string | null
  error: string | null
  checkedAt: number
}

const fetcher = (url: string) => fetch(url).then(r => r.json())

export function HQHealth() {
  const { data, isLoading, mutate } = useSWR<HealthResult>('/api/health', fetcher, {
    refreshInterval: 5 * 60 * 1000, // re-check every 5 min
  })

  async function refresh() {
    await fetch('/api/health', { method: 'POST' })
    mutate()
  }

  const status = data?.status ?? (isLoading ? 'loading' : 'unknown')

  const cfg = {
    ok:      { icon: <CheckCircle2 className="h-4 w-4 text-green-400" />, label: 'Anthropic API', color: 'border-green-500/20 bg-green-500/5', text: 'text-green-400' },
    warn:    { icon: <AlertTriangle className="h-4 w-4 text-yellow-400" />, label: 'Anthropic API — Low Balance', color: 'border-yellow-500/30 bg-yellow-500/5', text: 'text-yellow-400' },
    error:   { icon: <XCircle className="h-4 w-4 text-red-400" />, label: 'Anthropic API — Error', color: 'border-red-500/30 bg-red-500/5', text: 'text-red-400' },
    loading: { icon: <Cpu className="h-4 w-4 text-muted-foreground animate-pulse" />, label: 'Checking API...', color: 'border-border/40', text: 'text-muted-foreground' },
    unknown: { icon: <Cpu className="h-4 w-4 text-muted-foreground" />, label: 'Anthropic API', color: 'border-border/40', text: 'text-muted-foreground' },
  }[status] ?? { icon: null, label: 'Anthropic API', color: 'border-border/40', text: 'text-muted-foreground' }

  const balanceDisplay = data?.balance != null
    ? `$${data.balance.toFixed(2)}`
    : data?.balanceRaw ?? null

  return (
    <Card className={`${cfg.color} transition-colors`}>
      <CardContent className="py-3 px-4">
        <div className="flex items-center gap-3">
          {cfg.icon}
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-medium ${cfg.text}`}>{cfg.label}</p>
            {data?.error && (
              <p className="text-xs text-red-400/80 truncate mt-0.5">{data.error}</p>
            )}
            {!data?.error && balanceDisplay && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Balance: <span className={data!.balance !== null && data!.balance < 5 ? 'text-yellow-400 font-semibold' : 'text-foreground'}>{balanceDisplay}</span>
              </p>
            )}
            {!data?.error && !balanceDisplay && data?.status === 'ok' && (
              <p className="text-xs text-muted-foreground mt-0.5">API key valid · balance unavailable via API</p>
            )}
            <a
              href="https://platform.claude.com/settings/billing"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gold/70 hover:text-gold transition-colors mt-0.5 inline-block"
            >
              View billing →
            </a>
          </div>
          <button
            onClick={refresh}
            title="Refresh"
            className="shrink-0 p-1 rounded text-muted-foreground hover:text-foreground transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
        {data?.checkedAt && (
          <p className="text-[0.6rem] text-muted-foreground/40 mt-1.5">
            Checked {formatAge(data.checkedAt)} · cached 5 min
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 10000) return 'just now'
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  return `${Math.floor(diff / 60000)}m ago`
}
