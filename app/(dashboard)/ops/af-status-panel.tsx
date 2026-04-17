'use client'

import useSWR from 'swr'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { RefreshCw, Zap, AlertTriangle, Circle, ExternalLink } from 'lucide-react'
import type { AgentFieldStatusResult } from '@/app/api/agentfield-status/route'

const fetcher = (url: string) => fetch(url).then(r => r.json())

export function AFStatusPanel() {
  const { data, isLoading, mutate } = useSWR<AgentFieldStatusResult>(
    '/api/agentfield-status', fetcher, { refreshInterval: 30 * 1000 }
  )

  async function refresh() {
    await fetch('/api/agentfield-status', { method: 'POST' })
    mutate()
  }

  return (
    <div className="space-y-3 w-full">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          AgentField
        </h2>
        <div className="flex items-center gap-2">
          <a
            href="https://agentfield.nolimitz.io/ui/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gold/60 hover:text-gold transition-colors flex items-center gap-1"
          >
            <ExternalLink className="h-3 w-3" /> Open
          </a>
          <button onClick={refresh} title="Refresh" className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Server status */}
      <Card className={!data || isLoading ? 'border-border/40' : data.ok ? 'border-green-500/20 bg-green-500/5' : 'border-red-500/30 bg-red-500/5'}>
        <CardContent className="py-3 px-4 space-y-2">
          <div className="flex items-center gap-2">
            {isLoading
              ? <Zap className="h-3.5 w-3.5 text-muted-foreground animate-pulse" />
              : data?.ok
              ? <Circle className="h-1.5 w-1.5 fill-green-400 text-green-400" />
              : <AlertTriangle className="h-3.5 w-3.5 text-red-400" />}
            <span className={`text-xs font-medium ${data?.ok ? 'text-green-400' : 'text-red-400'}`}>
              {isLoading ? 'Checking…' : data?.ok ? 'Healthy' : (data?.error ?? 'Error')}
            </span>
            {data?.uptime != null && (
              <span className="ml-auto text-[0.6rem] text-muted-foreground/50">up {formatUptime(data.uptime)}</span>
            )}
          </div>
          {data?.agents && (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span><span className="text-foreground font-medium">{data.agents.active}</span> / {data.agents.total} agents active</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Running executions */}
      {data?.executions24h && (
        <Card>
          <CardHeader className="pb-1 pt-3 px-4">
            <CardTitle className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Executions (24h)
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-3 space-y-2">
            <StatRow
              label="Running"
              value={data.executions24h.running}
              valueClass={data.executions24h.running > 0 ? 'text-gold font-semibold' : undefined}
            />
            <StatRow label="Succeeded" value={data.executions24h.succeeded} valueClass="text-green-400" />
            <StatRow label="Failed"    value={data.executions24h.failed}    valueClass={data.executions24h.failed > 0 ? 'text-red-400' : undefined} />
            <StatRow label="Cancelled" value={data.executions24h.cancelled} />

            {data.executions24h.running > 0 && (
              <div className="pt-2 border-t border-border/40 space-y-1.5">
                <StatRow label="Tracked by Falcon" value={data.falconActive} />
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">External / unknown</span>
                  <span className={data.external > 0 ? 'text-yellow-400 font-semibold' : 'text-foreground font-medium'}>
                    {data.external}
                  </span>
                </div>
                {data.external > 0 && (
                  <a
                    href="https://agentfield.nolimitz.io/ui/runs"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-gold/70 hover:text-gold transition-colors pt-0.5"
                  >
                    <ExternalLink className="h-3 w-3" />
                    View in AgentField →
                  </a>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {data?.checkedAt && (
        <p className="text-[0.6rem] text-muted-foreground/40 text-right">
          {formatAge(data.checkedAt)} · 30s refresh
        </p>
      )}
    </div>
  )
}

function StatRow({ label, value, valueClass }: { label: string; value: number; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className={valueClass ?? 'text-foreground font-medium'}>{value}</span>
    </div>
  )
}

function formatUptime(secs: number): string {
  if (secs < 60)   return `${secs}s`
  if (secs < 3600) return `${Math.floor(secs / 60)}m`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h`
  return `${Math.floor(secs / 86400)}d`
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 10000) return 'just now'
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  return `${Math.floor(diff / 60000)}m ago`
}
