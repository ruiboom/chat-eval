"use client";

import { useEffect, useState } from "react";
import { Progress } from "@/components/ui/progress";

interface RunProgressProps {
  runId: string;
  onComplete: () => void;
}

export function RunProgress({ runId, onComplete }: RunProgressProps) {
  const [processed, setProcessed] = useState(0);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("pending");

  useEffect(() => {
    const eventSource = new EventSource(
      `/api/evaluations/${runId}/stream`
    );

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setProcessed(data.processed);
      setTotal(data.total);
      setStatus(data.status);

      if (data.status === "completed" || data.status === "failed") {
        eventSource.close();
        onComplete();
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
    };

    return () => eventSource.close();
  }, [runId, onComplete]);

  const percentage = total > 0 ? (processed / total) * 100 : 0;

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-medium">
          {status === "pending"
            ? "Starting evaluation..."
            : status === "running"
              ? "Evaluating chats..."
              : status === "completed"
                ? "Evaluation complete"
                : "Evaluation failed"}
        </span>
        <span className="text-muted-foreground">
          {processed}/{total} chats
        </span>
      </div>
      <Progress value={percentage} />
    </div>
  );
}
