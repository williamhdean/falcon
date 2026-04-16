ALTER TABLE `executions` ADD `enable_replanning` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `executions` ADD `enable_github_pr` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `executions` ADD `enable_integration_tests` integer DEFAULT 0 NOT NULL;