import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { batches, chats } from "@/lib/db/schema";
import { eq, desc } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";
import {
  parseCsvFirstPass,
  parseCsvWithMapping,
  type ColumnMapping,
  type ParsedChat,
} from "@/lib/csv/parser";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json(
      { error: "projectId is required" },
      { status: 400 }
    );
  }

  const allBatches = await db
    .select()
    .from(batches)
    .where(eq(batches.projectId, projectId))
    .orderBy(desc(batches.createdAt));

  return NextResponse.json(allBatches);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    return handleCsvUpload(request);
  }

  return handleManualPaste(request);
}

async function handleCsvUpload(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const projectId = formData.get("projectId") as string | null;
  const columnMappingRaw = formData.get("columnMapping") as string | null;

  if (!file || !projectId) {
    return NextResponse.json(
      { error: "file and projectId are required" },
      { status: 400 }
    );
  }

  const csvText = await file.text();
  let parsedChats: ParsedChat[];

  try {
    if (columnMappingRaw) {
      // User provided explicit column mapping
      const mapping: ColumnMapping = JSON.parse(columnMappingRaw);
      parsedChats = parseCsvWithMapping(csvText, mapping);
    } else {
      // Try auto-detect
      const result = parseCsvFirstPass(csvText);
      if (result.status === "needs_mapping") {
        return NextResponse.json(
          {
            error: "Could not auto-detect CSV format. Column mapping required.",
            needsMapping: true,
          },
          { status: 422 }
        );
      }
      parsedChats = result.chats;
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to parse CSV" },
      { status: 400 }
    );
  }

  if (parsedChats.length === 0) {
    return NextResponse.json(
      { error: "CSV contains no valid chat data" },
      { status: 400 }
    );
  }

  const now = new Date();
  const batchId = generateId();

  await db.insert(batches).values({
    id: batchId,
    projectId,
    name: file.name,
    source: "csv_upload",
    chatCount: parsedChats.length,
    createdAt: now,
  });

  const chatRows = parsedChats.map((chat) => ({
    id: generateId(),
    batchId,
    externalId: chat.externalId,
    messages: JSON.stringify(chat.messages),
    metadata: chat.metadata ? JSON.stringify(chat.metadata) : null,
    createdAt: now,
  }));

  // Insert in chunks to avoid SQLite variable limits
  const CHUNK_SIZE = 100;
  for (let i = 0; i < chatRows.length; i += CHUNK_SIZE) {
    await db.insert(chats).values(chatRows.slice(i, i + CHUNK_SIZE));
  }

  return NextResponse.json(
    { id: batchId, chatCount: parsedChats.length },
    { status: 201 }
  );
}

async function handleManualPaste(request: Request) {
  const body = await request.json();
  const { projectId, name, messages } = body;

  if (!projectId || !messages || !Array.isArray(messages)) {
    return NextResponse.json(
      { error: "projectId and messages array are required" },
      { status: 400 }
    );
  }

  const now = new Date();
  const batchId = generateId();

  await db.insert(batches).values({
    id: batchId,
    projectId,
    name: name || "Pasted chat",
    source: "manual_paste",
    chatCount: 1,
    createdAt: now,
  });

  await db.insert(chats).values({
    id: generateId(),
    batchId,
    externalId: null,
    messages: JSON.stringify(messages),
    metadata: null,
    createdAt: now,
  });

  return NextResponse.json({ id: batchId, chatCount: 1 }, { status: 201 });
}
