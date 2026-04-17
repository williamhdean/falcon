'use client'

import useSWR from 'swr'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw, Server } from 'lucide-react'
import type { CoolifyResult } from '@/app/api/coolify/route'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export function CoolifyStatus() {
  const { data, isLoading, mutate } = useSWR<CoolifyResult>('/api/coolify', fetcher, {
    refreshInterval: 5 * 60 * 1000,
  })

  async function refresh() {
    await fetch('/api/coolify', { method: 'POST' })
    mutate()
  }

  const status = data?.status ?? (isLoading ? 'loading' : 'unknown')

  const cfg = {
    ok:      { icon: <CheckCircle2 className="h-4 w-4 text-green-400" />, label: 'Coolify Servers', color: 'border-green-500/20 bg-green-500/5', text: 'text-green-400' },
    warn:    { icon: <AlertTriangle className="h-4 w-4 text-yellow-400" />, label: 'Coolify Servers — Degraded', color: 'border-yellow-500/30 bg-yellow-500/5', text: 'text-yellow-400' },
    error:   { icon: <XCircle className="h-4 w-4 text-red-400" />, label: 'Coolify Servers — Error', color: 'border-red-500/30 bg-red-500/5', text: 'text-red-400' },
    loading: { icon: <Server className="h-4 w-4 text-muted-foreground animate-pulse" />, label: 'Checking Coolify...', color: 'border-border/40', text: 'text-muted-foreground' },
    unknown: { icon: <Server className="h-4 w-4 text-muted-foreground" />, label: 'Coolify Servers', color: 'border-border/40', text: 'text-muted-foreground' },
  }[status] ?? { icon: null, label: 'Coolify Servers', color: 'border-border/40', text: 'text-muted-foreground' }

  const coolifyUrl = process.env.NEXT_PUBLIC_COOLIFY_URL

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
            {data?.servers && data.servers.length > 0 && (
              <div className="mt-1 space-y-0.5">
                {data.servers.map(s => (
                  <ServerRow key={s.uuid} name={s.name} is_reachable={s.is_reachable} is_usable={s.is_usable} />
                ))}
              </div>
            )}
            {data?.status === 'ok' && data.servers.length === 0 && (
              <p className="text-xs text-muted-foreground mt-0.5">No servers configured</p>
            )}
            {coolifyUrl && (
              <a
                href={coolifyUrl.startsWith('http') ? coolifyUrl : `https://${coolifyUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-gold/70 hover:text-gold transition-colors mt-0.5 inline-block"
              >
                Open Coolify →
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

function ServerRow({ name, is_reachable, is_usable }: { name: string; is_reachable: boolean; is_usable: boolean }) {
  const isUp = is_reachable && is_usable
  const degradedLabel = !is_reachable ? 'unreachable' : 'not usable'
  return (
    <div className="flex items-center gap-1.5">
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isUp ? 'bg-green-400' : 'bg-yellow-400'}`} />
      <span className="text-xs text-muted-foreground truncate">{name}</span>
      {!isUp && <span className="text-xs text-yellow-400/70 ml-auto shrink-0">{degradedLabel}</span>}
    </div>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 10000) return 'just now'
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  return `${Math.floor(diff / 60000)}m ago`
}
