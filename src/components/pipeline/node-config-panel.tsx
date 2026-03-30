"use client";

import { useState, useEffect } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import type { Node } from "@xyflow/react";
import { DeepEvalConfigPanel } from "./deepeval-config-panel";

interface NodeConfigPanelProps {
  node: Node;
  onUpdate: (nodeId: string, data: Record<string, unknown>) => void;
  onClose: () => void;
}

export function NodeConfigPanel({
  node,
  onUpdate,
  onClose,
}: NodeConfigPanelProps) {
  // Dispatch deepeval nodes to their own config panel
  if (node.type === "deepeval") {
    return (
      <DeepEvalConfigPanel node={node} onUpdate={onUpdate} onClose={onClose} />
    );
  }

  const [label, setLabel] = useState(node.data?.label as string || "");
  const [prompt, setPrompt] = useState(node.data?.judgePrompt as string || "");
  const [scaleDesc, setScaleDesc] = useState(
    (node.data?.scoringCriteria as Record<string, unknown>)?.scaleDescription as string || "1-10"
  );
  const [scaleMin, setScaleMin] = useState(
    (node.data?.scoringCriteria as Record<string, unknown>)?.scaleMin as number ?? 1
  );
  const [scaleMax, setScaleMax] = useState(
    (node.data?.scoringCriteria as Record<string, unknown>)?.scaleMax as number ?? 10
  );
  const [rubric, setRubric] = useState<
    Array<{ scoreRange: string; label: string; description: string }>
  >(
    ((node.data?.scoringCriteria as Record<string, unknown>)?.rubric as Array<{
      scoreRange: string;
      label: string;
      description: string;
    }>) || [
      { scoreRange: "1-3", label: "Poor", description: "Significant issues found" },
      { scoreRange: "4-6", label: "Acceptable", description: "Meets basic standards" },
      { scoreRange: "7-10", label: "Excellent", description: "High quality response" },
    ]
  );
  const [classification, setClassification] = useState(
    (node.data?.classification as string) || "good"
  );

  useEffect(() => {
    setLabel(node.data?.label as string || "");
    setPrompt(node.data?.judgePrompt as string || "");
    const sc = node.data?.scoringCriteria as Record<string, unknown>;
    if (sc) {
      setScaleDesc(sc.scaleDescription as string || "1-10");
      setScaleMin(sc.scaleMin as number ?? 1);
      setScaleMax(sc.scaleMax as number ?? 10);
      setRubric(
        (sc.rubric as Array<{
          scoreRange: string;
          label: string;
          description: string;
        }>) || []
      );
    }
    setClassification((node.data?.classification as string) || "good");
  }, [node.id, node.data]);

  const save = () => {
    if (node.type === "judge") {
      onUpdate(node.id, {
        label,
        judgePrompt: prompt,
        scoringCriteria: {
          scaleDescription: scaleDesc,
          scaleMin,
          scaleMax,
          rubric,
        },
      });
    } else if (node.type === "classify") {
      onUpdate(node.id, { label, classification });
    }
  };

  return (
    <div className="absolute right-0 top-0 z-50 flex h-full w-96 flex-col border-l bg-background shadow-lg">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="font-semibold">
          {node.type === "judge" ? "Judge Node" : "Classify Node"} Config
        </h3>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-2">
          <Label>Label</Label>
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Node name"
          />
        </div>

        {node.type === "judge" && (
          <>
            <Separator />
            <div className="space-y-2">
              <Label>Judge Prompt</Label>
              <p className="text-xs text-muted-foreground">
                Variables: {"{{chat_transcript}}"}, {"{{expected_output}}"}, {"{{metadata}}"}
              </p>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={`Evaluate the following chat transcript for factual accuracy:\n\n{{chat_transcript}}`}
                rows={8}
                className="font-mono text-sm"
              />
            </div>

            <Separator />
            <div className="space-y-2">
              <Label>Scoring Scale</Label>
              <div className="flex gap-2">
                <div className="flex-1 space-y-1">
                  <Label className="text-xs">Description</Label>
                  <Input
                    value={scaleDesc}
                    onChange={(e) => setScaleDesc(e.target.value)}
                    placeholder="1-10"
                  />
                </div>
                <div className="w-20 space-y-1">
                  <Label className="text-xs">Min</Label>
                  <Input
                    type="number"
                    value={scaleMin}
                    onChange={(e) => setScaleMin(Number(e.target.value))}
                  />
                </div>
                <div className="w-20 space-y-1">
                  <Label className="text-xs">Max</Label>
                  <Input
                    type="number"
                    value={scaleMax}
                    onChange={(e) => setScaleMax(Number(e.target.value))}
                  />
                </div>
              </div>
            </div>

            <Separator />
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Rubric</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setRubric([
                      ...rubric,
                      { scoreRange: "", label: "", description: "" },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Add
                </Button>
              </div>
              {rubric.map((item, i) => (
                <div
                  key={i}
                  className="space-y-2 rounded border p-3"
                >
                  <div className="flex gap-2">
                    <Input
                      value={item.scoreRange}
                      onChange={(e) => {
                        const updated = [...rubric];
                        updated[i] = { ...updated[i], scoreRange: e.target.value };
                        setRubric(updated);
                      }}
                      placeholder="1-3"
                      className="w-20"
                    />
                    <Input
                      value={item.label}
                      onChange={(e) => {
                        const updated = [...rubric];
                        updated[i] = { ...updated[i], label: e.target.value };
                        setRubric(updated);
                      }}
                      placeholder="Poor"
                      className="flex-1"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setRubric(rubric.filter((_, j) => j !== i))
                      }
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                  <Textarea
                    value={item.description}
                    onChange={(e) => {
                      const updated = [...rubric];
                      updated[i] = { ...updated[i], description: e.target.value };
                      setRubric(updated);
                    }}
                    placeholder="Description of what this score means"
                    rows={2}
                    className="text-sm"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {node.type === "classify" && (
          <>
            <Separator />
            <div className="space-y-2">
              <Label>Classification</Label>
              <Select
                value={classification}
                onValueChange={setClassification}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="good">Good (Green)</SelectItem>
                  <SelectItem value="neutral">Neutral (Amber)</SelectItem>
                  <SelectItem value="poor">Poor (Red)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}
      </div>

      <div className="border-t p-4">
        <Button onClick={save} className="w-full">
          Save Changes
        </Button>
      </div>
    </div>
  );
}
