'use client'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import useSWR from 'swr'
import { RotateCcw, Loader2, AlertCircle, Play, ChevronDown, ChevronRight } from 'lucide-react'

interface CheckpointRecord {
  executionId: string
  repo: string
  goal: string
  status: string
  buildId: string | null
  currentLevel: number | null
  completedCount: number | null
  totalCount: number | null
  integrationBranch: string | null
  initialCommitSha: string | null
  repoPath: string | null
  lastSeen: number
}

const fetcher = (url: string) => fetch(url).then(r => r.json())

function formatAge(ms: number) {
  const diff = Date.now() - ms
  if (diff < 60000) return 'just now'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
  return `${Math.floor(diff / 86400000)}d ago`
}

function ResumeModal({ checkpoint, onClose, onSuccess }: {
  checkpoint: CheckpointRecord | null
  onClose: () => void
  onSuccess: (id: string) => void
}) {
  const [remoteUrl, setRemoteUrl] = useState('')
  const [repoName, setRepoName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isStandalone = !checkpoint
  const inferredRemote = checkpoint?.repo
    ? `https://github.com/${checkpoint.repo.includes('/') ? checkpoint.repo : `no-limitz/${checkpoint.repo}`}.git`
    : ''

  async function submit() {
    setLoading(true)
    setError('')
    try {
      const body = checkpoint
        ? { executionId: checkpoint.executionId, remoteUrl: remoteUrl || inferredRemote }
        : { repoName, remoteUrl }

      const res = await fetch('/api/checkpoints/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Resume failed')
      onSuccess(data.executionId)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="bg-card border border-border rounded-lg p-6 w-[480px] space-y-4 shadow-xl">
        <h2 className="text-sm font-semibold">
          {checkpoint ? `Resume Build — ${checkpoint.repo}` : 'Manual Resume'}
        </h2>

        {checkpoint && (
          <div className="text-xs text-muted-foreground space-y-1 bg-muted/30 rounded p-3">
            {checkpoint.integrationBranch && (
              <div><span className="text-foreground/60">Branch:</span> <span className="font-mono">{checkpoint.integrationBranch}</span></div>
            )}
            {checkpoint.buildId && (
              <div><span className="text-foreground/60">Build ID:</span> <span className="font-mono">{checkpoint.buildId}</span></div>
            )}
            {checkpoint.completedCount !== null && checkpoint.totalCount !== null && (
              <div><span className="text-foreground/60">Progress:</span> {checkpoint.completedCount}/{checkpoint.totalCount} issues</div>
            )}
            {checkpoint.repoPath && (
              <div><span className="text-foreground/60">Workspace:</span> <span className="font-mono">{checkpoint.repoPath}</span></div>
            )}
          </div>
        )}

        {isStandalone && (
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Repo name</label>
            <input
              value={repoName}
              onChange={e => setRepoName(e.target.value)}
              placeholder="smart-sheriff-collector"
              className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-gold"
            />
            <p className="text-[0.65rem] text-muted-foreground">Workspace path: /workspaces/&lt;name&gt;</p>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            Remote URL{!isStandalone && <span className="text-muted-foreground/50"> (optional — inferred from repo if blank)</span>}
          </label>
          <input
            value={remoteUrl}
            onChange={e => setRemoteUrl(e.target.value)}
            placeholder={inferredRemote || 'https://github.com/no-limitz/my-repo.git'}
            className="w-full bg-background border border-border rounded px-3 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-gold"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-red-400 bg-red-500/10 rounded p-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            onClick={submit}
            disabled={loading || (isStandalone && !repoName)}
            className="flex items-center gap-1.5 bg-gold text-background text-xs font-semibold px-4 py-1.5 rounded hover:bg-gold/90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Resume Build
          </button>
          <button onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground px-3 py-1.5">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

export function CheckpointsClient() {
  const router = useRouter()
  const { data: checkpoints, isLoading, mutate } = useSWR<CheckpointRecord[]>('/api/checkpoints', fetcher, {
    refreshInterval: 30000,
  })

  // undefined = modal closed, null = standalone mode, CheckpointRecord = DB-backed resume
  const [selected, setSelected] = useState<CheckpointRecord | null | undefined>(undefined)
  const [manualOpen, setManualOpen] = useState(false)

  function handleSuccess(newId: string) {
    setSelected(undefined)
    mutate()
    router.push(`/ops/${newId}`)
  }

  return (
    <div className="p-6 space-y-6">

      {/* Manual resume */}
      <section>
        <button
          onClick={() => setManualOpen(o => !o)}
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3 hover:text-foreground transition-colors"
        >
          {manualOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          Manual Resume
        </button>
        {manualOpen && (
          <Card className="border-dashed border-border/60">
            <CardContent className="py-4 px-5">
              <p className="text-xs text-muted-foreground mb-3">
                Resume a build not tracked in Falcon (e.g., launched outside the UI or checkpoint missing from DB).
              </p>
              <button
                onClick={() => setSelected(null)}
                className="flex items-center gap-1.5 text-xs font-semibold text-gold hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Resume by repo name
              </button>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Checkpoint table */}
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
          Resumable Builds {checkpoints ? `· ${checkpoints.length}` : ''}
        </h2>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
            <Loader2 className="h-4 w-4 animate-spin" /> Scanning executions...
          </div>
        )}

        {!isLoading && checkpoints?.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <RotateCcw className="h-8 w-8 mx-auto mb-3 opacity-20" />
            <p className="text-sm">No resumable checkpoints found.</p>
            <p className="text-xs mt-1">Failed or timed-out builds with checkpoint data will appear here.</p>
          </div>
        )}

        {(checkpoints?.length ?? 0) > 0 && (
          <div className="border border-border rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Repo</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Build ID</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Level</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Progress</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Branch</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Last Seen</th>
                  <th className="text-left px-4 py-2.5 text-muted-foreground font-medium uppercase tracking-wider">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {checkpoints!.map((cp, i) => (
                  <tr
                    key={cp.executionId}
                    className={`border-b border-border/50 hover:bg-muted/20 cursor-pointer ${i % 2 === 0 ? '' : 'bg-muted/10'}`}
                    onClick={() => router.push(`/ops/${cp.executionId}`)}
                  >
                    <td className="px-4 py-3 font-mono text-gold font-semibold">{cp.repo.replace('no-limitz/', '')}</td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">{cp.buildId?.slice(0, 8) ?? '—'}</td>
                    <td className="px-4 py-3 text-foreground">{cp.currentLevel ?? '—'}</td>
                    <td className="px-4 py-3">
                      {cp.completedCount !== null && cp.totalCount !== null
                        ? <span>{cp.completedCount}<span className="text-muted-foreground">/{cp.totalCount}</span></span>
                        : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground max-w-[200px] truncate">
                      {cp.integrationBranch ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatAge(cp.lastSeen)}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={`text-[0.6rem] border-border ${
                        cp.status === 'FAILED' ? 'status-failed' : 'status-running'
                      }`}>
                        {cp.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => setSelected(cp)}
                        className="flex items-center gap-1 text-xs font-semibold text-gold hover:underline whitespace-nowrap"
                      >
                        <RotateCcw className="h-3 w-3" /> Resume
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected !== undefined && (
        <ResumeModal
          checkpoint={selected}
          onClose={() => setSelected(undefined)}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  )
}
