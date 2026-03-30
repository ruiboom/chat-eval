import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluationRuns } from "@/lib/db/schema";
import { eq, and, desc } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json(
      { error: "projectId is required" },
      { status: 400 }
    );
  }

  const runs = await db
    .select()
    .from(evaluationRuns)
    .where(
      and(
        eq(evaluationRuns.projectId, projectId),
        eq(evaluationRuns.status, "completed")
      )
    )
    .orderBy(desc(evaluationRuns.createdAt))
    .limit(1);

  if (runs.length === 0) {
    return NextResponse.json({ run: null });
  }

  return NextResponse.json({
    run: {
      ...runs[0],
      summary: runs[0].summary ? JSON.parse(runs[0].summary) : null,
    },
  });
}
