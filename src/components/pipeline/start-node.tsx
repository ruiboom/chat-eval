"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Play } from "lucide-react";

export function StartNode({ selected }: NodeProps) {
  return (
    <div
      className={`relative flex items-center gap-2 rounded-lg border-2 bg-background px-4 py-3 shadow-sm ${
        selected ? "border-primary" : "border-green-500"
      }`}
    >
      <Play className="h-4 w-4 text-green-500" />
      <span className="text-sm font-semibold">Start</span>
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ width: 12, height: 12, bottom: -6, background: "#22c55e", border: "2px solid #16a34a" }}
      />
    </div>
  );
}
