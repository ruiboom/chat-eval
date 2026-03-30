import { NextResponse } from "next/server";
import { parseCsvFirstPass } from "@/lib/csv/parser";

export async function POST(request: Request) {
  const body = await request.json();
  const { csvText } = body;

  if (!csvText || typeof csvText !== "string") {
    return NextResponse.json(
      { error: "csvText is required" },
      { status: 400 }
    );
  }

  try {
    const result = parseCsvFirstPass(csvText);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to parse CSV" },
      { status: 400 }
    );
  }
}
