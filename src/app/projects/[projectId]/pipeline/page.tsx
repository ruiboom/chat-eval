"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PipelineCanvas } from "@/components/pipeline/pipeline-canvas";
import type { PipelineDefinition } from "@/types/pipeline";

interface Pipeline {
  id: string;
  name: string;
  description: string | null;
  definition: string;
  updatedAt: string;
}

export default function PipelinePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const [pipelineList, setPipelineList] = useState<Pipeline[]>([]);
  const [activePipelineId, setActivePipelineId] = useState<string | null>(null);
  const [activeDefinition, setActiveDefinition] =
    useState<PipelineDefinition | null>(null);
  const [activeName, setActiveName] = useState("New Pipeline");
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);

  useEffect(() => {
    fetch(`/api/pipelines?projectId=${projectId}`)
      .then((r) => r.json())
      .then((data) => {
        setPipelineList(data);
        setLoading(false);
      });
  }, [projectId]);

  const loadPipeline = (pipeline: Pipeline) => {
    setActivePipelineId(pipeline.id);
    setActiveName(pipeline.name);
    setActiveDefinition(JSON.parse(pipeline.definition));
    setShowBuilder(true);
  };

  const createNew = () => {
    setActivePipelineId(null);
    setActiveName("New Pipeline");
    setActiveDefinition(null);
    setShowBuilder(true);
  };

  if (showBuilder) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setShowBuilder(false);
            // Refresh list
            fetch(`/api/pipelines?projectId=${projectId}`)
              .then((r) => r.json())
              .then(setPipelineList);
          }}
        >
          Back to pipelines
        </Button>
        <PipelineCanvas
          projectId={projectId}
          pipelineId={activePipelineId}
          initialName={activeName}
          initialDefinition={activeDefinition}
          onSaved={(id) => {
            setActivePipelineId(id);
          }}
        />
      </div>
    );
  }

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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Pipelines</h2>
          <p className="text-sm text-muted-foreground">
            Build evaluation pipelines with LLM-as-a-judge nodes
          </p>
        </div>
        <Button onClick={createNew}>
          <Plus className="mr-2 h-4 w-4" />
          New Pipeline
        </Button>
      </div>

      {pipelineList.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16">
          <p className="text-lg font-medium">No pipelines yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first evaluation pipeline
          </p>
          <Button className="mt-4" onClick={createNew}>
            <Plus className="mr-2 h-4 w-4" />
            New Pipeline
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {pipelineList.map((pipeline) => (
            <button
              key={pipeline.id}
              onClick={() => loadPipeline(pipeline)}
              className="rounded-lg border p-4 text-left transition-colors hover:border-primary/30 hover:bg-muted/50"
            >
              <p className="font-medium">{pipeline.name}</p>
              {pipeline.description && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {pipeline.description}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Updated {new Date(pipeline.updatedAt).toLocaleDateString()}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
