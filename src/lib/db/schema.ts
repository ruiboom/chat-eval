import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

// ============================================================
// PROJECTS
// ============================================================
export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  goodThreshold: real("good_threshold").notNull().default(0.7),
  neutralThreshold: real("neutral_threshold").notNull().default(0.4),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const projectsRelations = relations(projects, ({ many }) => ({
  batches: many(batches),
  pipelines: many(pipelines),
  evaluationRuns: many(evaluationRuns),
}));

// ============================================================
// BATCHES
// ============================================================
export const batches = sqliteTable("batches", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  source: text("source").notNull(), // "csv_upload" | "manual_paste"
  chatCount: integer("chat_count").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const batchesRelations = relations(batches, ({ one, many }) => ({
  project: one(projects, {
    fields: [batches.projectId],
    references: [projects.id],
  }),
  chats: many(chats),
  evaluationRuns: many(evaluationRuns),
}));

// ============================================================
// CHATS
// ============================================================
export const chats = sqliteTable("chats", {
  id: text("id").primaryKey(),
  batchId: text("batch_id")
    .notNull()
    .references(() => batches.id, { onDelete: "cascade" }),
  externalId: text("external_id"),
  messages: text("messages").notNull(), // JSON: Array<{ role, content }>
  metadata: text("metadata"), // JSON: arbitrary key-value
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const chatsRelations = relations(chats, ({ one, many }) => ({
  batch: one(batches, {
    fields: [chats.batchId],
    references: [batches.id],
  }),
  evaluationResults: many(evaluationResults),
}));

// ============================================================
// PIPELINES
// ============================================================
export const pipelines = sqliteTable("pipelines", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  definition: text("definition").notNull(), // JSON: PipelineDefinition
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const pipelinesRelations = relations(pipelines, ({ one, many }) => ({
  project: one(projects, {
    fields: [pipelines.projectId],
    references: [projects.id],
  }),
  nodes: many(pipelineNodes),
  evaluationRuns: many(evaluationRuns),
}));

// ============================================================
// PIPELINE NODES (denormalized for efficient result queries)
// ============================================================
export const pipelineNodes = sqliteTable("pipeline_nodes", {
  rowId: text("row_id").primaryKey(), // Generated unique row ID
  id: text("id").notNull(), // Node ID from the pipeline definition (unique within a pipeline)
  pipelineId: text("pipeline_id")
    .notNull()
    .references(() => pipelines.id, { onDelete: "cascade" }),
  type: text("type").notNull(), // "start" | "judge" | "classify" | "end" | "deepeval"
  label: text("label").notNull(),
  judgePrompt: text("judge_prompt"),
  scoringCriteria: text("scoring_criteria"), // JSON: ScoringCriteria
  deepevalConfig: text("deepeval_config"), // JSON: DeepEvalNode data
  positionX: real("position_x").notNull().default(0),
  positionY: real("position_y").notNull().default(0),
});

export const pipelineNodesRelations = relations(
  pipelineNodes,
  ({ one, many }) => ({
    pipeline: one(pipelines, {
      fields: [pipelineNodes.pipelineId],
      references: [pipelines.id],
    }),
    evaluationResults: many(evaluationResults),
  })
);

// ============================================================
// EVALUATION RUNS
// ============================================================
export const evaluationRuns = sqliteTable("evaluation_runs", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  batchId: text("batch_id")
    .notNull()
    .references(() => batches.id, { onDelete: "cascade" }),
  pipelineId: text("pipeline_id")
    .notNull()
    .references(() => pipelines.id, { onDelete: "cascade" }),
  status: text("status").notNull(), // "pending" | "running" | "completed" | "failed" | "cancelled"
  totalChats: integer("total_chats").notNull().default(0),
  processedChats: integer("processed_chats").notNull().default(0),
  summary: text("summary"), // JSON: { good, neutral, poor }
  startedAt: integer("started_at", { mode: "timestamp" }),
  completedAt: integer("completed_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  errorMessage: text("error_message"),
});

export const evaluationRunsRelations = relations(
  evaluationRuns,
  ({ one, many }) => ({
    project: one(projects, {
      fields: [evaluationRuns.projectId],
      references: [projects.id],
    }),
    batch: one(batches, {
      fields: [evaluationRuns.batchId],
      references: [batches.id],
    }),
    pipeline: one(pipelines, {
      fields: [evaluationRuns.pipelineId],
      references: [pipelines.id],
    }),
    results: many(evaluationResults),
  })
);

// ============================================================
// EVALUATION RESULTS
// ============================================================
export const evaluationResults = sqliteTable("evaluation_results", {
  id: text("id").primaryKey(),
  runId: text("run_id")
    .notNull()
    .references(() => evaluationRuns.id, { onDelete: "cascade" }),
  chatId: text("chat_id")
    .notNull()
    .references(() => chats.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(),
  score: real("score").notNull(), // 0.0 to 1.0 normalized
  rawScore: text("raw_score"),
  classification: text("classification").notNull(), // "good" | "neutral" | "poor"
  commentary: text("commentary"),
  nextNodeId: text("next_node_id"),
  llmLatencyMs: integer("llm_latency_ms"),
  promptTokens: integer("prompt_tokens"),
  completionTokens: integer("completion_tokens"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
});

export const evaluationResultsRelations = relations(
  evaluationResults,
  ({ one }) => ({
    run: one(evaluationRuns, {
      fields: [evaluationResults.runId],
      references: [evaluationRuns.id],
    }),
    chat: one(chats, {
      fields: [evaluationResults.chatId],
      references: [chats.id],
    }),
    node: one(pipelineNodes, {
      fields: [evaluationResults.nodeId],
      references: [pipelineNodes.id],
    }),
  })
);
