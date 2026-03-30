"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { FlaskConical } from "lucide-react";

type DeepEvalNodeData = {
  label: string;
  metrics: Array<{ type: string; threshold: number; weight: number }>;
  fieldMapping: Record<string, unknown>;
  aggregation: string;
  testCaseMode: string;
};

type DeepEvalNodeType = Node<DeepEvalNodeData, "deepeval">;

const METRIC_LABELS: Record<string, string> = {
  answer_relevancy: "Answer Relevancy",
  faithfulness: "Faithfulness",
  hallucination: "Hallucination",
  bias: "Bias",
  toxicity: "Toxicity",
  g_eval: "G-Eval",
  conversation_completeness: "Conv. Completeness",
  conversation_relevancy: "Conv. Relevancy",
  role_adherence: "Role Adherence",
  knowledge_retention: "Knowledge Retention",
  summarization: "Summarization",
};

export function DeepEvalNode({ data, selected }: NodeProps<DeepEvalNodeType>) {
  const metricCount = data.metrics?.length ?? 0;
  const metricNames = (data.metrics || [])
    .slice(0, 3)
    .map((m) => METRIC_LABELS[m.type] || m.type)
    .join(", ");
  const hasMore = metricCount > 3;

  return (
    <div
      className={`relative min-w-[200px] rounded-lg border-2 bg-background shadow-sm ${
        selected ? "border-primary" : "border-purple-500"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{
          width: 12,
          height: 12,
          top: -6,
          background: "#a855f7",
          border: "2px solid #9333ea",
        }}
      />

      <div className="border-b px-4 py-2">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-purple-500" />
          <span className="text-sm font-semibold">
            {data.label || "DeepEval"}
          </span>
        </div>
      </div>

      <div className="px-4 py-2">
        {metricCount > 0 ? (
          <>
            <p className="text-xs text-muted-foreground">
              {metricNames}
              {hasMore && ` +${metricCount - 3} more`}
            </p>
            <p className="mt-1 text-xs text-purple-500">
              {data.aggregation || "average"} | {metricCount} metric
              {metricCount !== 1 && "s"}
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">
            No metrics configured
          </p>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{
          width: 12,
          height: 12,
          bottom: -6,
          background: "#a855f7",
          border: "2px solid #9333ea",
        }}
      />
    </div>
  );
}
