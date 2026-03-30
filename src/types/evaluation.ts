export type RunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type Classification = "good" | "neutral" | "poor";

export interface RunSummary {
  good: number;
  neutral: number;
  poor: number;
}

export interface RunProgress {
  status: RunStatus;
  processedChats: number;
  totalChats: number;
  summary: RunSummary | null;
}
