import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { desc } from "drizzle-orm";
import { generateId } from "@/lib/utils/id";

export async function GET() {
  const allProjects = await db
    .select()
    .from(projects)
    .orderBy(desc(projects.updatedAt));
  return NextResponse.json(allProjects);
}

export async function POST(request: Request) {
  const body = await request.json();
  const { name, description } = body;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json(
      { error: "Project name is required" },
      { status: 400 }
    );
  }

  const now = new Date();
  const project = {
    id: generateId(),
    name: name.trim(),
    description: description?.trim() || null,
    goodThreshold: 0.7,
    neutralThreshold: 0.4,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(projects).values(project);
  return NextResponse.json(project, { status: 201 });
}
