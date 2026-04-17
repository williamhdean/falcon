'use client'

import useSWR from 'swr'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw, Zap, Circle } from 'lucide-react'
import type { AgentFieldHealthResult, AgentNode } from '@/app/api/agentfield-health/route'

const fetcher = (url: string) => fetch(url).then(r => r.json())
const AF_URL = 'https://agentfield.nolimitz.io/ui/dashboard'

export function AgentFieldHealth() {
  const { data, isLoading, mutate } = useSWR<AgentFieldHealthResult>('/api/agentfield-health', fetcher, {
    refreshInterval: 60 * 1000,
  })

  async function refresh() {
    await fetch('/api/agentfield-health', { method: 'POST' })
    mutate()
  }

  const status = data?.status ?? (isLoading ? 'loading' : 'unknown')

  const cfg = {
    ok:      { icon: <CheckCircle2 className="h-4 w-4 text-green-400" />,                             label: 'AgentField',            color: 'border-green-500/20 bg-green-500/5',   text: 'text-green-400' },
    warn:    { icon: <AlertTriangle className="h-4 w-4 text-yellow-400" />,                           label: 'AgentField — Starting', color: 'border-yellow-500/30 bg-yellow-500/5', text: 'text-yellow-400' },
    error:   { icon: <XCircle className="h-4 w-4 text-red-400" />,                                   label: 'AgentField — Error',    color: 'border-red-500/30 bg-red-500/5',       text: 'text-red-400' },
    loading: { icon: <Zap className="h-4 w-4 text-muted-foreground animate-pulse" />,                label: 'Checking AgentField…',  color: 'border-border/40',                    text: 'text-muted-foreground' },
    unknown: { icon: <Zap className="h-4 w-4 text-muted-foreground" />,                              label: 'AgentField',            color: 'border-border/40',                    text: 'text-muted-foreground' },
  }[status] ?? { icon: null, label: 'AgentField', color: 'border-border/40', text: 'text-muted-foreground' }

  return (
    <Card className={`${cfg.color} transition-colors`}>
      <CardContent className="py-3 px-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5">{cfg.icon}</div>
          <div className="flex-1 min-w-0">

            {/* Header */}
            <div className="flex items-center gap-2">
              <p className={`text-sm font-medium ${cfg.text}`}>{cfg.label}</p>
              {data?.version && (
                <span className="text-[0.6rem] text-muted-foreground/50 font-mono">v{data.version}</span>
              )}
            </div>

            {data?.error && (
              <p className="text-xs text-red-400/80 truncate mt-0.5">{data.error}</p>
            )}

            {data && !data.error && (
              <div className="mt-1.5 space-y-1.5">

                {/* Infra sub-checks */}
                <div className="flex items-center gap-3">
                  <SubCheck label="cache"   status={data.checks.cache.status}   ms={data.checks.cache.response_time} />
                  <SubCheck label="storage" status={data.checks.storage.status} ms={data.checks.storage.response_time} />
                </div>

                {/* Agent nodes */}
                {data.agents.length > 0 && (
                  <div className="space-y-0.5">
                    {data.agents.map(a => <AgentRow key={a.id} agent={a} />)}
                  </div>
                )}

                {/* Counts row */}
                <div className="flex items-center gap-3 text-xs text-muted-foreground pt-0.5">
                  <span><span className="text-foreground font-medium">{data.totalReasoners}</span> reasoners</span>
                  <span className="text-border">·</span>
                  <span><span className="text-foreground font-medium">{data.totalSkills}</span> skills</span>
                  <span className="text-border">·</span>
                  <span>
                    <span className={data.activeOps > 0 ? 'text-gold font-medium' : 'text-foreground font-medium'}>
                      {data.activeOps}
                    </span> active ops
                  </span>
                </div>
              </div>
            )}

            <a
              href={AF_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-gold/70 hover:text-gold transition-colors mt-1 inline-block"
            >
              Open AgentField →
            </a>
          </div>
          <button onClick={refresh} title="Refresh" className="shrink-0 p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
        {data?.checkedAt && (
          <p className="text-[0.6rem] text-muted-foreground/40 mt-1.5">
            Checked {formatAge(data.checkedAt)} · cached 1 min
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function AgentRow({ agent }: { agent: AgentNode }) {
  const { color, label } = {
    active:   { color: 'text-green-400',  label: 'running'  },
    starting: { color: 'text-yellow-400', label: 'starting' },
    inactive: { color: 'text-red-400',    label: 'offline'  },
  }[agent.health_status] ?? { color: 'text-muted-foreground', label: agent.health_status }

  return (
    <div className="flex items-center gap-1.5 text-xs">
      <Circle className={`h-1.5 w-1.5 fill-current shrink-0 ${color}`} />
      <span className="text-muted-foreground truncate flex-1">{agent.id}</span>
      <span className={`shrink-0 ${color}`}>{label}</span>
    </div>
  )
}

function SubCheck({ label, status, ms }: { label: string; status: string; ms?: number }) {
  const ok = status === 'healthy'
  return (
    <span className="flex items-center gap-1 text-xs">
      <Circle className={`h-1.5 w-1.5 fill-current ${ok ? 'text-green-400' : 'text-red-400'}`} />
      <span className="text-muted-foreground">{label}</span>
      {ms != null && <span className="text-muted-foreground/50">{ms}ms</span>}
    </span>
  )
}

function formatAge(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 10000) return 'just now'
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`
  return `${Math.floor(diff / 60000)}m ago`
}
