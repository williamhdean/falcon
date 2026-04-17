'use client'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { GitPullRequest } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { executions } from '@/lib/db/schema'

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  PENDING:   { label: 'Pending',   className: 'status-pending' },
  RUNNING:   { label: 'Running',   className: 'status-running' },
  PLANNING:  { label: 'Planning',  className: 'status-running' },
  EXECUTING: { label: 'Executing', className: 'status-running' },
  VERIFYING: { label: 'Verifying', className: 'status-running' },
  COMPLETED: { label: 'Completed', className: 'status-completed' },
  FAILED:    { label: 'Failed',    className: 'status-failed' },
  CANCELLED: { label: 'Cancelled', className: 'status-pending' },
  PAUSED:    { label: 'Paused',    className: 'status-paused' },
}

const PIPELINE = ['PENDING', 'PLANNING', 'EXECUTING', 'VERIFYING', 'COMPLETED'] as const

function stageIndex(status: string): number {
  // Map any running-variant to the explicit stage
  const s = status === 'RUNNING' ? 'PLANNING' : status
  const idx = PIPELINE.indexOf(s as typeof PIPELINE[number])
  return idx === -1 ? 0 : idx
}

function PipelineBar({ status }: { status: string }) {
  const failed = status === 'FAILED' || status === 'CANCELLED'
  const currentIdx = stageIndex(status)

  return (
    <div className="flex items-center gap-0.5 w-full">
      {PIPELINE.map((stage, i) => {
        const isDone    = !failed && i < currentIdx
        const isCurrent = !failed && i === currentIdx
        const isFail    = failed && i === currentIdx

        return (
          <div key={stage} className="flex-1 flex flex-col items-center gap-0.5">
            <div className={`h-0.5 w-full rounded-full transition-colors ${
              isFail    ? 'bg-red-500' :
              isDone    ? 'bg-gold' :
              isCurrent ? 'bg-gold/60 animate-pulse' :
                          'bg-muted-foreground/20'
            }`} />
            <span className={`text-[0.5rem] font-medium uppercase tracking-tight leading-none ${
              isFail    ? 'text-red-400' :
              isDone    ? 'text-gold/70' :
              isCurrent ? 'text-gold' :
                          'text-muted-foreground/40'
            }`}>
              {isFail && i === currentIdx ? 'FAILED' : stage}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function formatTime(ms: number): string {
  const diff = Date.now() - ms
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return `${Math.floor(diff / 86400000)}d ago`
}

export function OpCard({ op, compact, completed }: { op: typeof executions.$inferSelect; compact?: boolean; completed?: boolean }) {
  const router = useRouter()
  const cfg = STATUS_CONFIG[op.status] ?? { label: op.status, className: 'text-muted-foreground' }
  const href = `/ops/${op.id}`

  if (compact) {
    const cfg = STATUS_CONFIG[op.status] ?? { label: op.status, className: 'text-muted-foreground' }

    return (
      <Card
        onClick={() => router.push(href)}
        className={`hover:bg-card/70 transition-colors cursor-pointer group select-none${completed ? ' opacity-80' : ''}`}
      >
        <CardContent className="py-4 px-4 flex flex-col gap-3 h-full">
          {/* Repo + pipeline */}
          <div className="space-y-2">
            <p className="text-xs font-mono font-semibold text-gold truncate">{op.repo}</p>
            <PipelineBar status={op.status} />
          </div>

          {/* Goal */}
          <p className="text-base font-semibold text-foreground leading-snug line-clamp-3 flex-1">
            {op.goal}
          </p>

          {completed && (
            <Badge variant="outline" className={`text-[0.65rem] border-border ${cfg.className}`}>
              {cfg.label}
            </Badge>
          )}

          {/* Meta */}
          <div className="space-y-1 text-xs text-muted-foreground">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {op.issueNumber && <span>#{op.issueNumber}</span>}
                <span>{op.launchedByName}</span>
              </div>
              <span>{formatTime(op.launchedAt)}</span>
            </div>
          </div>

          {op.prUrl && (
            <a
              href={op.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1 text-xs text-gold hover:underline w-fit"
            >
              <GitPullRequest className="h-3 w-3" />
              View PR
            </a>
          )}
        </CardContent>
      </Card>
    )
  }

  // Row card for completed ops
  return (
    <Card
      onClick={() => router.push(href)}
      className="hover:bg-card/70 transition-colors cursor-pointer select-none"
    >
      <CardContent className="py-3 px-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className={`text-xs font-mono ${cfg.className}`}>●</span>
              <span className="text-sm font-medium text-foreground truncate">{op.goal}</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>{op.repo}</span>
              {op.issueNumber && <span>#{op.issueNumber}</span>}
              <span>{op.launchedByName}</span>
              <span>{formatTime(op.launchedAt)}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {op.prUrl && (
              <a
                href={op.prUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1 text-xs text-gold hover:underline"
              >
                <GitPullRequest className="h-3 w-3" />
                PR
              </a>
            )}
            <Badge variant="outline" className={`text-[0.65rem] border-border ${cfg.className}`}>
              {cfg.label}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
