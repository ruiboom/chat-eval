import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pipelines, pipelineNodes } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";
import type { PipelineDefinition, PipelineNode } from "@/types/pipeline";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json(
      { error: "projectId is required" },
      { status: 400 }
    );
  }

  const all = await db
    .select()
    .from(pipelines)
    .where(eq(pipelines.projectId, projectId))
    .orderBy(desc(pipelines.updatedAt));

  return NextResponse.json(all);
}

export async function POST(request: Request) {
  const body = await request.json();
  const { projectId, name, description, definition } = body;

  if (!projectId || !name || !definition) {
    return NextResponse.json(
      { error: "projectId, name, and definition are required" },
      { status: 400 }
    );
  }

  const now = new Date();
  const pipelineId = generateId();
  const def: PipelineDefinition = definition;

  await db.insert(pipelines).values({
    id: pipelineId,
    projectId,
    name: name.trim(),
    description: description?.trim() || null,
    definition: JSON.stringify(def),
    isActive: false,
    createdAt: now,
    updatedAt: now,
  });

  // Sync denormalized pipeline_nodes
  await syncPipelineNodes(pipelineId, def.nodes);

  return NextResponse.json({ id: pipelineId }, { status: 201 });
}

async function syncPipelineNodes(
  pipelineId: string,
  nodes: PipelineNode[]
) {
  // Clear existing nodes for this pipeline
  await db
    .delete(pipelineNodes)
    .where(eq(pipelineNodes.pipelineId, pipelineId));

  // Insert new nodes
  const rows = nodes.map((node) => ({
    rowId: generateId(),
    id: node.id,
    pipelineId,
    type: node.type,
    label: node.label,
    judgePrompt:
      node.type === "judge" ? node.data.judgePrompt : null,
    scoringCriteria:
      node.type === "judge"
        ? JSON.stringify(node.data.scoringCriteria)
        : null,
    deepevalConfig:
      node.type === "deepeval" ? JSON.stringify(node.data) : null,
    positionX: node.position.x,
    positionY: node.position.y,
  }));

  if (rows.length > 0) {
    await db.insert(pipelineNodes).values(rows);
  }
}
