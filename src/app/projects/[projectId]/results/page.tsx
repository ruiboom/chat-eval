"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Play, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { BatchSummary } from "@/components/results/batch-summary";
import { NodeBreakdown } from "@/components/results/node-breakdown";
import { RunProgress } from "@/components/results/run-progress";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";

interface Batch {
  id: string;
  name: string;
  chatCount: number;
}

interface Pipeline {
  id: string;
  name: string;
}

interface RunResult {
  run: {
    id: string;
    status: string;
    totalChats: number;
    processedChats: number;
    summary: { good: number; neutral: number; poor: number } | null;
  };
  overallSummary: {
    total: number;
    good: number;
    neutral: number;
    poor: number;
  };
  nodeBreakdown: Array<{
    nodeId: string;
    label: string;
    type: string;
    total: number;
    good: number;
    neutral: number;
    poor: number;
  }>;
}

function downloadCsv(runId: string) {
  const link = document.createElement("a");
  link.href = `/api/results/${runId}/export`;
  link.download = `evaluation-results-${runId}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function ResultsPageInner() {
  const { projectId } = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [pipelinesList, setPipelines] = useState<Pipeline[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<string>("");
  const [selectedPipeline, setSelectedPipeline] = useState<string>("");
  const [runningRunId, setRunningRunId] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [loading, setLoading] = useState(true);
  const autoExportedRef = useRef<string | null>(null);
  const initialLoadDone = useRef(false);

  const loadResults = useCallback(async (runId: string, silent = false) => {
    try {
      const res = await fetch(`/api/results/${runId}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setResult(data);
      return data as RunResult;
    } catch {
      if (!silent) toast.error("Failed to load results");
      return null;
    }
  }, []);

  const setRunIdParam = useCallback(
    (runId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("runId", runId);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [searchParams, router]
  );

  // Load batches, pipelines, and restore last results
  useEffect(() => {
    if (initialLoadDone.current) return;
    initialLoadDone.current = true;

    Promise.all([
      fetch(`/api/batches?projectId=${projectId}`).then((r) => r.json()),
      fetch(`/api/pipelines?projectId=${projectId}`).then((r) => r.json()),
    ]).then(([b, p]) => {
      setBatches(b);
      setPipelines(p);
      setLoading(false);
    });

    // Restore results: check URL param first, then fetch latest completed run
    const urlRunId = searchParams.get("runId");
    if (urlRunId) {
      loadResults(urlRunId, true);
    } else {
      fetch(`/api/evaluations/latest?projectId=${projectId}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.run) {
            loadResults(data.run.id, true).then((res) => {
              if (res) setRunIdParam(data.run.id);
            });
          }
        })
        .catch(() => {});
    }
  }, [projectId, searchParams, loadResults, setRunIdParam]);

  const startEvaluation = async () => {
    if (!selectedBatch || !selectedPipeline) {
      toast.error("Select a batch and pipeline first");
      return;
    }

    try {
      const res = await fetch("/api/evaluations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          batchId: selectedBatch,
          pipelineId: selectedPipeline,
        }),
      });

      if (!res.ok) throw new Error();
      const data = await res.json();
      setRunningRunId(data.id);
      setResult(null);
      autoExportedRef.current = null;
      toast.success("Evaluation started");
    } catch {
      toast.error("Failed to start evaluation");
    }
  };

  const handleRunComplete = useCallback(async () => {
    if (runningRunId) {
      const data = await loadResults(runningRunId);
      if (data) {
        setRunIdParam(runningRunId);
        // Auto-export CSV on completion
        if (autoExportedRef.current !== runningRunId) {
          autoExportedRef.current = runningRunId;
          setTimeout(() => {
            downloadCsv(runningRunId);
            toast.success("Results CSV exported automatically");
          }, 500);
        }
      }
      setRunningRunId(null);
    }
  }, [runningRunId, loadResults, setRunIdParam]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="h-32 animate-pulse rounded bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Results</h2>
        <p className="text-sm text-muted-foreground">
          Run evaluations and view results
        </p>
      </div>

      {/* Run controls */}
      <div className="flex items-end gap-4 rounded-lg border p-4">
        <div className="flex-1 space-y-2">
          <Label>Batch</Label>
          <Select value={selectedBatch} onValueChange={setSelectedBatch}>
            <SelectTrigger>
              <SelectValue placeholder="Select a batch..." />
            </SelectTrigger>
            <SelectContent>
              {batches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name} ({b.chatCount} chats)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 space-y-2">
          <Label>Pipeline</Label>
          <Select
            value={selectedPipeline}
            onValueChange={setSelectedPipeline}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a pipeline..." />
            </SelectTrigger>
            <SelectContent>
              {pipelinesList.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          onClick={startEvaluation}
          disabled={
            !selectedBatch || !selectedPipeline || runningRunId !== null
          }
        >
          <Play className="mr-2 h-4 w-4" />
          Run Evaluation
        </Button>
      </div>

      {/* Progress */}
      {runningRunId && (
        <RunProgress runId={runningRunId} onComplete={handleRunComplete} />
      )}

      {/* Results */}
      {result && (
        <>
          <Separator />
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Overall Summary</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  downloadCsv(result.run.id);
                  toast.success("CSV export started");
                }}
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
            <BatchSummary
              total={result.overallSummary.total}
              good={result.overallSummary.good}
              neutral={result.overallSummary.neutral}
              poor={result.overallSummary.poor}
            />

            <div>
              <h3 className="mb-3 text-lg font-semibold">
                Per-Node Breakdown
              </h3>
              <NodeBreakdown
                nodes={result.nodeBreakdown}
                runId={result.run.id}
                projectId={projectId}
              />
            </div>
          </div>
        </>
      )}

      {!runningRunId && !result && (batches.length === 0 || pipelinesList.length === 0) && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16">
          <p className="text-lg font-medium">Not ready yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {batches.length === 0
              ? "Upload some chat data first"
              : "Create an evaluation pipeline first"}
          </p>
        </div>
      )}
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-48 animate-pulse rounded bg-muted" />
          <div className="h-32 animate-pulse rounded bg-muted" />
        </div>
      }
    >
      <ResultsPageInner />
    </Suspense>
  );
}
