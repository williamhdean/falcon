import { Topbar } from '@/components/nav/topbar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { GitFork, Activity, GitPullRequest, Rocket } from 'lucide-react'
import Link from 'next/link'
import { HQHealth } from './hq-health'
import { CoolifyStatus } from './coolify-status'
import { DbHealth } from './db-health'
import { AgentFieldHealth } from './agentfield-health'

export default function MissionHQ() {
  return (
    <>
      <Topbar title="Mission HQ" description="no-limitz.io operations overview" />
      <div className="p-6 space-y-6">
        {/* Quick stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            href="/repos"
            icon={<GitFork className="h-4 w-4 text-gold" />}
            label="Repositories"
            sublabel="View fleet"
          />
          <StatCard
            href="/ops"
            icon={<Activity className="h-4 w-4 text-gold" />}
            label="Active Ops"
            sublabel="Mission control"
          />
          <StatCard
            href="/prs"
            icon={<GitPullRequest className="h-4 w-4 text-gold" />}
            label="PRs to Review"
            sublabel="Landing zone"
          />
          <StatCard
            href="/launch"
            icon={<Rocket className="h-4 w-4 text-gold" />}
            label="Launch Op"
            sublabel="Deploy SWE-AF"
            highlight
          />
        </div>

        {/* API health */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <HQHealth />
          <AgentFieldHealth />
          <CoolifyStatus />
          <DbHealth />
        </div>

        {/* Recent executions placeholder */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Recent Operations
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No operations launched yet.{' '}
              <Link href="/launch" className="text-gold hover:underline">
                Launch your first op →
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function StatCard({
  href,
  icon,
  label,
  sublabel,
  highlight,
}: {
  href: string
  icon: React.ReactNode
  label: string
  sublabel: string
  highlight?: boolean
}) {
  return (
    <Link href={href}>
      <Card
        className={`transition-colors hover:bg-card/80 cursor-pointer ${
          highlight ? 'border-gold/40 bg-gold/5' : ''
        }`}
      >
        <CardContent className="pt-5 pb-4">
          <div className="flex items-center justify-between mb-2">
            {icon}
          </div>
          <p className="text-base font-semibold text-foreground">{label}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{sublabel}</p>
        </CardContent>
      </Card>
    </Link>
  )
}
