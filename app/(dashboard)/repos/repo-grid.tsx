'use client'

import { useState, useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import Link from 'next/link'
import { GitFork, CircleDot, GitPullRequest, Clock, GitBranch, Search, ArrowDownAZ, Clock3 } from 'lucide-react'
import { AnalyzeButton } from './analyze-button'
import { SyncButton } from './sync-button'
import type { CachedRepo } from '@/lib/repo-sync'
import type { repoAnalyses } from '@/lib/db/schema'

type Analysis = typeof repoAnalyses.$inferSelect

type SortKey = 'recent' | 'name'

export function RepoGrid({
  repos,
  analysisMap,
  syncedAt,
}: {
  repos: CachedRepo[]
  analysisMap: Record<string, Analysis>
  syncedAt: number
}) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    const result = q
      ? repos.filter(r =>
          r.name.toLowerCase().includes(q) ||
          r.description?.toLowerCase().includes(q) ||
          r.language?.toLowerCase().includes(q)
        )
      : [...repos]

    if (sort === 'name') {
      result.sort((a, b) => a.name.localeCompare(b.name))
    } else {
      result.sort((a, b) => {
        const ta = a.pushed_at ? new Date(a.pushed_at).getTime() : 0
        const tb = b.pushed_at ? new Date(b.pushed_at).getTime() : 0
        return tb - ta
      })
    }

    return result
  }, [repos, query, sort])

  return (
    <>
      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-4">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="Search repos…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full h-8 pl-8 pr-3 rounded-md border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-gold/40"
          />
        </div>

        {/* Sort toggle */}
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
          <SortButton active={sort === 'recent'} onClick={() => setSort('recent')} icon={<Clock3 className="h-3.5 w-3.5" />} label="Recent" />
          <SortButton active={sort === 'name'}   onClick={() => setSort('name')}   icon={<ArrowDownAZ className="h-3.5 w-3.5" />} label="Name" />
        </div>

        <SyncButton syncUrl="/api/github/repos/sync" syncedAt={syncedAt} />
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">No repositories match &ldquo;{query}&rdquo;</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((repo) => {
            const fullRepo = `no-limitz/${repo.name}`
            const analysis = analysisMap[fullRepo] ?? null
            return (
              <Card key={repo.id} className="hover:bg-card/70 transition-colors group relative">
                <CardContent className="py-4 px-5">
                  <div className="flex items-center gap-2 mb-1">
                    <Link href={`/repos/${repo.name}/issues`} className="flex items-center gap-2 flex-1 min-w-0">
                      <GitFork className="h-3.5 w-3.5 text-gold shrink-0" />
                      <span className="font-medium text-foreground group-hover:text-gold transition-colors truncate">
                        {repo.name}
                      </span>
                    </Link>
                    {repo.private && (
                      <Badge variant="outline" className="text-[0.6rem] py-0 h-4 border-border text-muted-foreground shrink-0">
                        private
                      </Badge>
                    )}
                    <AnalyzeButton repo={repo.name} initialAnalysis={analysis} />
                  </div>

                  {analysis?.summary ? (
                    <p className="text-xs text-muted-foreground truncate mb-3">{analysis.summary}</p>
                  ) : repo.description ? (
                    <p className="text-xs text-muted-foreground truncate mb-3">{repo.description}</p>
                  ) : (
                    <div className="mb-3" />
                  )}

                  <Link href={`/repos/${repo.name}/issues`}>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CircleDot className="h-3 w-3" />
                        {repo.open_issues_count} issues
                      </span>
                      <span className="flex items-center gap-1">
                        <GitPullRequest className="h-3 w-3" />
                        {repo.prCount} PRs
                      </span>
                      <span className="flex items-center gap-1">
                        <GitBranch className="h-3 w-3" />
                        {repo.branchCount} branches
                      </span>
                      {repo.language && <span>{repo.language}</span>}
                      <span className="flex items-center gap-1 ml-auto">
                        <Clock className="h-3 w-3" />
                        {formatRelative(repo.pushed_at)}
                      </span>
                    </div>
                  </Link>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}

function SortButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
        active ? 'bg-gold/10 text-gold' : 'text-muted-foreground hover:text-foreground'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}

function formatRelative(dateStr: string | null | undefined): string {
  if (!dateStr) return 'never'
  const diff = Date.now() - new Date(dateStr).getTime()
  const days = Math.floor(diff / 86400000)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.floor(months / 12)}yr ago`
}
