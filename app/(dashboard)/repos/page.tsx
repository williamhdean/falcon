import { Topbar } from '@/components/nav/topbar'
import { listOrgRepos, listOrgPRs, getRepoBranchCount } from '@/lib/github'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import Link from 'next/link'
import { GitFork, CircleDot, GitPullRequest, Clock, GitBranch } from 'lucide-react'
import { db } from '@/lib/db'
import { repoAnalyses } from '@/lib/db/schema'
import { AnalyzeButton } from './analyze-button'

export const dynamic = 'force-dynamic'

export default async function ReposPage() {
  const [repos, prs, analyses] = await Promise.all([
    listOrgRepos(),
    listOrgPRs(),
    db.select().from(repoAnalyses),
  ])

  const prCount: Record<string, number> = {}
  for (const pr of prs) prCount[pr.repoName] = (prCount[pr.repoName] ?? 0) + 1

  const analysisMap: Record<string, typeof analyses[0]> = {}
  for (const a of analyses) analysisMap[a.repo] = a

  const branchCounts = await Promise.allSettled(repos.map((r) => getRepoBranchCount(r.name)))
  const branchCount: Record<string, number> = {}
  repos.forEach((r, i) => {
    const result = branchCounts[i]
    branchCount[r.name] = result.status === 'fulfilled' ? result.value : 0
  })

  return (
    <>
      <Topbar title="Fleet Registry" description={`${repos.length} repositories · no-limitz`} />
      <div className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {repos.map((repo) => {
            const fullRepo = `no-limitz/${repo.name}`
            const analysis = analysisMap[fullRepo] ?? null
            return (
              <Card key={repo.id} className="hover:bg-card/70 transition-colors group relative">
                <CardContent className="py-4 px-5">
                  {/* Title row */}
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

                  {/* Description / analysis summary */}
                  {analysis?.summary ? (
                    <p className="text-xs text-muted-foreground truncate mb-3">{analysis.summary}</p>
                  ) : repo.description ? (
                    <p className="text-xs text-muted-foreground truncate mb-3">{repo.description}</p>
                  ) : (
                    <div className="mb-3" />
                  )}

                  {/* Metrics row */}
                  <Link href={`/repos/${repo.name}/issues`}>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CircleDot className="h-3 w-3" />
                        {repo.open_issues_count} issues
                      </span>
                      <span className="flex items-center gap-1">
                        <GitPullRequest className="h-3 w-3" />
                        {prCount[repo.name] ?? 0} PRs
                      </span>
                      <span className="flex items-center gap-1">
                        <GitBranch className="h-3 w-3" />
                        {branchCount[repo.name] ?? 0} branches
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
      </div>
    </>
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
