"use client";

import { useState, useEffect } from "react";
import { X, Plus, Trash2, ChevronDown, ChevronUp, AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import type { Node } from "@xyflow/react";
import type {
  DeepEvalMetricType,
  DeepEvalMetricConfig,
  DeepEvalFieldMapping,
  FieldSource,
  ScoreAggregation,
  TestCaseMode,
} from "@/types/pipeline";

// ─── Metric metadata ────────────────────────────────────────

interface MetricMeta {
  label: string;
  category: "single_turn" | "conversational" | "both";
  requiresExpectedOutput?: boolean;
  requiresRetrievalContext?: boolean;
  description: string;
}

const METRIC_META: Record<DeepEvalMetricType, MetricMeta> = {
  answer_relevancy: {
    label: "Answer Relevancy",
    category: "single_turn",
    description: "Measures how relevant the response is to the input",
  },
  faithfulness: {
    label: "Faithfulness",
    category: "single_turn",
    requiresRetrievalContext: true,
    description: "Evaluates if the response is faithful to the retrieval context",
  },
  hallucination: {
    label: "Hallucination",
    category: "single_turn",
    description: "Detects hallucinated content in the response",
  },
  bias: {
    label: "Bias",
    category: "single_turn",
    description: "Detects biased content in the response",
  },
  toxicity: {
    label: "Toxicity",
    category: "single_turn",
    description: "Detects toxic content in the response",
  },
  g_eval: {
    label: "G-Eval (Custom)",
    category: "both",
    description: "Custom evaluation criteria with LLM-as-a-judge",
  },
  summarization: {
    label: "Summarization",
    category: "single_turn",
    description: "Evaluates summary quality",
  },
  conversation_completeness: {
    label: "Conversation Completeness",
    category: "conversational",
    description: "Evaluates if the conversation achieved its goal",
  },
  conversation_relevancy: {
    label: "Conversation Relevancy",
    category: "conversational",
    description: "Evaluates relevancy of responses in conversation",
  },
  role_adherence: {
    label: "Role Adherence",
    category: "conversational",
    description: "Evaluates if the assistant stayed in role",
  },
  knowledge_retention: {
    label: "Knowledge Retention",
    category: "conversational",
    description: "Evaluates if context was retained across turns",
  },
};

// ─── Field source helpers ────────────────────────────────────

function fieldSourceToString(source: FieldSource): string {
  if (typeof source === "string") return source;
  return `metadata:${source.metadataField}`;
}

function stringToFieldSource(value: string): FieldSource {
  if (value.startsWith("metadata:")) {
    return { metadataField: value.replace("metadata:", "") };
  }
  return value as FieldSource;
}

// ─── Props ───────────────────────────────────────────────────

interface DeepEvalConfigPanelProps {
  node: Node;
  onUpdate: (nodeId: string, data: Record<string, unknown>) => void;
  onClose: () => void;
}

export function DeepEvalConfigPanel({
  node,
  onUpdate,
  onClose,
}: DeepEvalConfigPanelProps) {
  const [label, setLabel] = useState(
    (node.data?.label as string) || "DeepEval"
  );
  const [testCaseMode, setTestCaseMode] = useState<TestCaseMode>(
    (node.data?.testCaseMode as TestCaseMode) || "single_turn"
  );
  const [metrics, setMetrics] = useState<DeepEvalMetricConfig[]>(
    (node.data?.metrics as DeepEvalMetricConfig[]) || []
  );
  const [fieldMapping, setFieldMapping] = useState<DeepEvalFieldMapping>(
    (node.data?.fieldMapping as DeepEvalFieldMapping) || {
      input: "last_user_message",
      actualOutput: "last_assistant_message",
    }
  );
  const [aggregation, setAggregation] = useState<ScoreAggregation>(
    (node.data?.aggregation as ScoreAggregation) || "average"
  );
  const [modelOverride, setModelOverride] = useState(
    (node.data?.modelOverride as string) || ""
  );

  // Track expanded metric cards
  const [expandedMetric, setExpandedMetric] = useState<number | null>(null);

  // Custom metadata field inputs
  const [customInputField, setCustomInputField] = useState("");
  const [customOutputField, setCustomOutputField] = useState("");
  const [customExpectedField, setCustomExpectedField] = useState("");
  const [customRetrievalField, setCustomRetrievalField] = useState("");

  // Health check
  const [pythonStatus, setPythonStatus] = useState<{
    available: boolean;
    version?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/deepeval/health")
      .then((r) => r.json())
      .then(setPythonStatus)
      .catch(() => setPythonStatus({ available: false, error: "Could not reach health endpoint" }));
  }, []);

  // Sync state when node changes
  useEffect(() => {
    setLabel((node.data?.label as string) || "DeepEval");
    setTestCaseMode((node.data?.testCaseMode as TestCaseMode) || "single_turn");
    setMetrics((node.data?.metrics as DeepEvalMetricConfig[]) || []);
    setFieldMapping(
      (node.data?.fieldMapping as DeepEvalFieldMapping) || {
        input: "last_user_message",
        actualOutput: "last_assistant_message",
      }
    );
    setAggregation((node.data?.aggregation as ScoreAggregation) || "average");
    setModelOverride((node.data?.modelOverride as string) || "");
  }, [node.id, node.data]);

  // Get available metrics for current mode
  const availableMetrics = Object.entries(METRIC_META).filter(
    ([, meta]) => meta.category === testCaseMode || meta.category === "both"
  );

  const addMetric = (type: DeepEvalMetricType) => {
    setMetrics((prev) => [
      ...prev,
      {
        type,
        threshold: 0.5,
        weight: 1.0,
        ...(type === "g_eval"
          ? { gevalCriteria: "", gevalSteps: [] }
          : {}),
      },
    ]);
    setExpandedMetric(metrics.length);
  };

  const removeMetric = (index: number) => {
    setMetrics((prev) => prev.filter((_, i) => i !== index));
    setExpandedMetric(null);
  };

  const updateMetric = (index: number, updates: Partial<DeepEvalMetricConfig>) => {
    setMetrics((prev) =>
      prev.map((m, i) => (i === index ? { ...m, ...updates } : m))
    );
  };

  const save = () => {
    onUpdate(node.id, {
      label,
      metrics,
      fieldMapping,
      aggregation,
      testCaseMode,
      modelOverride: modelOverride || undefined,
    });
  };

  return (
    <div className="absolute right-0 top-0 z-50 flex h-full w-96 flex-col border-l bg-background shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="font-semibold text-purple-600">DeepEval Config</h3>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Python Status */}
        {pythonStatus && (
          <div
            className={`flex items-start gap-2 rounded-lg border p-2 text-xs ${
              pythonStatus.available
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {pythonStatus.available ? (
              <>
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
                <span>DeepEval v{pythonStatus.version} detected</span>
              </>
            ) : (
              <>
                <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>
                  DeepEval not found.
                  <br />
                  Install: <code className="font-mono">pip install deepeval</code>
                </span>
              </>
            )}
          </div>
        )}

        {/* Label */}
        <div className="space-y-2">
          <Label>Label</Label>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Node name"
          />
        </div>

        <Separator />

        {/* Test Case Mode */}
        <div className="space-y-2">
          <Label>Test Case Mode</Label>
          <Select
            value={testCaseMode}
            onValueChange={(v) => {
              setTestCaseMode(v as TestCaseMode);
              // Filter out incompatible metrics
              setMetrics((prev) =>
                prev.filter((m) => {
                  const meta = METRIC_META[m.type];
                  return meta.category === v || meta.category === "both";
                })
              );
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="single_turn">Single Turn</SelectItem>
              <SelectItem value="conversational">Conversational (Multi-Turn)</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {testCaseMode === "single_turn"
              ? "Evaluates individual input/output pairs"
              : "Evaluates the full conversation flow"}
          </p>
        </div>

        <Separator />

        {/* Metrics */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Metrics ({metrics.length})</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-xs">
                  <Plus className="mr-1 h-3 w-3" />
                  Add Metric
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {testCaseMode === "single_turn" ? (
                  <>
                    <DropdownMenuLabel>Single Turn Metrics</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {availableMetrics
                        .filter(([, m]) => m.category === "single_turn")
                        .map(([key, meta]) => (
                          <DropdownMenuItem
                            key={key}
                            onClick={() => addMetric(key as DeepEvalMetricType)}
                          >
                            {meta.label}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Custom</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {availableMetrics
                        .filter(([, m]) => m.category === "both")
                        .map(([key, meta]) => (
                          <DropdownMenuItem
                            key={key}
                            onClick={() => addMetric(key as DeepEvalMetricType)}
                          >
                            {meta.label}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                  </>
                ) : (
                  <>
                    <DropdownMenuLabel>Conversational Metrics</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {availableMetrics
                        .filter(([, m]) => m.category === "conversational")
                        .map(([key, meta]) => (
                          <DropdownMenuItem
                            key={key}
                            onClick={() => addMetric(key as DeepEvalMetricType)}
                          >
                            {meta.label}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Custom</DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {availableMetrics
                        .filter(([, m]) => m.category === "both")
                        .map(([key, meta]) => (
                          <DropdownMenuItem
                            key={key}
                            onClick={() => addMetric(key as DeepEvalMetricType)}
                          >
                            {meta.label}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {metrics.length === 0 && (
            <p className="py-3 text-center text-xs text-muted-foreground">
              No metrics added yet. Use the dropdown above to add metrics.
            </p>
          )}

          {metrics.map((metric, i) => {
            const meta = METRIC_META[metric.type];
            const isExpanded = expandedMetric === i;

            return (
              <div
                key={i}
                className="rounded-lg border bg-card"
              >
                {/* Metric header */}
                <div
                  className="flex cursor-pointer items-center justify-between px-3 py-2"
                  onClick={() => setExpandedMetric(isExpanded ? null : i)}
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="bg-purple-100 text-purple-700 text-xs">
                      {meta?.label || metric.type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {(metric.threshold * 100).toFixed(0)}% threshold
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeMetric(i);
                      }}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </div>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="border-t px-3 py-3 space-y-3">
                    <p className="text-xs text-muted-foreground">
                      {meta?.description}
                    </p>

                    {/* Threshold */}
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Threshold: {(metric.threshold * 100).toFixed(0)}%
                      </Label>
                      <Slider
                        value={[metric.threshold]}
                        onValueChange={([v]) =>
                          updateMetric(i, { threshold: v })
                        }
                        min={0}
                        max={1}
                        step={0.05}
                        className="py-1"
                      />
                    </div>

                    {/* Weight */}
                    <div className="space-y-1">
                      <Label className="text-xs">Weight</Label>
                      <Input
                        type="number"
                        value={metric.weight}
                        onChange={(e) =>
                          updateMetric(i, {
                            weight: parseFloat(e.target.value) || 1,
                          })
                        }
                        min={0.1}
                        max={10}
                        step={0.1}
                        className="h-8 text-xs"
                      />
                    </div>

                    {/* GEval-specific fields */}
                    {metric.type === "g_eval" && (
                      <>
                        <div className="space-y-1">
                          <Label className="text-xs">Evaluation Criteria</Label>
                          <Textarea
                            value={metric.gevalCriteria || ""}
                            onChange={(e) =>
                              updateMetric(i, {
                                gevalCriteria: e.target.value,
                              })
                            }
                            placeholder="Determine if the response is accurate and helpful..."
                            rows={3}
                            className="text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">
                            Evaluation Steps (one per line)
                          </Label>
                          <Textarea
                            value={(metric.gevalSteps || []).join("\n")}
                            onChange={(e) =>
                              updateMetric(i, {
                                gevalSteps: e.target.value
                                  .split("\n")
                                  .filter((s) => s.trim()),
                              })
                            }
                            placeholder={"Check if the response addresses the question\nVerify factual accuracy\nAssess clarity and helpfulness"}
                            rows={3}
                            className="text-xs"
                          />
                        </div>
                      </>
                    )}

                    {/* Requirement hints */}
                    {meta?.requiresRetrievalContext && (
                      <p className="text-xs text-amber-600">
                        This metric requires retrieval context mapping below.
                      </p>
                    )}
                    {meta?.requiresExpectedOutput && (
                      <p className="text-xs text-amber-600">
                        This metric requires expected output mapping below.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <Separator />

        {/* Field Mapping */}
        <div className="space-y-3">
          <Label>Field Mapping</Label>
          <p className="text-xs text-muted-foreground">
            Map your chat data to DeepEval test case fields
          </p>

          {/* Input */}
          <div className="space-y-1">
            <Label className="text-xs">Input (user query)</Label>
            <Select
              value={fieldSourceToString(fieldMapping.input)}
              onValueChange={(v) => {
                if (v === "custom_metadata") return;
                setFieldMapping((prev) => ({
                  ...prev,
                  input: stringToFieldSource(v),
                }));
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="last_user_message">Last User Message</SelectItem>
                <SelectItem value="full_transcript">Full Transcript</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-1">
              <Input
                value={customInputField}
                onChange={(e) => setCustomInputField(e.target.value)}
                placeholder="Or metadata field name..."
                className="h-7 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2"
                disabled={!customInputField}
                onClick={() => {
                  setFieldMapping((prev) => ({
                    ...prev,
                    input: { metadataField: customInputField },
                  }));
                  setCustomInputField("");
                }}
              >
                Set
              </Button>
            </div>
          </div>

          {/* Actual Output */}
          <div className="space-y-1">
            <Label className="text-xs">Actual Output (assistant response)</Label>
            <Select
              value={fieldSourceToString(fieldMapping.actualOutput)}
              onValueChange={(v) => {
                if (v === "custom_metadata") return;
                setFieldMapping((prev) => ({
                  ...prev,
                  actualOutput: stringToFieldSource(v),
                }));
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="last_assistant_message">Last Assistant Message</SelectItem>
                <SelectItem value="full_transcript">Full Transcript</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-1">
              <Input
                value={customOutputField}
                onChange={(e) => setCustomOutputField(e.target.value)}
                placeholder="Or metadata field name..."
                className="h-7 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2"
                disabled={!customOutputField}
                onClick={() => {
                  setFieldMapping((prev) => ({
                    ...prev,
                    actualOutput: { metadataField: customOutputField },
                  }));
                  setCustomOutputField("");
                }}
              >
                Set
              </Button>
            </div>
          </div>

          {/* Expected Output (optional) */}
          <div className="space-y-1">
            <Label className="text-xs">Expected Output (optional)</Label>
            <Select
              value={
                fieldMapping.expectedOutput
                  ? fieldSourceToString(fieldMapping.expectedOutput)
                  : "none"
              }
              onValueChange={(v) => {
                if (v === "none") {
                  setFieldMapping((prev) => {
                    const { expectedOutput: _, ...rest } = prev;
                    return rest as DeepEvalFieldMapping;
                  });
                } else {
                  setFieldMapping((prev) => ({
                    ...prev,
                    expectedOutput: stringToFieldSource(v),
                  }));
                }
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not mapped</SelectItem>
                <SelectItem value="metadata_expected_output">
                  metadata.expected_output
                </SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-1">
              <Input
                value={customExpectedField}
                onChange={(e) => setCustomExpectedField(e.target.value)}
                placeholder="Or metadata field name..."
                className="h-7 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2"
                disabled={!customExpectedField}
                onClick={() => {
                  setFieldMapping((prev) => ({
                    ...prev,
                    expectedOutput: { metadataField: customExpectedField },
                  }));
                  setCustomExpectedField("");
                }}
              >
                Set
              </Button>
            </div>
          </div>

          {/* Retrieval Context (optional) */}
          <div className="space-y-1">
            <Label className="text-xs">Retrieval Context (optional)</Label>
            <div className="flex gap-1">
              <Input
                value={
                  fieldMapping.retrievalContext
                    ? fieldMapping.retrievalContext.metadataField
                    : customRetrievalField
                }
                onChange={(e) => {
                  setCustomRetrievalField(e.target.value);
                  if (!e.target.value) {
                    setFieldMapping((prev) => {
                      const { retrievalContext: _, ...rest } = prev;
                      return rest as DeepEvalFieldMapping;
                    });
                  }
                }}
                placeholder="Metadata field name for retrieval context"
                className="h-8 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs px-2"
                disabled={!customRetrievalField}
                onClick={() => {
                  setFieldMapping((prev) => ({
                    ...prev,
                    retrievalContext: { metadataField: customRetrievalField },
                  }));
                  setCustomRetrievalField("");
                }}
              >
                Set
              </Button>
            </div>
            {fieldMapping.retrievalContext && (
              <div className="flex items-center gap-1">
                <Badge variant="secondary" className="text-xs">
                  {fieldMapping.retrievalContext.metadataField}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5"
                  onClick={() =>
                    setFieldMapping((prev) => {
                      const { retrievalContext: _, ...rest } = prev;
                      return rest as DeepEvalFieldMapping;
                    })
                  }
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            )}
          </div>
        </div>

        <Separator />

        {/* Score Aggregation */}
        <div className="space-y-2">
          <Label>Score Aggregation</Label>
          <Select
            value={aggregation}
            onValueChange={(v) => setAggregation(v as ScoreAggregation)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="average">Average (mean of all scores)</SelectItem>
              <SelectItem value="min">Min (strictest — lowest score)</SelectItem>
              <SelectItem value="max">Max (most lenient — highest score)</SelectItem>
              <SelectItem value="weighted">Weighted (uses per-metric weights)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Separator />

        {/* Model Override */}
        <div className="space-y-2">
          <Label>LLM Model (optional)</Label>
          <Input
            value={modelOverride}
            onChange={(e) => setModelOverride(e.target.value)}
            placeholder="claude-sonnet-4-20250514 (default)"
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">
            Anthropic model used by DeepEval metrics. Uses ANTHROPIC_API_KEY from .env.local.
          </p>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t p-4">
        <Button onClick={save} className="w-full">
          Save Changes
        </Button>
      </div>
    </div>
  );
}
