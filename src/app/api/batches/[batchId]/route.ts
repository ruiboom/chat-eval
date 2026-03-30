import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { batches, chats } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { batchId } = await params;

  const batch = await db
    .select()
    .from(batches)
    .where(eq(batches.id, batchId))
    .limit(1);

  if (batch.length === 0) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }

  const batchChats = await db
    .select()
    .from(chats)
    .where(eq(chats.batchId, batchId));

  return NextResponse.json({
    ...batch[0],
    chats: batchChats,
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  const { batchId } = await params;
  const result = await db
    .delete(batches)
    .where(eq(batches.id, batchId))
    .returning();

  if (result.length === 0) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
