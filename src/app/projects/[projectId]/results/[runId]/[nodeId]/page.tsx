"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ChatTranscript } from "@/components/data/chat-transcript";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/chat";

interface EvalResult {
  id: string;
  score: number;
  rawScore: string | null;
  classification: string;
  commentary: string | null;
  llmLatencyMs: number | null;
  chat: {
    id: string;
    externalId: string | null;
    messages: string;
    metadata: string | null;
  } | null;
}

interface NodeDetail {
  node: {
    id: string;
    label: string;
    type: string;
    judgePrompt: string | null;
  } | null;
  results: EvalResult[];
}

interface DeepEvalCommentaryData {
  aggregation: string;
  metrics: Array<{
    metric: string;
    score: number;
    reason: string;
    passed: boolean;
  }>;
}

function CommentaryDisplay({ commentary }: { commentary: string }) {
  // Try to parse as DeepEval structured JSON
  try {
    const data: DeepEvalCommentaryData = JSON.parse(commentary);
    if (data.metrics && Array.isArray(data.metrics)) {
      return (
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              DeepEval Metrics
            </p>
            <span className="text-xs text-muted-foreground">
              Aggregation: {data.aggregation}
            </span>
          </div>
          {data.metrics.map((m, i) => (
            <div key={i} className="rounded border bg-background p-3 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{m.metric}</span>
                <Badge
                  variant={m.passed ? "default" : "destructive"}
                  className="text-xs"
                >
                  {(m.score * 100).toFixed(0)}%
                </Badge>
              </div>
              {m.reason && (
                <p className="text-xs text-muted-foreground">{m.reason}</p>
              )}
            </div>
          ))}
        </div>
      );
    }
  } catch {
    // Not JSON — fall through to plain text
  }

  return (
    <div className="rounded-lg border bg-muted/30 p-4">
      <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
        Judge Commentary
      </p>
      <p className="whitespace-pre-wrap text-sm">{commentary}</p>
    </div>
  );
}

const classificationColors: Record<string, string> = {
  good: "bg-green-500/10 text-green-600 border-green-500/30",
  neutral: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  poor: "bg-red-500/10 text-red-600 border-red-500/30",
};

export default function NodeDrillDown() {
  const { projectId, runId, nodeId } = useParams<{
    projectId: string;
    runId: string;
    nodeId: string;
  }>();
  const [data, setData] = useState<NodeDetail | null>(null);
  const [selectedResult, setSelectedResult] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/results/${runId}/${nodeId}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        if (d.results.length > 0) setSelectedResult(0);
      });
  }, [runId, nodeId]);

  if (!data) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 w-48 rounded bg-muted" />
        <div className="h-64 rounded bg-muted" />
      </div>
    );
  }

  const current =
    selectedResult !== null ? data.results[selectedResult] : null;
  const messages: ChatMessage[] = current?.chat
    ? JSON.parse(current.chat.messages)
    : [];

  // Summary stats
  const total = data.results.length;
  const good = data.results.filter((r) => r.classification === "good").length;
  const neutral = data.results.filter(
    (r) => r.classification === "neutral"
  ).length;
  const poor = data.results.filter((r) => r.classification === "poor").length;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/projects/${projectId}/results`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to results
        </Link>
        <h2 className="text-2xl font-bold">
          {data.node?.label || "Node Detail"}
        </h2>
        <div className="mt-1 flex items-center gap-3 text-sm text-muted-foreground">
          <span>{total} evaluations</span>
          <span className="text-green-600">{good} good</span>
          <span className="text-amber-600">{neutral} neutral</span>
          <span className="text-red-600">{poor} poor</span>
        </div>
      </div>

      <div className="flex gap-6">
        {/* Results list */}
        <div className="w-72 shrink-0 space-y-1 overflow-y-auto">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            Results
          </p>
          {data.results.map((result, i) => (
            <button
              key={result.id}
              onClick={() => setSelectedResult(i)}
              className={cn(
                "flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm transition-colors",
                i === selectedResult
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              )}
            >
              <span className="truncate">
                {result.chat?.externalId || `Chat ${i + 1}`}
              </span>
              <Badge
                variant="outline"
                className={cn(
                  "ml-2 text-xs",
                  i === selectedResult
                    ? "border-primary-foreground/30 text-primary-foreground"
                    : classificationColors[result.classification]
                )}
              >
                {(result.score * 100).toFixed(0)}%
              </Badge>
            </button>
          ))}
        </div>

        {/* Detail view */}
        {current && (
          <div className="min-w-0 flex-1 space-y-4">
            <div className="flex items-center gap-3">
              <Badge
                className={cn(
                  "text-sm",
                  classificationColors[current.classification]
                )}
              >
                {current.classification.toUpperCase()}
              </Badge>
              <span className="text-lg font-bold">
                Score: {current.rawScore ?? (current.score * 100).toFixed(1) + "%"}
              </span>
              {current.llmLatencyMs && (
                <span className="text-sm text-muted-foreground">
                  {current.llmLatencyMs}ms
                </span>
              )}
            </div>

            {current.commentary && (
              <CommentaryDisplay commentary={current.commentary} />
            )}

            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                Chat Transcript
              </p>
              <ChatTranscript messages={messages} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
