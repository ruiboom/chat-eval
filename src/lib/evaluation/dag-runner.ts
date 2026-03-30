import { db } from "@/lib/db";
import { evaluationRuns, evaluationResults, chats } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getProvider } from "@/lib/llm/provider";
import { buildJudgePrompt, buildSystemPrompt } from "./prompt-builder";
import { normalizeScore } from "./score-parser";
import { classify, type ClassificationThresholds } from "./classifier";
import { generateId } from "@/lib/utils/id";
import type {
  PipelineDefinition,
  EdgeCondition,
  DeepEvalNode,
} from "@/types/pipeline";
import type { ChatMessage } from "@/types/chat";
import { executeDeepEval } from "./deepeval-runner";

type AdjacencyEntry = { target: string; condition?: EdgeCondition };
type AdjacencyMap = Map<string, AdjacencyEntry[]>;

// Global run progress tracking for SSE
const runProgress = new Map<
  string,
  { processed: number; total: number; status: string; error?: string }
>();

export function getRunProgress(runId: string) {
  return runProgress.get(runId) || null;
}

function buildAdjacencyMap(def: PipelineDefinition): AdjacencyMap {
  const map: AdjacencyMap = new Map();
  for (const edge of def.edges) {
    if (!map.has(edge.source)) map.set(edge.source, []);
    map.get(edge.source)!.push({
      target: edge.target,
      condition: edge.condition,
    });
  }
  return map;
}

function getNextNodeId(
  sourceNodeId: string,
  score: number | null,
  adjacencyMap: AdjacencyMap
): string | null {
  const outgoing = adjacencyMap.get(sourceNodeId) || [];
  if (outgoing.length === 0) return null;

  // Start / classify nodes: take the first (unconditional) edge
  if (score === null) return outgoing[0].target;

  // Evaluate conditions; fall back to default
  for (const entry of outgoing) {
    if (!entry.condition || entry.condition.operator === "default") continue;
    if (evaluateCondition(entry.condition, score)) return entry.target;
  }

  // Default fallback
  const defaultEntry = outgoing.find(
    (e) => !e.condition || e.condition.operator === "default"
  );
  return defaultEntry?.target ?? null;
}

function evaluateCondition(condition: EdgeCondition, score: number): boolean {
  switch (condition.operator) {
    case ">=":
      return score >= (condition.value ?? 0);
    case ">":
      return score > (condition.value ?? 0);
    case "<=":
      return score <= (condition.value ?? 0);
    case "<":
      return score < (condition.value ?? 0);
    case "between":
      return (
        score >= (condition.value ?? 0) && score <= (condition.valueTo ?? 1)
      );
    default:
      return false;
  }
}

class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }
    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release(): void {
    if (this.waiting.length > 0) {
      const next = this.waiting.shift()!;
      next();
    } else {
      this.permits++;
    }
  }
}

async function processChat(
  runId: string,
  chat: { id: string; messages: string; metadata: string | null },
  definition: PipelineDefinition,
  adjacencyMap: AdjacencyMap,
  thresholds: ClassificationThresholds
) {
  const llm = getProvider();
  const startNode = definition.nodes.find((n) => n.type === "start");
  if (!startNode) throw new Error("No start node");

  let currentNodeId: string | null = getNextNodeId(
    startNode.id,
    null,
    adjacencyMap
  );

  const messages: ChatMessage[] = JSON.parse(chat.messages);
  const transcript = messages
    .map((m) => `[${m.role.toUpperCase()}]: ${m.content}`)
    .join("\n\n");

  // Track the last classification assigned as we traverse
  let lastClassification: string | null = null;

  while (currentNodeId) {
    const currentNode = definition.nodes.find((n) => n.id === currentNodeId);
    if (!currentNode) break;

    if (currentNode.type === "end") {
      // Terminal node — record final result using the last classification
      await db.insert(evaluationResults).values({
        id: generateId(),
        runId,
        chatId: chat.id,
        nodeId: currentNode.id,
        score: 0,
        classification: lastClassification || "neutral",
        commentary: `Pipeline complete. Final classification: ${lastClassification || "neutral"}`,
        nextNodeId: null,
        createdAt: new Date(),
      });
      break;
    }

    if (currentNode.type === "classify") {
      // Classify node — record the classification and pass through
      const classification = currentNode.data.classification;
      lastClassification = classification;
      const nextNodeId = getNextNodeId(currentNodeId, null, adjacencyMap);

      await db.insert(evaluationResults).values({
        id: generateId(),
        runId,
        chatId: chat.id,
        nodeId: currentNode.id,
        score: 0,
        classification,
        commentary: `Classified as: ${classification}`,
        nextNodeId,
        createdAt: new Date(),
      });

      currentNodeId = nextNodeId;
      continue;
    }

    if (currentNode.type === "judge") {
      const prompt = buildJudgePrompt(
        currentNode.data,
        transcript,
        chat.metadata
      );
      const systemPrompt = buildSystemPrompt(
        currentNode.data.scoringCriteria
      );

      const response = await llm.judge({
        systemPrompt,
        userMessage: prompt,
        temperature: currentNode.data.temperature ?? 0.0,
        maxTokens: currentNode.data.maxTokens ?? 1024,
      });

      const normalized = normalizeScore(
        response.score,
        currentNode.data.scoringCriteria.scaleMin,
        currentNode.data.scoringCriteria.scaleMax
      );

      const classification = classify(normalized, thresholds);
      const nextNodeId = getNextNodeId(
        currentNodeId,
        normalized,
        adjacencyMap
      );

      await db.insert(evaluationResults).values({
        id: generateId(),
        runId,
        chatId: chat.id,
        nodeId: currentNode.id,
        score: normalized,
        rawScore: response.rawScore,
        classification,
        commentary: response.commentary,
        nextNodeId,
        llmLatencyMs: response.latencyMs,
        promptTokens: response.usage.promptTokens,
        completionTokens: response.usage.completionTokens,
        createdAt: new Date(),
      });

      currentNodeId = nextNodeId;
      continue;
    }

    if (currentNode.type === "deepeval") {
      const deepEvalNode = currentNode as DeepEvalNode;
      const metadata = chat.metadata ? JSON.parse(chat.metadata) : {};

      const result = await executeDeepEval(
        deepEvalNode.data,
        messages,
        metadata
      );

      const classification = classify(result.aggregatedScore, thresholds);
      const nextNodeId = getNextNodeId(
        currentNodeId!,
        result.aggregatedScore,
        adjacencyMap
      );

      // Store per-metric breakdown in commentary as JSON
      const commentary = JSON.stringify({
        aggregation: deepEvalNode.data.aggregation,
        metrics: result.metricResults,
      });

      await db.insert(evaluationResults).values({
        id: generateId(),
        runId,
        chatId: chat.id,
        nodeId: currentNode.id,
        score: result.aggregatedScore,
        rawScore: result.metricResults
          .map((m) => `${m.metric}:${m.score.toFixed(3)}`)
          .join(", "),
        classification,
        commentary,
        nextNodeId,
        llmLatencyMs: result.latencyMs,
        createdAt: new Date(),
      });

      currentNodeId = nextNodeId;
      continue;
    }

    // Unknown node type — skip to avoid infinite loop
    console.warn(`dag-runner: unknown node type "${currentNode.type}", skipping`);
    currentNodeId = getNextNodeId(currentNodeId!, null, adjacencyMap);
  }
}

export async function executeEvaluationRun(
  runId: string,
  definition: PipelineDefinition,
  thresholds: ClassificationThresholds
): Promise<void> {
  const run = await db
    .select()
    .from(evaluationRuns)
    .where(eq(evaluationRuns.id, runId))
    .limit(1);
  if (run.length === 0) throw new Error("Run not found");

  const batchChats = await db
    .select()
    .from(chats)
    .where(eq(chats.batchId, run[0].batchId));

  const totalChats = batchChats.length;

  // Update to running
  await db
    .update(evaluationRuns)
    .set({
      status: "running",
      totalChats,
      startedAt: new Date(),
    })
    .where(eq(evaluationRuns.id, runId));

  runProgress.set(runId, { processed: 0, total: totalChats, status: "running" });

  const adjacencyMap = buildAdjacencyMap(definition);
  // Keep concurrency low for DeepEval pipelines — each chat spawns a Python
  // subprocess that makes LLM API calls, so high concurrency causes rate
  // limiting and timeouts.
  const hasDeepEval = definition.nodes.some((n) => n.type === "deepeval");
  const semaphore = new Semaphore(hasDeepEval ? 2 : 5);
  let processedCount = 0;

  try {
    const results = await Promise.allSettled(
      batchChats.map(async (chat) => {
        await semaphore.acquire();
        try {
          await processChat(
            runId,
            chat,
            definition,
            adjacencyMap,
            thresholds
          );
          processedCount++;
          await db
            .update(evaluationRuns)
            .set({ processedChats: processedCount })
            .where(eq(evaluationRuns.id, runId));
          runProgress.set(runId, {
            processed: processedCount,
            total: totalChats,
            status: "running",
          });
        } finally {
          semaphore.release();
        }
      })
    );

    // Check for failures
    const failures = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );
    if (failures.length > 0) {
      // Log actual error details for debugging
      const firstError = failures[0]?.reason;
      const errorDetail = firstError instanceof Error
        ? firstError.message
        : String(firstError);
      console.error(
        `dag-runner: ${failures.length}/${totalChats} chats failed. First error:`,
        errorDetail
      );
      const errMsg = `${failures.length}/${totalChats} chats failed: ${errorDetail.slice(0, 200)}`;

      // Still compute summary for chats that succeeded
      const partialResults = await db
        .select()
        .from(evaluationResults)
        .where(eq(evaluationResults.runId, runId));

      const endResults = partialResults.filter((r) => r.nextNodeId === null);
      const summary = {
        good: endResults.filter((r) => r.classification === "good").length,
        neutral: endResults.filter((r) => r.classification === "neutral").length,
        poor: endResults.filter((r) => r.classification === "poor").length,
      };

      await db
        .update(evaluationRuns)
        .set({
          status: failures.length === totalChats ? "failed" : "completed",
          errorMessage: errMsg,
          summary: JSON.stringify(summary),
          completedAt: new Date(),
        })
        .where(eq(evaluationRuns.id, runId));
      runProgress.set(runId, {
        processed: processedCount,
        total: totalChats,
        status: "completed",
        error: errMsg,
      });
      return;
    }

    // Compute summary — use terminal results (end nodes, where nextNodeId is null)
    const allResults = await db
      .select()
      .from(evaluationResults)
      .where(eq(evaluationResults.runId, runId));

    const endResults = allResults.filter((r) => r.nextNodeId === null);
    const summary = {
      good: endResults.filter((r) => r.classification === "good").length,
      neutral: endResults.filter((r) => r.classification === "neutral").length,
      poor: endResults.filter((r) => r.classification === "poor").length,
    };

    await db
      .update(evaluationRuns)
      .set({
        status: "completed",
        summary: JSON.stringify(summary),
        completedAt: new Date(),
      })
      .where(eq(evaluationRuns.id, runId));

    runProgress.set(runId, {
      processed: totalChats,
      total: totalChats,
      status: "completed",
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown error";
    await db
      .update(evaluationRuns)
      .set({
        status: "failed",
        errorMessage: errMsg,
        completedAt: new Date(),
      })
      .where(eq(evaluationRuns.id, runId));
    runProgress.set(runId, {
      processed: processedCount,
      total: totalChats,
      status: "failed",
      error: errMsg,
    });
  }
}
