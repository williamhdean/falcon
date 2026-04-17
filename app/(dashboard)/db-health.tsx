'use client'

import useSWR from 'swr'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, XCircle, RefreshCw, Database } from 'lucide-react'
import type { DbHealthResult } from '@/app/api/db-health/route'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export function DbHealth() {
  const { data, isLoading, mutate } = useSWR<DbHealthResult>('/api/db-health', fetcher, {
    refreshInterval: 5 * 60 * 1000,
  })

  async function refresh() {
    await fetch('/api/db-health', { method: 'POST' })
    mutate()
  }

  const status = data?.status ?? (isLoading ? 'loading' : 'unknown')

  const cfg = {
    ok:      { icon: <CheckCircle2 className="h-4 w-4 text-green-400" />, color: 'border-green-500/20 bg-green-500/5', text: 'text-green-400' },
    error:   { icon: <XCircle className="h-4 w-4 text-red-400" />,        color: 'border-red-500/30 bg-red-500/5',     text: 'text-red-400' },
    loading: { icon: <Database className="h-4 w-4 text-muted-foreground animate-pulse" />, color: 'border-border/40', text: 'text-muted-foreground' },
    unknown: { icon: <Database className="h-4 w-4 text-muted-foreground" />,               color: 'border-border/40', text: 'text-muted-foreground' },
  }[status] ?? { icon: null, color: 'border-border/40', text: 'text-muted-foreground' }

  const label = data
    ? data.mode === 'local'
      ? 'Falcon DB — Local SQLite'
      : `Falcon DB — Turso (${data.host ?? 'remote'})`
    : 'Falcon DB'

  const labelWithStatus = data?.status === 'error' ? `${label} — Error` : label

  return (
    <Card className={`${cfg.color} transition-colors`}>
      <CardContent className="py-3 px-4">
        <div className="flex items-center gap-3">
          {cfg.icon}
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-medium ${cfg.text}`}>{labelWithStatus}</p>

            {data?.error && (
              <p className="text-xs text-red-400/80 truncate mt-0.5">{data.error}</p>
            )}

            {!data?.error && data?.mode === 'local' && (
              <p className="text-xs text-muted-foreground mt-0.5">{data.url}</p>
            )}

            {!data?.error && data?.mode === 'remote' && data.host && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{data.host}</p>
            )}

            {data?.tursoUrl && (
              <a
                href={data.tursoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gold/70 hover:text-gold transition-colors mt-0.5 inline-block"
              >
                View in Turso →
              </a>
            )}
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
