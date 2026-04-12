import { Topbar } from '@/components/nav/topbar'
import { listOrgPRs, PRWithRepo } from '@/lib/github'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { GitPullRequest, ExternalLink, Rocket } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function PRsPage() {
  const allPRs = await listOrgPRs('open')

  // Prioritise SWE-AF branches
  const sweafPRs = allPRs.filter((pr) => pr.head?.ref?.startsWith('swe-af/'))
  const otherPRs = allPRs.filter((pr) => !pr.head?.ref?.startsWith('swe-af/'))

  return (
    <>
      <Topbar title="Landing Zone" description="Open pull requests across no-limitz" />
      <div className="p-6 space-y-6">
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
              {sweafPRs.map((pr) => <PRCard key={pr.id} pr={pr} highlight />)}
            </div>
          </section>
        )}

        {otherPRs.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
              Other PRs · {otherPRs.length}
            </h2>
            <div className="space-y-2">
              {otherPRs.map((pr) => <PRCard key={pr.id} pr={pr} />)}
            </div>
          </section>
        )}
      </div>
    </>
  )
}

function PRCard({ pr, highlight }: { pr: PRWithRepo; highlight?: boolean }) {
  return (
    <Card className={`transition-colors ${highlight ? 'border-gold/20 bg-gold/5' : ''}`}>
      <CardContent className="py-3 px-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <GitPullRequest className={`h-3.5 w-3.5 shrink-0 ${highlight ? 'text-gold' : 'text-muted-foreground'}`} />
              <span className="text-sm font-medium text-foreground truncate">{pr.title}</span>
              <span className="text-xs text-muted-foreground shrink-0">#{pr.number}</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="font-mono">{pr.repoName}</span>
              <span>{pr.head?.ref}</span>
              <span>→ {pr.base?.ref}</span>
              {pr.user?.login && <span>by {pr.user.login}</span>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={pr.html_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium bg-gold/10 text-gold border border-gold/30 hover:bg-gold/20 transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
              Review on GitHub
            </a>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
