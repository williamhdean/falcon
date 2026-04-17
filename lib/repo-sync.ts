import { db } from './db'
import { repoCache } from './db/schema'
import { listOrgRepos, listOrgPRs, getRepoBranchCount } from './github'
import { eq } from 'drizzle-orm'

const ORG = process.env.GITHUB_ORG ?? 'no-limitz'

export interface CachedRepo {
  id: number
  name: string
  description: string | null
  private: boolean
  open_issues_count: number
  pushed_at: string | null
  language: string | null
  prCount: number
  branchCount: number
}

export async function syncRepoCache(): Promise<CachedRepo[]> {
  const [repos, prs] = await Promise.all([listOrgRepos(), listOrgPRs()])

  const prCount: Record<string, number> = {}
  for (const pr of prs) prCount[pr.repoName] = (prCount[pr.repoName] ?? 0) + 1

  const branchResults = await Promise.allSettled(repos.map(r => getRepoBranchCount(r.name)))
  const branchCount: Record<string, number> = {}
  repos.forEach((r, i) => {
    branchCount[r.name] = branchResults[i].status === 'fulfilled' ? branchResults[i].value : 0
  })

  const data: CachedRepo[] = repos.map(r => ({
    id: r.id,
    name: r.name,
    description: r.description ?? null,
    private: r.private,
    open_issues_count: r.open_issues_count ?? 0,
    pushed_at: r.pushed_at ?? null,
    language: r.language ?? null,
    prCount: prCount[r.name] ?? 0,
    branchCount: branchCount[r.name] ?? 0,
  }))

  await db
    .insert(repoCache)
    .values({ org: ORG, data: JSON.stringify(data), syncedAt: Date.now() })
    .onConflictDoUpdate({ target: repoCache.org, set: { data: JSON.stringify(data), syncedAt: Date.now() } })

  return data
}

export async function getCachedRepos(): Promise<{ repos: CachedRepo[]; syncedAt: number } | null> {
  const row = await db.select().from(repoCache).where(eq(repoCache.org, ORG)).get()
  if (!row) return null
  return { repos: JSON.parse(row.data) as CachedRepo[], syncedAt: row.syncedAt }
}
