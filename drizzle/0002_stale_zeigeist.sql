PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_evaluation_results` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`chat_id` text NOT NULL,
	`node_id` text NOT NULL,
	`score` real NOT NULL,
	`raw_score` text,
	`classification` text NOT NULL,
	`commentary` text,
	`next_node_id` text,
	`llm_latency_ms` integer,
	`prompt_tokens` integer,
	`completion_tokens` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `evaluation_runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_evaluation_results`("id", "run_id", "chat_id", "node_id", "score", "raw_score", "classification", "commentary", "next_node_id", "llm_latency_ms", "prompt_tokens", "completion_tokens", "created_at") SELECT "id", "run_id", "chat_id", "node_id", "score", "raw_score", "classification", "commentary", "next_node_id", "llm_latency_ms", "prompt_tokens", "completion_tokens", "created_at" FROM `evaluation_results`;--> statement-breakpoint
DROP TABLE `evaluation_results`;--> statement-breakpoint
ALTER TABLE `__new_evaluation_results` RENAME TO `evaluation_results`;--> statement-breakpoint
PRAGMA foreign_keys=ON;