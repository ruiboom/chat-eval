import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluationResults, chats, pipelineNodes } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string; nodeId: string }> }
) {
  const { runId, nodeId } = await params;

  // Get node info
  const node = await db
    .select()
    .from(pipelineNodes)
    .where(eq(pipelineNodes.id, nodeId))
    .limit(1);

  // Get all results for this node in this run
  const results = await db
    .select()
    .from(evaluationResults)
    .where(
      and(
        eq(evaluationResults.runId, runId),
        eq(evaluationResults.nodeId, nodeId)
      )
    );

  // Enrich with chat data
  const enriched = await Promise.all(
    results.map(async (result) => {
      const chat = await db
        .select()
        .from(chats)
        .where(eq(chats.id, result.chatId))
        .limit(1);

      return {
        ...result,
        chat: chat[0] || null,
      };
    })
  );

  return NextResponse.json({
    node: node[0] || null,
    results: enriched,
  });
}
