import type {
  PipelineDefinition,
  JudgeNode,
  ClassifyNode,
  DeepEvalNode,
  DeepEvalMetricConfig,
  EdgeCondition,
  ScoringCriteria,
} from "@/types/pipeline";

function escapeTripleQuote(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"');
}

function indentLines(s: string, indent: string): string {
  return s
    .split("\n")
    .map((line) => indent + line)
    .join("\n");
}

function buildRubricStr(criteria: ScoringCriteria): string {
  return criteria.rubric
    .map((r) => `- ${r.scoreRange} (${r.label}): ${r.description}`)
    .join("\\n");
}

function buildConditionCode(condition: EdgeCondition): string {
  switch (condition.operator) {
    case ">=":
      return `score >= ${condition.value ?? 0}`;
    case ">":
      return `score > ${condition.value ?? 0}`;
    case "<=":
      return `score <= ${condition.value ?? 0}`;
    case "<":
      return `score < ${condition.value ?? 0}`;
    case "between":
      return `${condition.value ?? 0} <= score <= ${condition.valueTo ?? 1}`;
    case "default":
      return "True";
    default:
      return "True";
  }
}

const DEEPEVAL_METRIC_CLASS: Record<string, string> = {
  answer_relevancy: "AnswerRelevancyMetric",
  faithfulness: "FaithfulnessMetric",
  hallucination: "HallucinationMetric",
  bias: "BiasMetric",
  toxicity: "ToxicityMetric",
  g_eval: "GEval",
  conversation_completeness: "ConversationCompletenessMetric",
  conversation_relevancy: "ConversationRelevancyMetric",
  role_adherence: "RoleAdherenceMetric",
  knowledge_retention: "KnowledgeRetentionMetric",
  summarization: "SummarizationMetric",
};

function buildDeepEvalMetricInit(metric: DeepEvalMetricConfig): string {
  if (metric.type === "g_eval") {
    const criteria = escapeTripleQuote(metric.gevalCriteria || "");
    const steps = (metric.gevalSteps || [])
      .map((s) => `"${escapeTripleQuote(s)}"`)
      .join(", ");
    return `GEval(name="GEval", criteria="${criteria}", evaluation_steps=[${steps}], threshold=${metric.threshold}, model=deepeval_model)`;
  }
  const cls = DEEPEVAL_METRIC_CLASS[metric.type] || metric.type;
  return `${cls}(threshold=${metric.threshold}, model=deepeval_model)`;
}

function buildDeepEvalImports(metrics: DeepEvalMetricConfig[]): string[] {
  const imports = new Set<string>();
  for (const m of metrics) {
    const cls = DEEPEVAL_METRIC_CLASS[m.type];
    if (cls) imports.add(`from deepeval.metrics import ${cls}`);
  }
  return Array.from(imports);
}

export function generatePythonScript(
  pipelineName: string,
  definition: PipelineDefinition
): string {
  const judgeNodes = definition.nodes.filter(
    (n): n is JudgeNode => n.type === "judge"
  );
  const classifyNodes = definition.nodes.filter(
    (n): n is ClassifyNode => n.type === "classify"
  );
  const deepevalNodes = definition.nodes.filter(
    (n): n is DeepEvalNode => n.type === "deepeval"
  );
  const startNode = definition.nodes.find((n) => n.type === "start");

  if (!startNode) throw new Error("No start node in pipeline");

  // Build adjacency map for code gen
  const adjacency = new Map<
    string,
    Array<{ target: string; condition?: EdgeCondition }>
  >();
  for (const edge of definition.edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
    adjacency.get(edge.source)!.push({
      target: edge.target,
      condition: edge.condition,
    });
  }

  // Generate judge function names
  const judgeFnNames = new Map<string, string>();
  judgeNodes.forEach((node, i) => {
    const safeName = node.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    judgeFnNames.set(node.id, safeName || `judge_${i + 1}`);
  });

  // Generate deepeval function names
  const deepevalFnNames = new Map<string, string>();
  deepevalNodes.forEach((node, i) => {
    const safeName = node.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    deepevalFnNames.set(node.id, `deepeval_${safeName || `eval_${i + 1}`}`);
  });

  // Build system prompts and user prompts per judge
  const judgeFunctions = judgeNodes.map((node) => {
    const fnName = judgeFnNames.get(node.id)!;
    const criteria = node.data.scoringCriteria;
    const rubricStr = buildRubricStr(criteria);
    const systemPrompt = `You are an expert chat quality evaluator. Evaluate the provided chat transcript according to the scoring criteria below.

SCORING SCALE: ${criteria.scaleDescription} (${criteria.scaleMin} to ${criteria.scaleMax})

RUBRIC:
${rubricStr}

Be precise and consistent. Always provide both a numeric SCORE and detailed COMMENTARY.`;

    const userPromptTemplate = escapeTripleQuote(node.data.judgePrompt);

    return `
def ${fnName}(client: anthropic.Anthropic, transcript: str, metadata: dict, expected_output: str) -> dict:
    """${escapeTripleQuote(node.label)} — Scale: ${criteria.scaleDescription}"""
    system_prompt = """${escapeTripleQuote(systemPrompt)}"""

    user_prompt_template = """${userPromptTemplate}"""

    user_prompt = user_prompt_template.replace("{{chat_transcript}}", transcript)
    user_prompt = user_prompt.replace("{{expected_output}}", expected_output)
    user_prompt = user_prompt.replace("{{metadata}}", json.dumps(metadata, indent=2))
    user_prompt += f"""

---
Please provide your evaluation in the following format:
SCORE: [number between ${criteria.scaleMin} and ${criteria.scaleMax}]
COMMENTARY: [Your detailed reasoning for this score]"""

    response = client.messages.create(
        model=os.environ.get("LLM_MODEL", "claude-sonnet-4-20250514"),
        max_tokens=1024,
        system=system_prompt,
        messages=[{"role": "user", "content": user_prompt}],
    )

    raw_text = response.content[0].text
    score, commentary = _parse_judge_response(raw_text)
    normalized = _normalize_score(score, ${criteria.scaleMin}, ${criteria.scaleMax})

    return {
        "node_id": "${node.id}",
        "node_label": "${escapeTripleQuote(node.label)}",
        "raw_score": score,
        "normalized_score": normalized,
        "commentary": commentary,
    }`;
  });

  // Build deepeval functions
  const deepevalFunctions = deepevalNodes.map((node) => {
    const fnName = deepevalFnNames.get(node.id)!;
    const metricInits = node.data.metrics
      .map((m) => `        ${buildDeepEvalMetricInit(m)}`)
      .join(",\n");
    const isConversational = node.data.testCaseMode === "conversational";
    const aggregation = node.data.aggregation;

    // Build weight list for weighted aggregation
    const weights = node.data.metrics.map((m) => m.weight ?? 1).join(", ");

    return `
def ${fnName}(messages: list, metadata: dict, expected_output: str) -> dict:
    """${escapeTripleQuote(node.label)} — DeepEval (${node.data.metrics.length} metrics, ${aggregation})"""
    field_mapping = ${JSON.stringify(node.data.fieldMapping)}

    input_text = _resolve_deepeval_field(field_mapping.get("input", "last_user_message"), messages, metadata)
    actual_output = _resolve_deepeval_field(field_mapping.get("actualOutput", "last_assistant_message"), messages, metadata)
    expected_out = _resolve_deepeval_field(field_mapping.get("expectedOutput"), messages, metadata) if field_mapping.get("expectedOutput") else None
    retrieval_context = None
    rc_mapping = field_mapping.get("retrievalContext")
    if rc_mapping and isinstance(rc_mapping, dict) and "metadataField" in rc_mapping:
        rc_val = metadata.get(rc_mapping["metadataField"])
        if rc_val:
            retrieval_context = rc_val if isinstance(rc_val, list) else [str(rc_val)]

    metrics = [
${metricInits}
    ]

    ${
      isConversational
        ? `turns = [Turn(role=m["role"], content=m["content"]) for m in messages]
    test_case = ConversationalTestCase(turns=turns)`
        : `kwargs = {"input": input_text, "actual_output": actual_output}
    if expected_out:
        kwargs["expected_output"] = expected_out
    if retrieval_context:
        kwargs["retrieval_context"] = retrieval_context
    test_case = LLMTestCase(**kwargs)`
    }

    metric_results = []
    for metric in metrics:
        try:
            metric.measure(test_case)
            metric_results.append({
                "metric": metric.__class__.__name__,
                "score": float(metric.score) if metric.score is not None else 0.0,
                "reason": str(metric.reason) if metric.reason else "",
                "passed": bool(metric.is_successful()),
            })
        except Exception as e:
            metric_results.append({
                "metric": metric.__class__.__name__,
                "score": 0.0,
                "reason": f"Error: {str(e)}",
                "passed": False,
            })

    scores = [r["score"] for r in metric_results]
    ${
      aggregation === "min"
        ? "aggregated = min(scores) if scores else 0.0"
        : aggregation === "max"
          ? "aggregated = max(scores) if scores else 0.0"
          : aggregation === "weighted"
            ? `weights = [${weights}]
    aggregated = sum(s * w for s, w in zip(scores, weights)) / sum(weights) if scores else 0.0`
            : "aggregated = sum(scores) / len(scores) if scores else 0.0"
    }

    return {
        "node_id": "${node.id}",
        "node_label": "${escapeTripleQuote(node.label)}",
        "normalized_score": aggregated,
        "metric_results": metric_results,
        "commentary": "; ".join(f"{r['metric']}: {r['score']:.2f}" for r in metric_results),
    }`;
  });

  // Build the routing logic
  function buildRoutingCode(nodeId: string, indent: string): string {
    const node = definition.nodes.find((n) => n.id === nodeId);
    if (!node) return `${indent}return {"classification": "unknown", "error": "node not found"}`;

    if (node.type === "end") {
      // Terminal node — return the last classification assigned
      return `${indent}return {"classification": last_classification, "results": results}`;
    }

    if (node.type === "classify") {
      const classification = (node as ClassifyNode).data.classification;
      let code = `${indent}last_classification = "${classification}"\n`;
      // Follow the first outgoing edge (classify nodes are unconditional pass-through)
      const outgoing = adjacency.get(nodeId) || [];
      if (outgoing.length > 0) {
        code += buildRoutingCode(outgoing[0].target, indent);
      } else {
        code += `${indent}return {"classification": "${classification}", "results": results}`;
      }
      return code;
    }

    if (node.type === "judge") {
      const fnName = judgeFnNames.get(nodeId)!;
      const outgoing = adjacency.get(nodeId) || [];
      const conditionals = outgoing.filter(
        (e) => e.condition && e.condition.operator !== "default"
      );
      const defaultEdge = outgoing.find(
        (e) => !e.condition || e.condition.operator === "default"
      );

      let code = `${indent}result = ${fnName}(client, transcript, metadata, expected_output)\n`;
      code += `${indent}results.append(result)\n`;
      code += `${indent}score = result["normalized_score"]\n`;

      if (conditionals.length > 0) {
        conditionals.forEach((entry, i) => {
          const keyword = i === 0 ? "if" : "elif";
          const condCode = buildConditionCode(entry.condition!);
          code += `${indent}${keyword} ${condCode}:\n`;
          code += buildRoutingCode(entry.target, indent + "    ") + "\n";
        });
        if (defaultEdge) {
          code += `${indent}else:\n`;
          code += buildRoutingCode(defaultEdge.target, indent + "    ");
        }
      } else if (defaultEdge) {
        code += buildRoutingCode(defaultEdge.target, indent);
      } else {
        code += `${indent}return {"classification": "unknown", "results": results, "error": "no outgoing edge"}`;
      }

      return code;
    }

    if (node.type === "deepeval") {
      const fnName = deepevalFnNames.get(nodeId)!;
      const outgoing = adjacency.get(nodeId) || [];
      const conditionals = outgoing.filter(
        (e) => e.condition && e.condition.operator !== "default"
      );
      const defaultEdge = outgoing.find(
        (e) => !e.condition || e.condition.operator === "default"
      );

      let code = `${indent}result = ${fnName}(messages, metadata, expected_output)\n`;
      code += `${indent}results.append(result)\n`;
      code += `${indent}score = result["normalized_score"]\n`;

      if (conditionals.length > 0) {
        conditionals.forEach((entry, i) => {
          const keyword = i === 0 ? "if" : "elif";
          const condCode = buildConditionCode(entry.condition!);
          code += `${indent}${keyword} ${condCode}:\n`;
          code += buildRoutingCode(entry.target, indent + "    ") + "\n";
        });
        if (defaultEdge) {
          code += `${indent}else:\n`;
          code += buildRoutingCode(defaultEdge.target, indent + "    ");
        }
      } else if (defaultEdge) {
        code += buildRoutingCode(defaultEdge.target, indent);
      } else {
        code += `${indent}return {"classification": "unknown", "results": results, "error": "no outgoing edge"}`;
      }

      return code;
    }

    // Start node — follow first edge
    const outgoing = adjacency.get(nodeId) || [];
    if (outgoing.length > 0) {
      return buildRoutingCode(outgoing[0].target, indent);
    }

    return `${indent}return {"classification": "unknown", "results": results, "error": "dead end"}`;
  }

  const routingCode = buildRoutingCode(startNode.id, "        ");

  // Collect all deepeval metric imports
  const allDeepEvalImports: string[] = [];
  const hasDeepEval = deepevalNodes.length > 0;
  if (hasDeepEval) {
    allDeepEvalImports.push("from deepeval.models import AnthropicModel");

    const allMetrics = deepevalNodes.flatMap((n) => n.data.metrics);
    const importLines = buildDeepEvalImports(allMetrics);
    allDeepEvalImports.push(...importLines);

    // Check if any node uses conversational mode
    const hasConversational = deepevalNodes.some((n) => n.data.testCaseMode === "conversational");
    const hasSingleTurn = deepevalNodes.some((n) => n.data.testCaseMode !== "conversational");
    if (hasConversational) {
      allDeepEvalImports.push("from deepeval.test_case import ConversationalTestCase, Turn");
    }
    if (hasSingleTurn) {
      allDeepEvalImports.push("from deepeval.test_case import LLMTestCase");
    }
  }

  // Determine deepeval model name — use the first node's override or default to Claude
  const deepevalModelName = hasDeepEval
    ? deepevalNodes[0].data.modelOverride || "claude-sonnet-4-20250514"
    : "";

  const requirementsStr = hasDeepEval ? "pip install anthropic deepeval" : "pip install anthropic";

  const script = `#!/usr/bin/env python3
"""
Auto-generated evaluation pipeline: ${escapeTripleQuote(pipelineName)}

Usage:
    python ${pipelineName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_pipeline.py <chatlog_file.csv>

Requirements:
    ${requirementsStr}

Environment variables:
    ANTHROPIC_API_KEY - Required
    LLM_MODEL - Optional (default: claude-sonnet-4-20250514)
"""

import os
import sys
import csv
import json
import re
from typing import Optional

try:
    import anthropic
except ImportError:
    print("Error: 'anthropic' package not installed. Run: pip install anthropic")
    sys.exit(1)
${
  hasDeepEval
    ? `
try:
${allDeepEvalImports.map((line) => `    ${line}`).join("\n")}
except ImportError:
    print("Error: 'deepeval' package not installed. Run: pip install deepeval")
    sys.exit(1)

# DeepEval uses Anthropic as the evaluation LLM (uses ANTHROPIC_API_KEY from env)
deepeval_model = AnthropicModel(model="${deepevalModelName}")
`
    : ""
}


# ──────────────────────────────────────────────
# Utility functions
# ──────────────────────────────────────────────

def _parse_judge_response(raw_text: str) -> tuple[float, str]:
    """Extract SCORE and COMMENTARY from LLM response."""
    score_match = re.search(r"SCORE:\\s*([\\d.]+)", raw_text, re.IGNORECASE)
    commentary_match = re.search(r"COMMENTARY:\\s*([\\s\\S]*?)$", raw_text, re.IGNORECASE | re.MULTILINE)

    if score_match:
        score = float(score_match.group(1))
        commentary = commentary_match.group(1).strip() if commentary_match else raw_text
    else:
        # Fallback: extract any number
        number_match = re.search(r"(\\d+(?:\\.\\d+)?)", raw_text)
        score = float(number_match.group(1)) if number_match else 0.0
        commentary = raw_text

    return score, commentary


def _normalize_score(score: float, scale_min: float, scale_max: float) -> float:
    """Normalize a raw score to 0.0-1.0 range."""
    if scale_max == scale_min:
        return 0.5
    return max(0.0, min(1.0, (score - scale_min) / (scale_max - scale_min)))


def _load_chats(file_path: str) -> list[dict]:
    """
    Load chat data from a CSV file.

    Supports two formats:
    1. Single-row JSON: columns 'id', 'messages' (JSON array), optional 'metadata' (JSON object)
    2. Multi-row: columns 'chat_id', 'role', 'content' grouped by chat_id

    Returns list of dicts with keys: id, messages (list of {role, content}), metadata (dict)
    """
    chats = []

    with open(file_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        headers = reader.fieldnames or []
        rows = list(reader)

    if not rows:
        return []

    # Try single-row JSON format
    if "messages" in headers:
        for row in rows:
            try:
                messages = json.loads(row.get("messages", "[]"))
            except json.JSONDecodeError:
                messages = []

            metadata = {}
            if "metadata" in headers and row.get("metadata"):
                try:
                    metadata = json.loads(row["metadata"])
                except json.JSONDecodeError:
                    pass

            chats.append({
                "id": row.get("id", str(len(chats))),
                "messages": messages,
                "metadata": metadata,
            })
        return chats

    # Try multi-row format
    if "chat_id" in headers and "role" in headers and "content" in headers:
        grouped: dict[str, list[dict]] = {}
        for row in rows:
            cid = row["chat_id"]
            if cid not in grouped:
                grouped[cid] = []
            grouped[cid].append({"role": row["role"], "content": row["content"]})

        for cid, messages in grouped.items():
            chats.append({"id": cid, "messages": messages, "metadata": {}})
        return chats

    # Fallback: treat as flat rows with user_message / chatbot_response columns
    user_col = None
    bot_col = None
    for h in headers:
        hl = h.lower()
        if any(k in hl for k in ["user", "input", "query", "question"]):
            user_col = h
        if any(k in hl for k in ["bot", "response", "answer", "output", "assistant"]):
            bot_col = h

    if user_col and bot_col:
        for i, row in enumerate(rows):
            metadata = {k: v for k, v in row.items() if k not in (user_col, bot_col)}
            chats.append({
                "id": str(i),
                "messages": [
                    {"role": "user", "content": row[user_col]},
                    {"role": "assistant", "content": row[bot_col]},
                ],
                "metadata": metadata,
            })
        return chats

    print(f"Warning: Could not auto-detect CSV format. Headers: {headers}")
    return []


# ──────────────────────────────────────────────
# Judge functions
# ──────────────────────────────────────────────
${judgeFunctions.join("\n\n")}
${
  hasDeepEval
    ? `

# ──────────────────────────────────────────────
# DeepEval helper
# ──────────────────────────────────────────────

def _resolve_deepeval_field(mapping, messages, metadata):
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


# ──────────────────────────────────────────────
# DeepEval functions
# ──────────────────────────────────────────────
${deepevalFunctions.join("\n\n")}
`
    : ""
}

# ──────────────────────────────────────────────
# Pipeline execution
# ──────────────────────────────────────────────

def evaluate_chat(client: anthropic.Anthropic, chat: dict) -> dict:
    """Evaluate a single chat through the pipeline and return the result."""
    messages = chat["messages"]
    metadata = chat.get("metadata", {})
    expected_output = metadata.get("expected_output", "No expected output provided")

    transcript = "\\n\\n".join(
        f"[{m['role'].upper()}]: {m['content']}" for m in messages
    )

    results = []
    last_classification = "neutral"

    # Pipeline DAG traversal
${routingCode}


def run_evaluation(chatlog_file: str) -> list[dict]:
    """
    Run the full evaluation pipeline on a chatlog CSV file.

    Args:
        chatlog_file: Path to the CSV file containing chat logs.

    Returns:
        List of result dicts, one per chat, each containing:
        - chat_id: Identifier for the chat
        - classification: "good", "neutral", or "poor"
        - results: List of per-node evaluation details
    """
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise ValueError("ANTHROPIC_API_KEY environment variable is required")

    client = anthropic.Anthropic(api_key=api_key)
    chats = _load_chats(chatlog_file)

    if not chats:
        print(f"No chats found in {chatlog_file}")
        return []

    print(f"Evaluating {len(chats)} chats...")
    all_results = []

    for i, chat in enumerate(chats):
        print(f"  [{i + 1}/{len(chats)}] Chat {chat['id']}...", end=" ", flush=True)
        try:
            result = evaluate_chat(client, chat)
            result["chat_id"] = chat["id"]
            all_results.append(result)
            print(f"→ {result.get('classification', 'unknown')}")
        except Exception as e:
            print(f"→ ERROR: {e}")
            all_results.append({
                "chat_id": chat["id"],
                "classification": "error",
                "error": str(e),
                "results": [],
            })

    # Summary
    total = len(all_results)
    good = sum(1 for r in all_results if r.get("classification") == "good")
    neutral = sum(1 for r in all_results if r.get("classification") == "neutral")
    poor = sum(1 for r in all_results if r.get("classification") == "poor")
    errors = sum(1 for r in all_results if r.get("classification") == "error")

    print(f"\\nResults: {good} good, {neutral} neutral, {poor} poor" +
          (f", {errors} errors" if errors else ""))
    print(f"  Good:    {good}/{total} ({good / total * 100:.1f}%)" if total else "")
    print(f"  Neutral: {neutral}/{total} ({neutral / total * 100:.1f}%)" if total else "")
    print(f"  Poor:    {poor}/{total} ({poor / total * 100:.1f}%)" if total else "")

    # Write CSV output
    output_file = chatlog_file.rsplit(".", 1)[0] + "_results.csv"
    with open(output_file, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["chat_id", "classification", "node_scores", "commentaries"])
        for r in all_results:
            scores = "; ".join(
                f"{res.get('node_label', '?')}={res.get('raw_score', '?')}"
                for res in r.get("results", [])
            )
            commentaries = " | ".join(
                f"[{res.get('node_label', '?')}] {res.get('commentary', '')}"
                for res in r.get("results", [])
            )
            writer.writerow([r["chat_id"], r.get("classification", "error"), scores, commentaries])

    print(f"\\nResults written to: {output_file}")
    return all_results


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(f"Usage: python {sys.argv[0]} <chatlog_file.csv>")
        sys.exit(1)

    run_evaluation(sys.argv[1])
`;

  return script;
}
