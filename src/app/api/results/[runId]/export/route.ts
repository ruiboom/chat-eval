import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  evaluationRuns,
  evaluationResults,
  pipelineNodes,
  chats,
} from "@/lib/db/schema";
import { eq } from "drizzle-orm";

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

  // Get pipeline nodes for labels
  const nodes = await db
    .select()
    .from(pipelineNodes)
    .where(eq(pipelineNodes.pipelineId, run[0].pipelineId));

  const nodeLabels = new Map(nodes.map((n) => [n.id, n.label]));

  // Get all chats referenced by results
  const chatIds = [...new Set(results.map((r) => r.chatId))];
  const allChats = await Promise.all(
    chatIds.map((id) =>
      db.select().from(chats).where(eq(chats.id, id)).limit(1)
    )
  );
  const chatMap = new Map(
    allChats.filter((c) => c.length > 0).map((c) => [c[0].id, c[0]])
  );

  // Build CSV rows
  const headers = [
    "chat_id",
    "external_id",
    "node",
    "node_id",
    "score",
    "raw_score",
    "classification",
    "commentary",
    "is_terminal",
    "chat_transcript",
    "metadata",
  ];

  const rows = results.map((r) => {
    const chat = chatMap.get(r.chatId);
    const messages = chat ? JSON.parse(chat.messages) : [];
    const transcript = messages
      .map(
        (m: { role: string; content: string }) =>
          `[${m.role.toUpperCase()}]: ${m.content}`
      )
      .join(" | ");

    return [
      r.chatId,
      chat?.externalId || "",
      nodeLabels.get(r.nodeId) || r.nodeId,
      r.nodeId,
      r.score.toString(),
      r.rawScore || "",
      r.classification,
      r.commentary || "",
      r.nextNodeId === null ? "yes" : "no",
      transcript,
      chat?.metadata || "",
    ];
  });

  // Generate CSV text
  const escapeCsv = (val: string) => {
    if (val.includes(",") || val.includes('"') || val.includes("\n")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const csvLines = [
    headers.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
  ];

  const csvText = csvLines.join("\n");

  return new Response(csvText, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="evaluation-results-${runId}.csv"`,
    },
  });
}
