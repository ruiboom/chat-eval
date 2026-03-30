"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";

export function ConditionalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
  selected,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const condition = data?.condition as
    | { operator: string; value?: number; valueTo?: number }
    | undefined;

  let label = "";
  if (condition) {
    switch (condition.operator) {
      case ">=":
      case ">":
      case "<=":
      case "<":
        label = `${condition.operator} ${((condition.value ?? 0) * 100).toFixed(0)}%`;
        break;
      case "between":
        label = `${((condition.value ?? 0) * 100).toFixed(0)}%–${((condition.valueTo ?? 0) * 100).toFixed(0)}%`;
        break;
      case "default":
        label = "default";
        break;
    }
  }

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          ...style,
          stroke: selected ? "hsl(var(--primary))" : "hsl(var(--border))",
          strokeWidth: selected ? 2 : 1.5,
        }}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: "all",
            }}
            className="rounded border bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground shadow-sm"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
