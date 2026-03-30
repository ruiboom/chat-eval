"use client";

import { useState, useCallback, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  Panel,
  ConnectionMode,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Save, CheckCircle, AlertTriangle, Plus, Scale, Tag, CircleStop, FileCode, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { StartNode } from "./start-node";
import { JudgeNode } from "./judge-node";
import { ClassifyNode } from "./classify-node";
import { EndNode } from "./end-node";
import { DeepEvalNode } from "./deepeval-node";
import { ConditionalEdge } from "./conditional-edge";
import { NodeConfigPanel } from "./node-config-panel";
import { EdgeConfigPanel } from "./edge-config-panel";
import { validatePipeline, type ValidationResult } from "./pipeline-validator";
import { toast } from "sonner";
import { generateId } from "@/lib/utils/id";
import type { PipelineDefinition } from "@/types/pipeline";
import { generatePythonScript } from "@/lib/pipeline/python-export";

const nodeTypes: NodeTypes = {
  start: StartNode,
  judge: JudgeNode,
  deepeval: DeepEvalNode,
  classify: ClassifyNode,
  end: EndNode,
};

const edgeTypes: EdgeTypes = {
  conditional: ConditionalEdge,
};

interface PipelineCanvasProps {
  projectId: string;
  pipelineId: string | null;
  initialName: string;
  initialDefinition: PipelineDefinition | null;
  onSaved: (pipelineId: string) => void;
}

function createDefaultNodes(): Node[] {
  return [
    {
      id: `start-${generateId()}`,
      type: "start",
      position: { x: 300, y: 50 },
      data: { label: "Start" },
      deletable: false,
    },
  ];
}

export function PipelineCanvas({
  projectId,
  pipelineId,
  initialName,
  initialDefinition,
  onSaved,
}: PipelineCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(
    initialDefinition
      ? initialDefinition.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          data: n.type === "judge"
            ? { label: n.label, ...n.data }
            : n.type === "classify"
              ? { label: n.label, ...n.data }
              : n.type === "deepeval"
                ? { label: n.label, ...n.data }
                : { label: n.label },
          deletable: n.type !== "start",
        }))
      : createDefaultNodes()
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    initialDefinition
      ? initialDefinition.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          type: "conditional" as const,
          data: e.condition ? { condition: e.condition } : {},
        }))
      : []
  );

  const [name, setName] = useState(initialName || "New Pipeline");
  const [saving, setSaving] = useState(false);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const idCounter = useRef(1);

  const connectingRef = useRef(false);

  const onConnectStart = useCallback(() => {
    connectingRef.current = true;
  }, []);

  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target) return;
      setEdges((eds) => [
        ...eds,
        {
          id: `e-${generateId()}`,
          source: params.source,
          target: params.target,
        },
      ]);
    },
    [setEdges]
  );

  const onConnectEnd = useCallback(() => {
    setTimeout(() => {
      connectingRef.current = false;
    }, 100);
  }, []);

  const addJudgeNode = () => {
    idCounter.current++;
    const newNode: Node = {
      id: `judge-${generateId()}`,
      type: "judge",
      position: { x: 250, y: 150 + nodes.length * 100 },
      data: {
        label: `Judge ${idCounter.current}`,
        judgePrompt: "",
        scoringCriteria: {
          scaleDescription: "1-10",
          scaleMin: 1,
          scaleMax: 10,
          rubric: [
            { scoreRange: "1-3", label: "Poor", description: "Significant issues" },
            { scoreRange: "4-6", label: "Acceptable", description: "Meets basic standards" },
            { scoreRange: "7-10", label: "Excellent", description: "High quality" },
          ],
        },
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const addClassifyNode = (classification: "good" | "neutral" | "poor") => {
    const labels = { good: "Good", neutral: "Neutral", poor: "Poor" };
    const newNode: Node = {
      id: `classify-${generateId()}`,
      type: "classify",
      position: {
        x: classification === "good"
          ? 100
          : classification === "neutral"
            ? 300
            : 500,
        y: 150 + nodes.length * 100,
      },
      data: {
        label: labels[classification],
        classification,
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const addDeepEvalNode = () => {
    idCounter.current++;
    const newNode: Node = {
      id: `deepeval-${generateId()}`,
      type: "deepeval",
      position: { x: 250, y: 150 + nodes.length * 100 },
      data: {
        label: `DeepEval ${idCounter.current}`,
        metrics: [],
        fieldMapping: {
          input: "last_user_message",
          actualOutput: "last_assistant_message",
        },
        aggregation: "average",
        testCaseMode: "single_turn",
      },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const addEndNode = () => {
    const newNode: Node = {
      id: `end-${generateId()}`,
      type: "end",
      position: { x: 300, y: 150 + nodes.length * 100 },
      data: { label: "End" },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const handleNodeUpdate = (nodeId: string, data: Record<string, unknown>) => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n
      )
    );
    setSelectedNode(null);
  };

  const handleEdgeUpdate = (
    edgeId: string,
    data: { condition: { operator: string; value?: number; valueTo?: number } }
  ) => {
    setEdges((eds) =>
      eds.map((e) => {
        if (e.id !== edgeId) return e;
        return { ...e, data: { ...e.data, ...data } } as typeof e;
      })
    );
    setSelectedEdge(null);
  };

  const handleValidate = () => {
    const result = validatePipeline(nodes, edges);
    setValidation(result);
    if (result.valid) {
      toast.success("Pipeline is valid");
    } else {
      toast.error(`${result.errors.length} validation error(s)`);
    }
  };

  const handleSave = async () => {
    const result = validatePipeline(nodes, edges);
    if (!result.valid) {
      setValidation(result);
      toast.error("Fix validation errors before saving");
      return;
    }

    setSaving(true);
    try {
      const definition: PipelineDefinition = {
        nodes: nodes.map((n) => ({
          id: n.id,
          type: n.type as "start" | "judge" | "classify" | "end" | "deepeval",
          position: n.position,
          label: (n.data?.label as string) || "",
          ...(n.type === "judge" && {
            data: {
              judgePrompt: n.data?.judgePrompt as string || "",
              scoringCriteria: n.data?.scoringCriteria as PipelineDefinition["nodes"][0] extends { data: infer D } ? D extends { scoringCriteria: infer S } ? S : never : never,
            },
          }),
          ...(n.type === "classify" && {
            data: {
              classification: (n.data?.classification as "good" | "neutral" | "poor") || "good",
            },
          }),
          ...(n.type === "deepeval" && {
            data: {
              metrics: n.data?.metrics || [],
              fieldMapping: n.data?.fieldMapping || { input: "last_user_message", actualOutput: "last_assistant_message" },
              aggregation: n.data?.aggregation || "average",
              testCaseMode: n.data?.testCaseMode || "single_turn",
              ...(n.data?.modelOverride ? { modelOverride: n.data.modelOverride } : {}),
            },
          }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        })) as any,
        edges: edges.map((e) => {
          const edgeData = e.data as Record<string, unknown> | undefined;
          return {
            id: e.id,
            source: e.source,
            target: e.target,
            ...(edgeData?.condition ? { condition: edgeData.condition } : {}),
          };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        }) as any,
      };

      const url = pipelineId
        ? `/api/pipelines/${pipelineId}`
        : "/api/pipelines";
      const method = pipelineId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          name,
          definition,
        }),
      });

      if (!res.ok) throw new Error("Save failed");

      const data = await res.json();
      toast.success("Pipeline saved");
      onSaved(data.id || pipelineId);
    } catch {
      toast.error("Failed to save pipeline");
    } finally {
      setSaving(false);
    }
  };

  const handleExportPython = () => {
    const result = validatePipeline(nodes, edges);
    if (!result.valid) {
      setValidation(result);
      toast.error("Fix validation errors before exporting");
      return;
    }

    try {
      // Build definition the same way as handleSave
      const definition: PipelineDefinition = {
        nodes: nodes.map((n) => ({
          id: n.id,
          type: n.type as "start" | "judge" | "classify" | "end" | "deepeval",
          position: n.position,
          label: (n.data?.label as string) || "",
          ...(n.type === "judge" && {
            data: {
              judgePrompt: (n.data?.judgePrompt as string) || "",
              scoringCriteria: n.data?.scoringCriteria,
            },
          }),
          ...(n.type === "classify" && {
            data: {
              classification: (n.data?.classification as "good" | "neutral" | "poor") || "good",
            },
          }),
          ...(n.type === "deepeval" && {
            data: {
              metrics: n.data?.metrics || [],
              fieldMapping: n.data?.fieldMapping || { input: "last_user_message", actualOutput: "last_assistant_message" },
              aggregation: n.data?.aggregation || "average",
              testCaseMode: n.data?.testCaseMode || "single_turn",
              ...(n.data?.modelOverride ? { modelOverride: n.data.modelOverride } : {}),
            },
          }),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        })) as any,
        edges: edges.map((e) => {
          const edgeData = e.data as Record<string, unknown> | undefined;
          return {
            id: e.id,
            source: e.source,
            target: e.target,
            ...(edgeData?.condition ? { condition: edgeData.condition } : {}),
          };
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        }) as any,
      };

      const script = generatePythonScript(name, definition);
      const blob = new Blob([script], { type: "text/x-python" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_pipeline.py`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("Python script exported");
    } catch (err) {
      toast.error("Failed to generate Python script");
      console.error(err);
    }
  };

  return (
    <div className="relative h-[calc(100vh-12rem)]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnectStart={onConnectStart}
        onConnect={onConnect}
        onConnectEnd={onConnectEnd}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodeClick={(_, node) => {
          if (connectingRef.current) return;
          if (node.type !== "start" && node.type !== "end") {
            setSelectedNode(node);
            setSelectedEdge(null);
          }
        }}
        onEdgeClick={(_, edge) => {
          setSelectedEdge(edge);
          setSelectedNode(null);
        }}
        onPaneClick={() => {
          setSelectedNode(null);
          setSelectedEdge(null);
        }}
        fitView
      >
        <Background />
        <Controls />
        <MiniMap />

        <Panel position="top-left" className="flex items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-64 bg-background"
            placeholder="Pipeline name"
          />
        </Panel>

        <Panel position="top-right" className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="mr-1 h-3 w-3" />
                Add Node
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={addJudgeNode}>
                <Scale className="mr-2 h-4 w-4 text-blue-500" />
                Judge Node
              </DropdownMenuItem>
              <DropdownMenuItem onClick={addDeepEvalNode}>
                <FlaskConical className="mr-2 h-4 w-4 text-purple-500" />
                DeepEval Node
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Classify
              </DropdownMenuLabel>
              <DropdownMenuItem onClick={() => addClassifyNode("good")}>
                <Tag className="mr-2 h-4 w-4 text-green-500" />
                Good
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => addClassifyNode("neutral")}>
                <Tag className="mr-2 h-4 w-4 text-amber-500" />
                Neutral
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => addClassifyNode("poor")}>
                <Tag className="mr-2 h-4 w-4 text-red-500" />
                Poor
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={addEndNode}>
                <CircleStop className="mr-2 h-4 w-4 text-zinc-500" />
                End
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={handleValidate}>
            <CheckCircle className="mr-1 h-3 w-3" />
            Validate
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportPython}>
            <FileCode className="mr-1 h-3 w-3" />
            Python
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            <Save className="mr-1 h-3 w-3" />
            {saving ? "Saving..." : "Save"}
          </Button>
        </Panel>

        {validation && !validation.valid && (
          <Panel position="bottom-left" className="max-w-md">
            <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-destructive">
                <AlertTriangle className="h-4 w-4" />
                Validation Errors
              </div>
              <ul className="space-y-1 text-xs text-destructive">
                {validation.errors.map((err, i) => (
                  <li key={i}>- {err}</li>
                ))}
              </ul>
            </div>
          </Panel>
        )}
      </ReactFlow>

      {selectedNode && (
        <NodeConfigPanel
          node={selectedNode}
          onUpdate={handleNodeUpdate}
          onClose={() => setSelectedNode(null)}
        />
      )}

      {selectedEdge && (
        <EdgeConfigPanel
          edge={selectedEdge}
          onUpdate={handleEdgeUpdate}
          onClose={() => setSelectedEdge(null)}
        />
      )}
    </div>
  );
}
