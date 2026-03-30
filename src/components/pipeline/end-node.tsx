"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { CircleStop } from "lucide-react";

export function EndNode({ selected }: NodeProps) {
  return (
    <div
      className={`relative flex items-center gap-2 rounded-lg border-2 bg-background px-4 py-3 shadow-sm ${
        selected ? "border-primary" : "border-zinc-400"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ width: 12, height: 12, top: -6, background: "#a1a1aa", border: "2px solid #71717a" }}
      />
      <CircleStop className="h-4 w-4 text-zinc-500" />
      <span className="text-sm font-semibold text-zinc-500">End</span>
    </div>
  );
}
