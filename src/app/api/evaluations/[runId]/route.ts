import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluationRuns } from "@/lib/db/schema";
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

  return NextResponse.json({
    ...run[0],
    summary: run[0].summary ? JSON.parse(run[0].summary) : null,
  });
}
