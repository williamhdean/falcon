import { Octokit } from 'octokit'

// Singleton – server-side only
let _octokit: Octokit | null = null

function getOctokit() {
  if (!_octokit) {
    _octokit = new Octokit({ auth: process.env.GITHUB_TOKEN })
  }
  return _octokit
}

const ORG = process.env.GITHUB_ORG ?? 'no-limitz'

export async function listOrgRepos() {
  const octokit = getOctokit()
  const repos = await octokit.paginate(octokit.rest.repos.listForOrg, {
    org: ORG,
    sort: 'pushed',
    per_page: 100,
  })
  return repos
}

export async function listRepoIssues(repo: string, state: 'open' | 'closed' | 'all' = 'open') {
  const octokit = getOctokit()
  const issues = await octokit.paginate(octokit.rest.issues.listForRepo, {
    owner: ORG,
    repo,
    state,
    per_page: 100,
  })
  // GitHub returns PRs in issues endpoint — filter them out
  return issues.filter((i) => !i.pull_request)
}

export async function getIssue(repo: string, issueNumber: number) {
  const octokit = getOctokit()
  const { data } = await octokit.rest.issues.get({
    owner: ORG,
    repo,
    issue_number: issueNumber,
  })
  return data
}

export async function listRepoPRs(repo: string, state: 'open' | 'closed' | 'all' = 'open') {
  const octokit = getOctokit()
  const prs = await octokit.paginate(octokit.rest.pulls.list, {
    owner: ORG,
    repo,
    state,
    per_page: 100,
  })
  return prs
}

export type PRWithRepo = Awaited<ReturnType<typeof listRepoPRs>>[number] & { repoName: string }

export async function listOrgPRs(state: 'open' | 'closed' | 'all' = 'open'): Promise<PRWithRepo[]> {
  const repos = await listOrgRepos()
  const results = await Promise.allSettled(
    repos.map((r) =>
      listRepoPRs(r.name, state).then((prs): PRWithRepo[] =>
        prs.map((pr) => ({ ...pr, repoName: r.name }))
      )
    )
  )
  return results
    .filter((r): r is PromiseFulfilledResult<PRWithRepo[]> => r.status === 'fulfilled')
    .flatMap((r) => r.value)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
}

export async function getRepoBranchCount(repo: string): Promise<number> {
  const octokit = getOctokit()
  const branches = await octokit.paginate(octokit.rest.repos.listBranches, {
    owner: ORG,
    repo,
    per_page: 100,
  })
  return branches.length
}

export async function getRepoContext(repo: string) {
  const octokit = getOctokit()

  const [repoData, languages, commits, issues, tree] = await Promise.allSettled([
    octokit.rest.repos.get({ owner: ORG, repo }),
    octokit.rest.repos.listLanguages({ owner: ORG, repo }),
    octokit.rest.repos.listCommits({ owner: ORG, repo, per_page: 10 }),
    octokit.rest.issues.listForRepo({ owner: ORG, repo, state: 'open', per_page: 20 }),
    octokit.rest.git.getTree({ owner: ORG, repo, tree_sha: 'HEAD', recursive: 'true' }),
  ])

  // Fetch key files (README, package.json, pyproject.toml, CLAUDE.md)
  const KEY_FILES = ['README.md', 'package.json', 'pyproject.toml', 'CLAUDE.md', '.claude/CLAUDE.md', 'Makefile', 'docker-compose.yml']
  const fileResults = await Promise.allSettled(
    KEY_FILES.map((path) =>
      octokit.rest.repos.getContent({ owner: ORG, repo, path }).then((r) => {
        const data = r.data as { type?: string; content?: string; encoding?: string }
        if (data.type === 'file' && data.content && data.encoding === 'base64') {
          return { path, content: Buffer.from(data.content, 'base64').toString('utf8').slice(0, 3000) }
        }
        return null
      }).catch(() => null)
    )
  )

  const files = fileResults
    .filter((r): r is PromiseFulfilledResult<{ path: string; content: string } | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((f): f is { path: string; content: string } => f !== null)

  const treeItems = tree.status === 'fulfilled'
    ? (tree.value.data.tree ?? [])
        .filter((f) => f.type === 'blob')
        .map((f) => f.path)
        .filter((p): p is string => !!p)
        .slice(0, 200)
    : []

  return {
    repo: repoData.status === 'fulfilled' ? repoData.value.data : null,
    languages: languages.status === 'fulfilled' ? languages.value.data : {},
    commits: commits.status === 'fulfilled'
      ? commits.value.data.map((c) => ({
          sha: c.sha.slice(0, 7),
          message: c.commit.message.split('\n')[0],
          date: c.commit.author?.date,
          author: c.commit.author?.name,
        }))
      : [],
    issues: issues.status === 'fulfilled'
      ? issues.value.data
          .filter((i) => !i.pull_request)
          .map((i) => ({ number: i.number, title: i.title, body: (i.body ?? '').slice(0, 300) }))
      : [],
    files,
    tree: treeItems,
  }
}

export async function upsertRepoFile(repo: string, path: string, content: string, message: string) {
  const octokit = getOctokit()
  // Get existing SHA if file exists
  let sha: string | undefined
  try {
    const existing = await octokit.rest.repos.getContent({ owner: ORG, repo, path })
    const data = existing.data as { sha?: string }
    sha = data.sha
  } catch { /* new file */ }

  await octokit.rest.repos.createOrUpdateFileContents({
    owner: ORG,
    repo,
    path,
    message,
    content: Buffer.from(content).toString('base64'),
    ...(sha ? { sha } : {}),
  })
}

export async function commentOnIssue(repo: string, issueNumber: number, body: string) {
  const octokit = getOctokit()
  const { data } = await octokit.rest.issues.createComment({
    owner: ORG,
    repo,
    issue_number: issueNumber,
    body,
  })
  return data
}

export async function closeIssue(repo: string, issueNumber: number) {
  const octokit = getOctokit()
  const { data } = await octokit.rest.issues.update({
    owner: ORG,
    repo,
    issue_number: issueNumber,
    state: 'closed',
    state_reason: 'completed',
  })
  return data
}

export async function approvePR(repo: string, pullNumber: number) {
  const octokit = getOctokit()
  const { data } = await octokit.rest.pulls.createReview({
    owner: ORG,
    repo,
    pull_number: pullNumber,
    event: 'APPROVE',
  })
  return data
}

export async function mergePR(repo: string, pullNumber: number) {
  const octokit = getOctokit()
  const { data } = await octokit.rest.pulls.merge({
    owner: ORG,
    repo,
    pull_number: pullNumber,
    merge_method: 'squash',
  })
  return data
}
