import { after } from 'next/server'
import { Topbar } from '@/components/nav/topbar'
import { type PRWithRepo } from '@/lib/github'
import { getCachedPRs, syncPRs } from '@/lib/github-cache'
import { db } from '@/lib/db'
import { executions } from '@/lib/db/schema'
import { isNotNull } from 'drizzle-orm'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { GitPullRequest, ExternalLink, Rocket, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { PRActions } from './pr-actions'
import { SyncButton } from '@/components/sync-button'

export const dynamic = 'force-dynamic'

type ExecutionRow = {
  id: string
  repo: string
  goal: string
  status: string
  prUrl: string | null
  issueNumbers: string | null
  issueTitles: string | null
  issuesClosed: number
  launchedByName: string | null
}

export default async function PRsPage() {
  const [cached, opsWithPR] = await Promise.all([
    getCachedPRs(),
    db.select({
      id: executions.id,
      repo: executions.repo,
      goal: executions.goal,
      status: executions.status,
      prUrl: executions.prUrl,
      issueNumbers: executions.issueNumbers,
      issueTitles: executions.issueTitles,
      issuesClosed: executions.issuesClosed,
      launchedByName: executions.launchedByName,
    }).from(executions).where(isNotNull(executions.prUrl)) as Promise<ExecutionRow[]>,
  ])

  let allPRs: PRWithRepo[]
  let syncedAt: number

  if (cached) {
    allPRs = cached.data
    syncedAt = cached.syncedAt
    after(async () => { await syncPRs() })
  } else {
    allPRs = await syncPRs()
    // eslint-disable-next-line react-hooks/purity
    syncedAt = Date.now()
  }

  // Build a map: prUrl → execution for fast lookup
  const opByPrUrl = new Map<string, ExecutionRow>()
  for (const op of opsWithPR) {
    if (op.prUrl) opByPrUrl.set(op.prUrl, op)
  }

  // Annotate each PR with its Falcon execution if we have one
  type AnnotatedPR = PRWithRepo & { falconOp?: ExecutionRow }
  const annotated: AnnotatedPR[] = allPRs.map(pr => ({
    ...pr,
    falconOp: opByPrUrl.get(pr.html_url),
  }))

  const sweafPRs = annotated.filter(pr => pr.head?.ref?.startsWith('swe-af/') || pr.falconOp)
  const otherPRs = annotated.filter(pr => !pr.head?.ref?.startsWith('swe-af/') && !pr.falconOp)

  return (
    <>
      <Topbar title="Landing Zone" description="Open pull requests across no-limitz" />
      <div className="p-6 space-y-6">
        <div className="flex justify-end">
          <SyncButton syncUrl="/api/github/prs/sync" syncedAt={syncedAt} />
        </div>
        {allPRs.length === 0 && (
          <p className="text-sm text-muted-foreground">No open pull requests.</p>
        )}

        {sweafPRs.length > 0 && (
          <section>
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              <Rocket className="h-3.5 w-3.5 text-gold" />
              SWE-AF Operations · {sweafPRs.length}
            </h2>
            <div className="space-y-2">
              {sweafPRs.map(pr => <PRCard key={pr.id} pr={pr} highlight />)}
            </div>
          </section>
        )}

        {otherPRs.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              Other PRs · {otherPRs.length}
            </h2>
            <div className="space-y-2">
              {otherPRs.map(pr => <PRCard key={pr.id} pr={pr} />)}
            </div>
          </section>
        )}
      </div>
    </>
  )
}

function PRCard({ pr, highlight }: { pr: PRWithRepo & { falconOp?: ExecutionRow }; highlight?: boolean }) {
  const op = pr.falconOp
  const issueNums: number[] = op?.issueNumbers ? (() => { try { return JSON.parse(op.issueNumbers!) } catch { return [] } })() : []
  const issueTitles: string[] = op?.issueTitles ? (() => { try { return JSON.parse(op.issueTitles!) } catch { return [] } })() : []

  return (
    <Card className={`transition-colors ${highlight ? 'border-gold/20 bg-gold/5' : ''}`}>
      <CardContent className="py-3 px-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-1.5">
            {/* PR title row */}
            <div className="flex items-center gap-2">
              <GitPullRequest className={`h-3.5 w-3.5 shrink-0 ${highlight ? 'text-gold' : 'text-muted-foreground'}`} />
              <span className="text-sm font-medium text-foreground truncate">{pr.title}</span>
              <span className="text-xs text-muted-foreground shrink-0">#{pr.number}</span>
            </div>

            {/* Branch + meta */}
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="font-mono">{pr.repoName}</span>
              <span>{pr.head?.ref}</span>
              <span>→ {pr.base?.ref}</span>
              {pr.user?.login && <span>by {pr.user.login}</span>}
            </div>

            {/* Falcon op context */}
            {op && (
              <div className="flex items-start gap-2 text-xs mt-1">
                <Link
                  href={`/ops/${op.id}`}
                  className="flex items-center gap-1 text-gold hover:underline shrink-0"
                >
                  <Rocket className="h-3 w-3" />
                  <span className="font-mono truncate max-w-[200px]">{op.goal}</span>
                </Link>
                {op.issuesClosed === 1 ? (
                  <span className="flex items-center gap-0.5 text-green-400">
                    <CheckCircle2 className="h-3 w-3" /> Issues closed
                  </span>
                ) : issueNums.length > 0 ? (
                  <span className="flex items-center gap-1 text-muted-foreground">
                    Closes:{' '}
                    {issueNums.map((n, i) => (
                      <a
                        key={n}
                        href={`https://github.com/${op.repo}/issues/${n}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-gold"
                        title={issueTitles[i]}
                      >
                        #{n}
                      </a>
                    ))}
                  </span>
                ) : null}
                <Badge
                  variant="outline"
                  className={`ml-auto text-[0.6rem] border-border ${
                    op.status === 'COMPLETED' ? 'status-completed' : op.status === 'FAILED' ? 'status-failed' : 'status-running'
                  }`}
                >
                  {op.status}
                </Badge>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {op && (
              <PRActions
                repo={pr.repoName}
                pullNumber={pr.number}
                prUrl={pr.html_url}
              />
            )}
            <a
              href={pr.html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20 transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              Review
            </a>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
