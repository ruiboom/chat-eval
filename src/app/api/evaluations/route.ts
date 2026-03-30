import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluationRuns, pipelines, projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";
import { executeEvaluationRun } from "@/lib/evaluation/dag-runner";
import type { PipelineDefinition } from "@/types/pipeline";

export async function POST(request: Request) {
  const body = await request.json();
  const { projectId, batchId, pipelineId } = body;

  if (!projectId || !batchId || !pipelineId) {
    return NextResponse.json(
      { error: "projectId, batchId, and pipelineId are required" },
      { status: 400 }
    );
  }

  // Load pipeline definition
  const pipeline = await db
    .select()
    .from(pipelines)
    .where(eq(pipelines.id, pipelineId))
    .limit(1);

  if (pipeline.length === 0) {
    return NextResponse.json(
      { error: "Pipeline not found" },
      { status: 404 }
    );
  }

  // Load project thresholds
  const project = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  const thresholds = {
    good: project[0]?.goodThreshold ?? 0.7,
    neutral: project[0]?.neutralThreshold ?? 0.4,
  };

  const runId = generateId();
  const now = new Date();

  await db.insert(evaluationRuns).values({
    id: runId,
    projectId,
    batchId,
    pipelineId,
    status: "pending",
    totalChats: 0,
    processedChats: 0,
    createdAt: now,
  });

  // Start async execution (non-blocking)
  const definition: PipelineDefinition = JSON.parse(pipeline[0].definition);
  executeEvaluationRun(runId, definition, thresholds).catch(console.error);

  return NextResponse.json({ id: runId }, { status: 201 });
}
