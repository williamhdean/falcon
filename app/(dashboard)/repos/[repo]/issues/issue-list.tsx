'use client'

import { useState, useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { CircleDot, Rocket, ExternalLink, Sparkles, Search } from 'lucide-react'
import Link from 'next/link'
import { ComposeTaskModal, SelectedIssue } from '@/components/compose-task-modal'

interface Issue {
  id: number
  number: number
  title: string
  body?: string | null
  html_url: string
  labels: Array<{ id?: number; name?: string; color?: string | null } | string>
}

interface Props {
  repo: string
  issues: Issue[]
}

export function IssueList({ repo, issues }: Props) {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [composing, setComposing] = useState(false)

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    if (!q) return issues
    return issues.filter(i =>
      i.title.toLowerCase().includes(q) ||
      i.body?.toLowerCase().includes(q) ||
      i.labels.some(l => (typeof l === 'string' ? l : l.name ?? '').toLowerCase().includes(q))
    )
  }, [issues, query])

  function toggleSelect(num: number) {
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(num)) {
        next.delete(num)
      } else {
        next.add(num)
      }
      return next
    })
  }

  const selectedIssues: SelectedIssue[] = issues
    .filter((i) => selected.has(i.number))
    .map((i) => ({
      number: i.number,
      title: i.title,
      body: i.body ?? null,
      labels: i.labels.map((l) => (typeof l === 'string' ? l : l.name ?? '')).filter(Boolean),
    }))

  return (
    <>
      {/* Search bar */}
      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
        <input
          type="text"
          placeholder="Search issues…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full h-8 pl-8 pr-3 rounded-md border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-gold/40"
        />
      </div>

      {/* Selection action bar */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 mb-4 px-4 py-2.5 rounded-lg bg-gold/10 border border-gold/30 text-sm">
          <span className="text-gold font-medium">
            {selected.size} issue{selected.size !== 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelected(new Set())}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Clear
            </button>
            <button
              onClick={() => setComposing(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-background text-xs font-semibold hover:bg-gold/90 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Compose Task
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {query ? `No issues match "${query}"` : 'No open issues.'}
          </p>
        )}
        {filtered.map((issue) => {
          const isSelected = selected.has(issue.number)
          return (
            <Card
              key={issue.id}
              onClick={() => toggleSelect(issue.number)}
              className={`transition-colors cursor-pointer group select-none ${
                isSelected
                  ? 'border-gold/50 bg-gold/5'
                  : 'hover:bg-card/70'
              }`}
            >
              <CardContent className="py-3 px-5">
                <div className="flex items-start gap-3">
                  {/* Checkbox */}
                  <div className="mt-0.5 shrink-0">
                    <div className={`h-4 w-4 rounded border-2 flex items-center justify-center transition-colors ${
                      isSelected ? 'bg-gold border-gold' : 'border-muted-foreground/30 group-hover:border-gold/50'
                    }`}>
                      {isSelected && (
                        <svg className="h-2.5 w-2.5 text-background" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <CircleDot className="h-3.5 w-3.5 text-status-completed shrink-0" />
                      <span className="font-medium text-foreground text-sm truncate">
                        {issue.title}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0">#{issue.number}</span>
                    </div>
                    {issue.labels && issue.labels.length > 0 && (
                      <div className="flex gap-1 flex-wrap mt-1">
                        {issue.labels.map((label, li) => {
                          const name = typeof label === 'string' ? label : label.name
                          const id = typeof label === 'string' ? li : (label.id ?? li)
                          return (
                            <Badge
                              key={id}
                              variant="outline"
                              className="text-[0.6rem] py-0 h-4 border-border text-muted-foreground"
                            >
                              {name}
                            </Badge>
                          )
                        })}
                      </div>
                    )}
                    {issue.body && (
                      <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">
                        {issue.body}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={issue.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                      title="Open on GitHub"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <Link
                      href={`/launch?repo=${encodeURIComponent(`no-limitz/${repo}`)}&issue=${issue.number}&title=${encodeURIComponent(issue.title)}&body=${encodeURIComponent(issue.body ?? '')}`}
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20 transition-colors"
                    >
                      <Rocket className="h-3 w-3" />
                      Launch
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {composing && (
        <ComposeTaskModal
          repo={`no-limitz/${repo}`}
          issues={selectedIssues}
          onClose={() => setComposing(false)}
        />
      )}
    </>
  )
}
