import { db } from './db'
import { githubCache } from './db/schema'
import { listOrgPRs, listRepoIssues, type PRWithRepo } from './github'
import { eq } from 'drizzle-orm'

const ORG = process.env.GITHUB_ORG ?? 'no-limitz'

type IssueItem = Awaited<ReturnType<typeof listRepoIssues>>[number]

// ─── Generic get/set ──────────────────────────────────────────────────────────

async function getCached<T>(key: string): Promise<{ data: T; syncedAt: number } | null> {
  try {
    const row = await db.select().from(githubCache).where(eq(githubCache.key, key)).get()
    if (!row) return null
    return { data: JSON.parse(row.data) as T, syncedAt: row.syncedAt }
  } catch {
    // Table may not exist yet (first boot before instrumentation runs)
    return null
  }
}

async function setCached<T>(key: string, data: T): Promise<void> {
  try {
    const now = Date.now()
    await db
      .insert(githubCache)
      .values({ key, data: JSON.stringify(data), syncedAt: now })
      .onConflictDoUpdate({ target: githubCache.key, set: { data: JSON.stringify(data), syncedAt: now } })
  } catch {
    // Table may not exist yet — silently skip caching, data will be returned from live fetch
  }
}

// ─── PRs ──────────────────────────────────────────────────────────────────────

const PRS_KEY = `prs:${ORG}`

export async function getCachedPRs(): Promise<{ data: PRWithRepo[]; syncedAt: number } | null> {
  return getCached<PRWithRepo[]>(PRS_KEY)
}

export async function syncPRs(): Promise<PRWithRepo[]> {
  const prs = await listOrgPRs('open')
  await setCached(PRS_KEY, prs)
  return prs
}

// ─── Issues ───────────────────────────────────────────────────────────────────

function issuesKey(repo: string) { return `issues:${ORG}/${repo}` }

export async function getCachedIssues(repo: string): Promise<{ data: IssueItem[]; syncedAt: number } | null> {
  return getCached<IssueItem[]>(issuesKey(repo))
}

export async function syncIssues(repo: string): Promise<IssueItem[]> {
  const issues = await listRepoIssues(repo, 'open')
  await setCached(issuesKey(repo), issues)
  return issues
}
