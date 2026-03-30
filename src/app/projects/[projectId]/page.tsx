"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Database, GitBranch, BarChart3 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

interface Project {
  id: string;
  name: string;
  description: string | null;
  goodThreshold: number;
  neutralThreshold: number;
}

export default function ProjectOverview() {
  const { projectId } = useParams<{ projectId: string }>();
  const [project, setProject] = useState<Project | null>(null);

  useEffect(() => {
    fetch(`/api/projects/${projectId}`)
      .then((r) => r.json())
      .then(setProject);
  }, [projectId]);

  if (!project) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-64 rounded bg-muted" />
        <div className="h-4 w-96 rounded bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{project.name}</h1>
        {project.description && (
          <p className="mt-1 text-muted-foreground">{project.description}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Link href={`/projects/${projectId}/data`}>
          <Card className="transition-colors hover:border-primary/30">
            <CardHeader>
              <Database className="mb-2 h-8 w-8 text-muted-foreground" />
              <CardTitle>Data</CardTitle>
              <CardDescription>
                Upload chat batches and manage transcripts
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href={`/projects/${projectId}/pipeline`}>
          <Card className="transition-colors hover:border-primary/30">
            <CardHeader>
              <GitBranch className="mb-2 h-8 w-8 text-muted-foreground" />
              <CardTitle>Pipeline</CardTitle>
              <CardDescription>
                Build evaluation pipelines with LLM-as-a-judge
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
        <Link href={`/projects/${projectId}/results`}>
          <Card className="transition-colors hover:border-primary/30">
            <CardHeader>
              <BarChart3 className="mb-2 h-8 w-8 text-muted-foreground" />
              <CardTitle>Results</CardTitle>
              <CardDescription>
                View evaluation results and drill into details
              </CardDescription>
            </CardHeader>
          </Card>
        </Link>
      </div>
    </div>
  );
}
