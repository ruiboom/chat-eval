import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  evaluationRuns,
  evaluationResults,
  pipelineNodes,
} from "@/lib/db/schema";
import { eq, sql } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params;

  const run = await db
    .select()
    .from(evaluationRuns)
    .where(eq(evaluationRuns.id, runId))
    .limit(1);

  if (run.length === 0) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  // Get all results for this run
  const results = await db
    .select()
    .from(evaluationResults)
    .where(eq(evaluationResults.runId, runId));

  // Get pipeline nodes for metadata
  const nodes = await db
    .select()
    .from(pipelineNodes)
    .where(eq(pipelineNodes.pipelineId, run[0].pipelineId));

  // Aggregate per-node
  const nodeMap = new Map<
    string,
    {
      nodeId: string;
      label: string;
      type: string;
      total: number;
      good: number;
      neutral: number;
      poor: number;
    }
  >();

  for (const node of nodes) {
    nodeMap.set(node.id, {
      nodeId: node.id,
      label: node.label,
      type: node.type,
      total: 0,
      good: 0,
      neutral: 0,
      poor: 0,
    });
  }

  for (const result of results) {
    const entry = nodeMap.get(result.nodeId);
    if (entry) {
      entry.total++;
      if (result.classification === "good") entry.good++;
      else if (result.classification === "neutral") entry.neutral++;
      else if (result.classification === "poor") entry.poor++;
    }
  }

  // Overall summary from terminal results
  const terminalResults = results.filter((r) => r.nextNodeId === null);
  const overallSummary = {
    total: terminalResults.length,
    good: terminalResults.filter((r) => r.classification === "good").length,
    neutral: terminalResults.filter((r) => r.classification === "neutral")
      .length,
    poor: terminalResults.filter((r) => r.classification === "poor").length,
  };

  return NextResponse.json({
    run: {
      ...run[0],
      summary: run[0].summary ? JSON.parse(run[0].summary) : null,
    },
    overallSummary,
    nodeBreakdown: Array.from(nodeMap.values()).filter(
      (n) => n.type !== "start"
    ),
  });
}
