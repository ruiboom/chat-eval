import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import * as os from "os";
import * as path from "path";
import * as fs from "fs/promises";
import type { DeepEvalNode } from "@/types/pipeline";
import type { ChatMessage } from "@/types/chat";

const execFileAsync = promisify(execFile);

/** Resolve the Python binary — prefer project .venv, fallback to system python3 */
function getPythonPath(): string {
  const venvPython = path.join(process.cwd(), ".venv", "bin", "python3");
  if (existsSync(venvPython)) return venvPython;
  return "python3";
}

// ─── Types ───────────────────────────────────────────────────

export interface DeepEvalMetricResult {
  metric: string;
  score: number;
  reason: string;
  passed: boolean;
}

export interface DeepEvalResult {
  aggregatedScore: number; // 0.0 - 1.0
  metricResults: DeepEvalMetricResult[];
  latencyMs: number;
}

// ─── Metric class mapping ────────────────────────────────────

interface MetricInfo {
  className: string;
  importLine: string;
}

const METRIC_MAP: Record<string, MetricInfo> = {
  answer_relevancy: {
    className: "AnswerRelevancyMetric",
    importLine: "from deepeval.metrics import AnswerRelevancyMetric",
  },
  faithfulness: {
    className: "FaithfulnessMetric",
    importLine: "from deepeval.metrics import FaithfulnessMetric",
  },
  hallucination: {
    className: "HallucinationMetric",
    importLine: "from deepeval.metrics import HallucinationMetric",
  },
  bias: {
    className: "BiasMetric",
    importLine: "from deepeval.metrics import BiasMetric",
  },
  toxicity: {
    className: "ToxicityMetric",
    importLine: "from deepeval.metrics import ToxicityMetric",
  },
  g_eval: {
    className: "GEval",
    importLine: "from deepeval.metrics import GEval",
  },
  conversation_completeness: {
    className: "ConversationCompletenessMetric",
    importLine: "from deepeval.metrics import ConversationCompletenessMetric",
  },
  conversation_relevancy: {
    className: "ConversationRelevancyMetric",
    importLine: "from deepeval.metrics import ConversationRelevancyMetric",
  },
  role_adherence: {
    className: "RoleAdherenceMetric",
    importLine: "from deepeval.metrics import RoleAdherenceMetric",
  },
  knowledge_retention: {
    className: "KnowledgeRetentionMetric",
    importLine: "from deepeval.metrics import KnowledgeRetentionMetric",
  },
  summarization: {
    className: "SummarizationMetric",
    importLine: "from deepeval.metrics import SummarizationMetric",
  },
};

// ─── Script generation ───────────────────────────────────────

function escPy(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n");
}

function generateDeepEvalScript(nodeData: DeepEvalNode["data"]): string {
  const imports = new Set<string>();
  const metricInits: string[] = [];
  const modelName = nodeData.modelOverride || "claude-sonnet-4-20250514";

  for (const metric of nodeData.metrics) {
    const info = METRIC_MAP[metric.type];
    if (!info) continue;

    imports.add(info.importLine);

    if (metric.type === "g_eval") {
      const criteria = escPy(metric.gevalCriteria || "");
      const steps = (metric.gevalSteps || []).map((s) => `"${escPy(s)}"`).join(", ");
      metricInits.push(
        `    GEval(name="GEval", criteria="${criteria}", ` +
          `evaluation_steps=[${steps}], ` +
          `threshold=${metric.threshold}, model=judge_model)`
      );
    } else {
      metricInits.push(
        `    ${info.className}(threshold=${metric.threshold}, model=judge_model)`
      );
    }
  }

  const isConversational = nodeData.testCaseMode === "conversational";

  const testCaseImport = isConversational
    ? "from deepeval.test_case import ConversationalTestCase, Turn"
    : "from deepeval.test_case import LLMTestCase";

  return `#!/usr/bin/env python3
import os
import sys
import json
from deepeval.models import AnthropicModel
${testCaseImport}
${Array.from(imports).join("\n")}

judge_model = AnthropicModel(model="${modelName}")


def _resolve_field(mapping, messages, metadata):
    if mapping is None:
        return ""
    if isinstance(mapping, str):
        if mapping == "last_user_message":
            for m in reversed(messages):
                if m["role"] == "user":
                    return m["content"]
            return ""
        elif mapping == "last_assistant_message":
            for m in reversed(messages):
                if m["role"] == "assistant":
                    return m["content"]
            return ""
        elif mapping == "full_transcript":
            return "\\n\\n".join(f"[{m['role'].upper()}]: {m['content']}" for m in messages)
        elif mapping == "metadata_expected_output":
            return metadata.get("expected_output", "")
    elif isinstance(mapping, dict) and "metadataField" in mapping:
        return str(metadata.get(mapping["metadataField"], ""))
    return ""


def run(data_path):
    with open(data_path, "r") as f:
        data = json.load(f)

    messages = data["messages"]
    metadata = data.get("metadata", {})
    field_mapping = data["fieldMapping"]

    # Resolve field mappings
    input_text = _resolve_field(field_mapping.get("input", "last_user_message"), messages, metadata)
    actual_output = _resolve_field(field_mapping.get("actualOutput", "last_assistant_message"), messages, metadata)
    expected_output = _resolve_field(field_mapping.get("expectedOutput"), messages, metadata) if field_mapping.get("expectedOutput") else None
    retrieval_context = None
    rc_mapping = field_mapping.get("retrievalContext")
    if rc_mapping and isinstance(rc_mapping, dict) and "metadataField" in rc_mapping:
        rc_val = metadata.get(rc_mapping["metadataField"])
        if rc_val:
            retrieval_context = rc_val if isinstance(rc_val, list) else [str(rc_val)]

    metrics = [
${metricInits.join(",\n")}
    ]

    ${
      isConversational
        ? `# Build conversational test case
    turns = [Turn(role=m["role"], content=m["content"]) for m in messages]
    test_case = ConversationalTestCase(turns=turns)`
        : `# Build single-turn test case
    kwargs = {"input": input_text, "actual_output": actual_output}
    if expected_output:
        kwargs["expected_output"] = expected_output
    if retrieval_context:
        kwargs["retrieval_context"] = retrieval_context
    test_case = LLMTestCase(**kwargs)`
    }

    results = []
    for metric in metrics:
        try:
            metric.measure(test_case)
            results.append({
                "metric": metric.__class__.__name__,
                "score": float(metric.score) if metric.score is not None else 0.0,
                "reason": str(metric.reason) if metric.reason else "",
                "passed": bool(metric.is_successful()),
            })
        except Exception as e:
            results.append({
                "metric": metric.__class__.__name__,
                "score": 0.0,
                "reason": f"Error: {str(e)}",
                "passed": False,
            })

    print(json.dumps({"metrics": results}))


if __name__ == "__main__":
    run(sys.argv[1])
`;
}

// ─── Score aggregation ───────────────────────────────────────

function aggregateScores(
  metricResults: DeepEvalMetricResult[],
  strategy: string,
  metricConfigs: DeepEvalNode["data"]["metrics"]
): number {
  if (metricResults.length === 0) return 0;

  const scores = metricResults.map((r) => r.score);

  switch (strategy) {
    case "min":
      return Math.min(...scores);
    case "max":
      return Math.max(...scores);
    case "weighted": {
      let totalWeight = 0;
      let weightedSum = 0;
      metricResults.forEach((_, i) => {
        const weight = metricConfigs[i]?.weight ?? 1;
        weightedSum += scores[i] * weight;
        totalWeight += weight;
      });
      return totalWeight > 0 ? weightedSum / totalWeight : 0;
    }
    case "average":
    default:
      return scores.reduce((a, b) => a + b, 0) / scores.length;
  }
}

// ─── Retry helper ────────────────────────────────────────────

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let tempFileCounter = 0;

// ─── Main executor ───────────────────────────────────────────

export async function executeDeepEval(
  nodeData: DeepEvalNode["data"],
  messages: ChatMessage[],
  metadata: Record<string, unknown>
): Promise<DeepEvalResult> {
  const startTime = Date.now();
  const MAX_RETRIES = 3;

  // Prepare chat data JSON
  const chatData = {
    messages,
    metadata,
    fieldMapping: nodeData.fieldMapping,
    testCaseMode: nodeData.testCaseMode,
  };

  // Generate Python script
  const script = generateDeepEvalScript(nodeData);

  // Write temp files (use counter + random to avoid collisions)
  const tmpDir = os.tmpdir();
  const uniqueId = `${Date.now()}_${++tempFileCounter}_${Math.random().toString(36).slice(2, 8)}`;
  const scriptPath = path.join(tmpDir, `deepeval_${uniqueId}.py`);
  const dataPath = path.join(tmpDir, `deepeval_data_${uniqueId}.json`);

  await fs.writeFile(scriptPath, script, "utf-8");
  await fs.writeFile(dataPath, JSON.stringify(chatData), "utf-8");

  try {
    const pythonPath = getPythonPath();
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const { stdout, stderr } = await execFileAsync(
          pythonPath,
          [scriptPath, dataPath],
          {
            timeout: 180_000, // 3 minute timeout per chat
            maxBuffer: 10 * 1024 * 1024, // 10 MB buffer
            env: {
              ...process.env,
              PYTHONPATH: process.env.PYTHONPATH || "",
              ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || "",
            },
          }
        );

        if (stderr && !stdout) {
          throw new Error(`DeepEval script error: ${stderr.slice(0, 500)}`);
        }

        const result = JSON.parse(stdout.trim());
        const latencyMs = Date.now() - startTime;

        const aggregatedScore = aggregateScores(
          result.metrics,
          nodeData.aggregation,
          nodeData.metrics
        );

        return {
          aggregatedScore,
          metricResults: result.metrics,
          latencyMs,
        };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));

        // Extract stderr from the error if available (child_process errors include it)
        const stderrContent =
          (err as { stderr?: string })?.stderr?.slice(0, 500) || "";

        console.error(
          `deepeval-runner: attempt ${attempt}/${MAX_RETRIES} failed.`,
          `Error: ${lastError.message.slice(0, 200)}`,
          stderrContent ? `\nStderr: ${stderrContent}` : ""
        );

        // Don't retry on the last attempt
        if (attempt < MAX_RETRIES) {
          // Exponential backoff: 3s, 9s
          const backoffMs = Math.pow(3, attempt) * 1000;
          console.log(`deepeval-runner: retrying in ${backoffMs / 1000}s...`);
          await sleep(backoffMs);
        }
      }
    }

    // All retries exhausted
    const stderrHint =
      (lastError as unknown as { stderr?: string })?.stderr?.slice(0, 300) ||
      "";
    throw new Error(
      `DeepEval failed after ${MAX_RETRIES} attempts: ${lastError?.message?.slice(0, 200) || "Unknown error"}${stderrHint ? ` | stderr: ${stderrHint}` : ""}`
    );
  } finally {
    // Clean up temp files
    await fs.unlink(scriptPath).catch(() => {});
    await fs.unlink(dataPath).catch(() => {});
  }
}
