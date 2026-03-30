"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { Tag } from "lucide-react";
import { cn } from "@/lib/utils";

type ClassifyNodeData = {
  label: string;
  classification: "good" | "neutral" | "poor";
};

type ClassifyNodeType = Node<ClassifyNodeData, "classify">;

const classificationColors = {
  good: "border-green-500 text-green-600",
  neutral: "border-amber-500 text-amber-600",
  poor: "border-red-500 text-red-600",
};

const classificationBg = {
  good: "bg-green-500/10",
  neutral: "bg-amber-500/10",
  poor: "bg-red-500/10",
};

const handleColors = {
  good: { background: "#22c55e", border: "2px solid #16a34a" },
  neutral: { background: "#f59e0b", border: "2px solid #d97706" },
  poor: { background: "#ef4444", border: "2px solid #dc2626" },
};

export function ClassifyNode({ data, selected }: NodeProps<ClassifyNodeType>) {
  const classification = data.classification || "good";

  return (
    <div
      className={cn(
        "relative flex items-center gap-2 rounded-lg border-2 px-4 py-3 shadow-sm",
        classificationBg[classification],
        selected
          ? "border-primary"
          : classificationColors[classification]
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ width: 12, height: 12, top: -6, ...handleColors[classification] }}
      />
      <Tag className={cn("h-4 w-4", classificationColors[classification])} />
      <span className={cn("text-sm font-semibold", classificationColors[classification])}>
        {data.label || classification.charAt(0).toUpperCase() + classification.slice(1)}
      </span>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ width: 12, height: 12, bottom: -6, ...handleColors[classification] }}
      />
    </div>
  );
}
