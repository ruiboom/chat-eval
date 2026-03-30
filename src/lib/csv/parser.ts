import Papa from "papaparse";
import type { ChatMessage } from "@/types/chat";

export interface ParsedChat {
  externalId: string | null;
  messages: ChatMessage[];
  metadata: Record<string, string> | null;
}

/** Column mapping provided by the user when auto-detect fails */
export interface ColumnMapping {
  userMessage: string; // column name for user utterance
  chatbotResponse: string; // column name for chatbot response
  expectedOutput?: string; // column name for expected/ideal output
  conversationId?: string; // column name to group rows into multi-turn chats
  // Any columns not mapped above become metadata
}

/** Result of initial CSV parsing — either auto-detected or needs user mapping */
export type CsvParseResult =
  | { status: "parsed"; chats: ParsedChat[] }
  | {
      status: "needs_mapping";
      headers: string[];
      previewRows: Record<string, string>[];
      rowCount: number;
    };

interface SingleRowRecord {
  id?: string;
  messages: string;
  metadata?: string;
  [key: string]: string | undefined;
}

interface MultiRowRecord {
  chat_id: string;
  role: string;
  content: string;
  [key: string]: string;
}

/**
 * First pass: parse CSV and try auto-detection.
 * If columns don't match known formats, returns headers + preview
 * so the UI can show a column mapper.
 */
export function parseCsvFirstPass(csvText: string): CsvParseResult {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (result.errors.length > 0) {
    const criticalErrors = result.errors.filter(
      (e) => e.type !== "FieldMismatch"
    );
    if (criticalErrors.length > 0) {
      throw new Error(
        `CSV parsing failed: ${criticalErrors.map((e) => e.message).join("; ")}`
      );
    }
  }

  const headers = result.meta.fields || [];
  const headersLower = headers.map((f) => f.toLowerCase());

  // Try auto-detect: single-row JSON format
  if (headersLower.includes("messages")) {
    const data = normalizeHeaders(result.data, headers);
    return {
      status: "parsed",
      chats: parseSingleRowFormat(data as unknown as SingleRowRecord[]),
    };
  }

  // Try auto-detect: multi-row format
  if (
    headersLower.includes("chat_id") &&
    headersLower.includes("role") &&
    headersLower.includes("content")
  ) {
    const data = normalizeHeaders(result.data, headers);
    return {
      status: "parsed",
      chats: parseMultiRowFormat(data as unknown as MultiRowRecord[]),
    };
  }

  // Can't auto-detect — return headers + preview for manual mapping
  return {
    status: "needs_mapping",
    headers,
    previewRows: result.data.slice(0, 5),
    rowCount: result.data.length,
  };
}

/** Normalize header keys to lowercase for auto-detected formats */
function normalizeHeaders(
  data: Record<string, string>[],
  headers: string[]
): Record<string, string>[] {
  return data.map((row) => {
    const normalized: Record<string, string> = {};
    for (const h of headers) {
      normalized[h.toLowerCase()] = row[h] || "";
    }
    return normalized;
  });
}

/**
 * Second pass: apply user-provided column mapping to raw CSV data.
 * Called when auto-detect failed and user has selected columns.
 */
export function parseCsvWithMapping(
  csvText: string,
  mapping: ColumnMapping
): ParsedChat[] {
  const result = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const headers = result.meta.fields || [];
  const mappedCols = new Set([
    mapping.userMessage,
    mapping.chatbotResponse,
    mapping.expectedOutput,
    mapping.conversationId,
  ].filter(Boolean));

  // Determine which columns become metadata
  const metadataColumns = headers.filter((h) => !mappedCols.has(h));

  if (mapping.conversationId) {
    return parseGroupedWithMapping(result.data, mapping, metadataColumns);
  }

  return parseFlatWithMapping(result.data, mapping, metadataColumns);
}

/** Each row = one chat (single-turn: user → assistant) */
function parseFlatWithMapping(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  metadataColumns: string[]
): ParsedChat[] {
  return rows
    .filter((row) => row[mapping.userMessage]?.trim())
    .map((row, i) => {
      const messages: ChatMessage[] = [
        { role: "user", content: row[mapping.userMessage]?.trim() || "" },
      ];

      const botResponse = row[mapping.chatbotResponse]?.trim();
      if (botResponse) {
        messages.push({ role: "assistant", content: botResponse });
      }

      // Build metadata from unmapped columns + expected output
      const metadata: Record<string, string> = {};
      if (mapping.expectedOutput && row[mapping.expectedOutput]?.trim()) {
        metadata.expected_output = row[mapping.expectedOutput].trim();
      }
      for (const col of metadataColumns) {
        if (row[col]?.trim()) {
          metadata[col] = row[col].trim();
        }
      }

      return {
        externalId: String(i + 1),
        messages,
        metadata: Object.keys(metadata).length > 0 ? metadata : null,
      };
    });
}

/** Group rows by conversation ID for multi-turn chats */
function parseGroupedWithMapping(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  metadataColumns: string[]
): ParsedChat[] {
  const chatMap = new Map<string, ChatMessage[]>();
  const metaMap = new Map<string, Record<string, string>>();
  const order: string[] = [];

  for (const row of rows) {
    const convId = row[mapping.conversationId!]?.trim();
    if (!convId) continue;

    if (!chatMap.has(convId)) {
      chatMap.set(convId, []);
      metaMap.set(convId, {});
      order.push(convId);
    }

    const userMsg = row[mapping.userMessage]?.trim();
    if (userMsg) {
      chatMap.get(convId)!.push({ role: "user", content: userMsg });
    }

    const botMsg = row[mapping.chatbotResponse]?.trim();
    if (botMsg) {
      chatMap.get(convId)!.push({ role: "assistant", content: botMsg });
    }

    // Merge metadata (first occurrence wins for duplicates)
    const meta = metaMap.get(convId)!;
    if (mapping.expectedOutput && row[mapping.expectedOutput]?.trim()) {
      meta.expected_output = row[mapping.expectedOutput].trim();
    }
    for (const col of metadataColumns) {
      if (row[col]?.trim() && !meta[col]) {
        meta[col] = row[col].trim();
      }
    }
  }

  return order.map((convId) => ({
    externalId: convId,
    messages: chatMap.get(convId)!,
    metadata:
      Object.keys(metaMap.get(convId)!).length > 0
        ? metaMap.get(convId)!
        : null,
  }));
}

// ---- Legacy functions kept for backward compat with auto-detect ----

function parseSingleRowFormat(rows: SingleRowRecord[]): ParsedChat[] {
  return rows.map((row, index) => {
    let messages: ChatMessage[];
    try {
      messages = JSON.parse(row.messages);
    } catch {
      throw new Error(
        `Row ${index + 1}: invalid JSON in "messages" column`
      );
    }

    let metadata: Record<string, string> | null = null;
    if (row.metadata) {
      try {
        metadata = JSON.parse(row.metadata);
      } catch {
        // Non-critical
      }
    }

    return {
      externalId: row.id || null,
      messages,
      metadata,
    };
  });
}

function parseMultiRowFormat(rows: MultiRowRecord[]): ParsedChat[] {
  const chatMap = new Map<string, ChatMessage[]>();
  const order: string[] = [];

  for (const row of rows) {
    const chatId = row.chat_id?.trim();
    const role = row.role?.trim().toLowerCase();
    const content = row.content?.trim();

    if (!chatId || !role || !content) continue;

    if (!chatMap.has(chatId)) {
      chatMap.set(chatId, []);
      order.push(chatId);
    }

    chatMap.get(chatId)!.push({
      role: role as ChatMessage["role"],
      content,
    });
  }

  return order.map((chatId) => ({
    externalId: chatId,
    messages: chatMap.get(chatId)!,
    metadata: null,
  }));
}
