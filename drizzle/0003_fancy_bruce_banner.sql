PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_pipeline_nodes` (
	`row_id` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`pipeline_id` text NOT NULL,
	`type` text NOT NULL,
	`label` text NOT NULL,
	`judge_prompt` text,
	`scoring_criteria` text,
	`deepeval_config` text,
	`position_x` real DEFAULT 0 NOT NULL,
	`position_y` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`pipeline_id`) REFERENCES `pipelines`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_pipeline_nodes`("row_id", "id", "pipeline_id", "type", "label", "judge_prompt", "scoring_criteria", "deepeval_config", "position_x", "position_y") SELECT "id" || '_' || "pipeline_id", "id", "pipeline_id", "type", "label", "judge_prompt", "scoring_criteria", "deepeval_config", "position_x", "position_y" FROM `pipeline_nodes`;--> statement-breakpoint
DROP TABLE `pipeline_nodes`;--> statement-breakpoint
ALTER TABLE `__new_pipeline_nodes` RENAME TO `pipeline_nodes`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
