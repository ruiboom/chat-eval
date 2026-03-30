"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface NodeMetric {
  nodeId: string;
  label: string;
  type: string;
  total: number;
  good: number;
  neutral: number;
  poor: number;
}

interface NodeBreakdownProps {
  nodes: NodeMetric[];
  runId: string;
  projectId: string;
}

export function NodeBreakdown({
  nodes,
  runId,
  projectId,
}: NodeBreakdownProps) {
  if (nodes.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        No evaluation nodes found
      </p>
    );
  }

  return (
    <div className="rounded-lg border">
      <table className="w-full">
        <thead>
          <tr className="border-b bg-muted/50">
            <th className="px-4 py-3 text-left text-sm font-medium">Node</th>
            <th className="px-4 py-3 text-left text-sm font-medium">Type</th>
            <th className="px-4 py-3 text-right text-sm font-medium">Total</th>
            <th className="px-4 py-3 text-right text-sm font-medium">
              Good
            </th>
            <th className="px-4 py-3 text-right text-sm font-medium">
              Neutral
            </th>
            <th className="px-4 py-3 text-right text-sm font-medium">
              Poor
            </th>
            <th className="px-4 py-3 text-right text-sm font-medium">
              Distribution
            </th>
          </tr>
        </thead>
        <tbody>
          {nodes.map((node) => (
            <tr key={node.nodeId} className="border-b last:border-0">
              <td className="px-4 py-3">
                <Link
                  href={`/projects/${projectId}/results/${runId}/${node.nodeId}`}
                  className="font-medium hover:underline"
                >
                  {node.label}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs",
                    node.type === "deepeval" && "bg-purple-100 text-purple-700"
                  )}
                >
                  {node.type}
                </Badge>
              </td>
              <td className="px-4 py-3 text-right">{node.total}</td>
              <td className="px-4 py-3 text-right text-green-600">
                {node.good}
              </td>
              <td className="px-4 py-3 text-right text-amber-600">
                {node.neutral}
              </td>
              <td className="px-4 py-3 text-right text-red-600">
                {node.poor}
              </td>
              <td className="px-4 py-3">
                {node.total > 0 && (
                  <div className="ml-auto h-3 w-24 overflow-hidden rounded-full bg-muted">
                    <div className="flex h-full">
                      {node.good > 0 && (
                        <div
                          className="bg-green-500"
                          style={{
                            width: `${(node.good / node.total) * 100}%`,
                          }}
                        />
                      )}
                      {node.neutral > 0 && (
                        <div
                          className="bg-amber-500"
                          style={{
                            width: `${(node.neutral / node.total) * 100}%`,
                          }}
                        />
                      )}
                      {node.poor > 0 && (
                        <div
                          className="bg-red-500"
                          style={{
                            width: `${(node.poor / node.total) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
