import { after } from 'next/server'
import { Topbar } from '@/components/nav/topbar'
import { db } from '@/lib/db'
import { repoAnalyses } from '@/lib/db/schema'
import { getCachedRepos, syncRepoCache, type CachedRepo } from '@/lib/repo-sync'
import { RepoGrid } from './repo-grid'

export const dynamic = 'force-dynamic'

export default async function ReposPage() {
  const [cached, analyses] = await Promise.all([
    getCachedRepos(),
    db.select().from(repoAnalyses),
  ])

  let repos: CachedRepo[]
  let syncedAt: number

  if (cached) {
    repos = cached.repos
    syncedAt = cached.syncedAt
    after(async () => { await syncRepoCache() })
  } else {
    repos = await syncRepoCache()
    // eslint-disable-next-line react-hooks/purity
    syncedAt = Date.now()
  }

  const analysisMap: Record<string, typeof analyses[0]> = {}
  for (const a of analyses) analysisMap[a.repo] = a

  return (
    <>
      <Topbar title="Fleet Registry" description={`${repos.length} repositories · no-limitz`} />
      <div className="p-6">
        <RepoGrid repos={repos} analysisMap={analysisMap} syncedAt={syncedAt} />
      </div>
    </>
  )
}
