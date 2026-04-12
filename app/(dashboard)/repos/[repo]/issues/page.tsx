import { Topbar } from '@/components/nav/topbar'
import { listRepoIssues } from '@/lib/github'
import { IssueList } from './issue-list'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ repo: string }>
}

export default async function IssuesPage({ params }: Props) {
  const { repo } = await params
  const issues = await listRepoIssues(repo, 'open')

  return (
    <>
      <Topbar
        title={`no-limitz / ${repo}`}
        description={`${issues.length} open issues · click to select, then compose a combined task`}
      />
      <div className="p-6">
        <IssueList repo={repo} issues={issues} />
      </div>
    </>
  )
}
