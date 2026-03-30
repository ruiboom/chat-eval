import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pipelines, pipelineNodes } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";
import type { PipelineDefinition, PipelineNode } from "@/types/pipeline";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ pipelineId: string }> }
) {
  const { pipelineId } = await params;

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

  return NextResponse.json(pipeline[0]);
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ pipelineId: string }> }
) {
  const { pipelineId } = await params;
  const body = await request.json();
  const { name, description, definition } = body;

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (name !== undefined) updates.name = name.trim();
  if (description !== undefined)
    updates.description = description?.trim() || null;
  if (definition !== undefined) {
    updates.definition = JSON.stringify(definition);
    await syncPipelineNodes(pipelineId, definition.nodes);
  }

  const result = await db
    .update(pipelines)
    .set(updates)
    .where(eq(pipelines.id, pipelineId))
    .returning();

  if (result.length === 0) {
    return NextResponse.json(
      { error: "Pipeline not found" },
      { status: 404 }
    );
  }

  return NextResponse.json(result[0]);
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ pipelineId: string }> }
) {
  const { pipelineId } = await params;
  const result = await db
    .delete(pipelines)
    .where(eq(pipelines.id, pipelineId))
    .returning();

  if (result.length === 0) {
    return NextResponse.json(
      { error: "Pipeline not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true });
}

async function syncPipelineNodes(
  pipelineId: string,
  nodes: PipelineNode[]
) {
  await db
    .delete(pipelineNodes)
    .where(eq(pipelineNodes.pipelineId, pipelineId));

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
