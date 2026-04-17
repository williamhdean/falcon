import { after } from 'next/server'
import { Topbar } from '@/components/nav/topbar'
import { getCachedIssues, syncIssues } from '@/lib/github-cache'
import { IssueList } from './issue-list'
import { SyncButton } from '@/components/sync-button'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ repo: string }>
}

export default async function IssuesPage({ params }: Props) {
  const { repo } = await params
  const cached = await getCachedIssues(repo)

  let issues: Awaited<ReturnType<typeof syncIssues>>
  let syncedAt: number

  if (cached) {
    issues = cached.data
    syncedAt = cached.syncedAt
    after(async () => { await syncIssues(repo) })
  } else {
    issues = await syncIssues(repo)
    // eslint-disable-next-line react-hooks/purity
    syncedAt = Date.now()
  }

  return (
    <>
      <Topbar
        title={`no-limitz / ${repo}`}
        description={`${issues.length} open issues · click to select, then compose a combined task`}
      />
      <div className="p-6">
        <div className="flex justify-end mb-3">
          <SyncButton syncUrl={`/api/github/repos/${repo}/issues/sync`} syncedAt={syncedAt} />
        </div>
        <IssueList repo={repo} issues={issues} />
      </div>
    </>
  )
}
