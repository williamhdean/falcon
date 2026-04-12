PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_executions` (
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
	`launched_by` text NOT NULL,
	`launched_by_name` text,
	`notified` integer DEFAULT 0 NOT NULL,
	`launched_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_executions`("id", "repo", "goal", "additional_context", "issue_number", "issue_title", "runtime", "model_planning", "model_default", "model_coder", "enable_replanning", "enable_github_pr", "enable_integration_tests", "status", "dag_state", "pr_url", "integration_branch", "build_summary", "launched_by", "launched_by_name", "notified", "launched_at", "updated_at") SELECT "id", "repo", "goal", "additional_context", "issue_number", "issue_title", "runtime", "model_planning", "model_default", "model_coder", "enable_replanning", "enable_github_pr", "enable_integration_tests", "status", "dag_state", "pr_url", "integration_branch", "build_summary", "launched_by", "launched_by_name", "notified", "launched_at", "updated_at" FROM `executions`;--> statement-breakpoint
DROP TABLE `executions`;--> statement-breakpoint
ALTER TABLE `__new_executions` RENAME TO `executions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;