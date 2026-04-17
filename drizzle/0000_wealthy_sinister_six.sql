CREATE TABLE `checkpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`execution_id` text NOT NULL,
	`step` text DEFAULT 'UNKNOWN' NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`repo_path` text,
	`build_id` text,
	`integration_branch` text,
	`initial_commit_sha` text,
	`artifacts_dir` text,
	`current_level` integer,
	`completed_count` integer,
	`total_count` integer,
	`metadata` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `executions` (
	`id` text PRIMARY KEY NOT NULL,
	`repo` text NOT NULL,
	`goal` text NOT NULL,
	`additional_context` text,
	`issue_number` integer,
	`issue_title` text,
	`runtime` text DEFAULT 'claude_code' NOT NULL,
	`model_planning` text DEFAULT 'opus' NOT NULL,
	`model_default` text DEFAULT 'sonnet' NOT NULL,
	`model_coder` text DEFAULT 'sonnet' NOT NULL,
	`enable_replanning` integer DEFAULT 1 NOT NULL,
	`enable_github_pr` integer DEFAULT 1 NOT NULL,
	`enable_integration_tests` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`dag_state` text,
	`pr_url` text,
	`integration_branch` text,
	`build_summary` text,
	`issue_numbers` text,
	`issue_titles` text,
	`issues_closed` integer DEFAULT 0 NOT NULL,
	`launched_by` text NOT NULL,
	`launched_by_name` text,
	`notified` integer DEFAULT 0 NOT NULL,
	`launched_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `github_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `repo_analyses` (
	`repo` text PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`summary` text,
	`analyzed_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`analyzed_by` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `repo_cache` (
	`org` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
