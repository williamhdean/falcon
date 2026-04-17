import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const executions = sqliteTable('executions', {
  // AgentField execution_id returned from async launch
  id: text('id').primaryKey(),
  repo: text('repo').notNull(),           // e.g. "no-limitz/my-repo"
  goal: text('goal').notNull(),
  additionalContext: text('additional_context'),
  issueNumber: integer('issue_number'),   // linked GitHub issue if launched from one
  issueTitle: text('issue_title'),

  // SWE-AF config snapshot at launch time
  runtime: text('runtime').notNull().default('claude_code'),
  modelPlanning: text('model_planning').notNull().default('opus'),
  modelDefault: text('model_default').notNull().default('sonnet'),
  modelCoder: text('model_coder').notNull().default('sonnet'),
  enableReplanning: integer('enable_replanning').notNull().default(1),       // 0 | 1
  enableGithubPr: integer('enable_github_pr').notNull().default(1),          // 0 | 1
  enableIntegrationTests: integer('enable_integration_tests').notNull().default(0), // 0 | 1

  // Lifecycle
  status: text('status').notNull().default('PENDING'),
  // PENDING | RUNNING | PLANNING | EXECUTING | VERIFYING | COMPLETED | FAILED

  // Latest polled state from AgentField
  dagState: text('dag_state'),            // JSON blob of DAGState
  prUrl: text('pr_url'),
  integrationBranch: text('integration_branch'),
  buildSummary: text('build_summary'),

  // Multi-issue tracking (JSON arrays e.g. [13,12,10] and ["Fix auth","Add dashboard"])
  issueNumbers: text('issue_numbers'),    // JSON number[]
  issueTitles: text('issue_titles'),      // JSON string[]
  issuesClosed: integer('issues_closed').notNull().default(0), // 0 | 1

  // Who launched it (Clerk user ID)
  launchedBy: text('launched_by').notNull(),
  launchedByName: text('launched_by_name'),

  // Notifications
  notified: integer('notified').notNull().default(0), // 0 | 1

  // Timestamps (unix ms)
  launchedAt: integer('launched_at').notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export type Execution = typeof executions.$inferSelect
export type NewExecution = typeof executions.$inferInsert

// Generic GitHub data cache — keyed by arbitrary string (e.g. 'prs:no-limitz', 'issues:no-limitz/repo')
export const githubCache = sqliteTable('github_cache', {
  key: text('key').primaryKey(),
  data: text('data').notNull(),
  syncedAt: integer('synced_at').notNull().default(sql`(unixepoch() * 1000)`),
})

// Cached GitHub repo list — single row per org, full data blob including PR + branch counts
export const repoCache = sqliteTable('repo_cache', {
  org: text('org').primaryKey(),
  data: text('data').notNull(),  // JSON: CachedRepo[]
  syncedAt: integer('synced_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export type RepoCacheRow = typeof repoCache.$inferSelect

export const repoAnalyses = sqliteTable('repo_analyses', {
  repo: text('repo').primaryKey(),           // e.g. "no-limitz/my-repo"
  content: text('content').notNull(),        // full CLAUDE.md markdown
  summary: text('summary'),                  // 1-2 sentence summary for display
  analyzedAt: integer('analyzed_at').notNull().default(sql`(unixepoch() * 1000)`),
  analyzedBy: text('analyzed_by').notNull(),
})

export type RepoAnalysis = typeof repoAnalyses.$inferSelect

export const checkpoints = sqliteTable('checkpoints', {
  id: text('id').primaryKey(),
  executionId: text('execution_id').notNull(),
  step: text('step').notNull().default('UNKNOWN'),
  status: text('status').notNull().default('ACTIVE'),

  repoPath: text('repo_path'),
  buildId: text('build_id'),
  integrationBranch: text('integration_branch'),
  initialCommitSha: text('initial_commit_sha'),
  artifactsDir: text('artifacts_dir'),

  currentLevel: integer('current_level'),
  completedCount: integer('completed_count'),
  totalCount: integer('total_count'),

  metadata: text('metadata'),

  createdAt: integer('created_at').notNull().default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at').notNull().default(sql`(unixepoch() * 1000)`),
})

export type Checkpoint = typeof checkpoints.$inferSelect
export type NewCheckpoint = typeof checkpoints.$inferInsert
