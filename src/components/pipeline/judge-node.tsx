"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { Scale } from "lucide-react";

type JudgeNodeData = {
  label: string;
  judgePrompt: string;
  scoringCriteria: {
    scaleDescription: string;
    scaleMin: number;
    scaleMax: number;
    rubric: Array<{
      scoreRange: string;
      label: string;
      description: string;
    }>;
  };
};

type JudgeNodeType = Node<JudgeNodeData, "judge">;

export function JudgeNode({
  data,
  selected,
}: NodeProps<JudgeNodeType>) {
  const hasPrompt = data.judgePrompt && data.judgePrompt.trim().length > 0;

  return (
    <div
      className={`relative min-w-[200px] rounded-lg border-2 bg-background shadow-sm ${
        selected ? "border-primary" : "border-blue-500"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ width: 12, height: 12, top: -6, background: "#3b82f6", border: "2px solid #2563eb" }}
      />
      <div className="border-b px-4 py-2">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-blue-500" />
          <span className="text-sm font-semibold">{data.label || "Judge"}</span>
        </div>
      </div>
      <div className="px-4 py-2">
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {hasPrompt
            ? data.judgePrompt.slice(0, 80) +
              (data.judgePrompt.length > 80 ? "..." : "")
            : "No prompt configured"}
        </p>
        {data.scoringCriteria?.scaleDescription && (
          <p className="mt-1 text-xs text-blue-500">
            Scale: {data.scoringCriteria.scaleDescription}
          </p>
        )}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ width: 12, height: 12, bottom: -6, background: "#3b82f6", border: "2px solid #2563eb" }}
      />
    </div>
  );
}
