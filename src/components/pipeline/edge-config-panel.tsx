"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Edge } from "@xyflow/react";

interface EdgeConfigPanelProps {
  edge: Edge;
  onUpdate: (
    edgeId: string,
    data: { condition: { operator: string; value?: number; valueTo?: number } }
  ) => void;
  onClose: () => void;
}

export function EdgeConfigPanel({
  edge,
  onUpdate,
  onClose,
}: EdgeConfigPanelProps) {
  const condition = edge.data?.condition as
    | { operator: string; value?: number; valueTo?: number }
    | undefined;

  const [operator, setOperator] = useState(condition?.operator || "default");
  const [value, setValue] = useState(condition?.value ?? 0.7);
  const [valueTo, setValueTo] = useState(condition?.valueTo ?? 1.0);

  useEffect(() => {
    const c = edge.data?.condition as
      | { operator: string; value?: number; valueTo?: number }
      | undefined;
    setOperator(c?.operator || "default");
    setValue(c?.value ?? 0.7);
    setValueTo(c?.valueTo ?? 1.0);
  }, [edge.id, edge.data]);

  const save = () => {
    onUpdate(edge.id, {
      condition: {
        operator,
        ...(operator !== "default" && { value }),
        ...(operator === "between" && { valueTo }),
      },
    });
  };

  return (
    <div className="absolute right-0 top-0 z-50 flex h-full w-80 flex-col border-l bg-background shadow-lg">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="font-semibold">Edge Condition</h3>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 p-4 space-y-4">
        <div className="space-y-2">
          <Label>Condition Type</Label>
          <Select value={operator} onValueChange={setOperator}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value=">=">Greater than or equal (&gt;=)</SelectItem>
              <SelectItem value=">">Greater than (&gt;)</SelectItem>
              <SelectItem value="<=">Less than or equal (&lt;=)</SelectItem>
              <SelectItem value="<">Less than (&lt;)</SelectItem>
              <SelectItem value="between">Between</SelectItem>
              <SelectItem value="default">Default (fallback)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {operator !== "default" && (
          <div className="space-y-2">
            <Label>
              Threshold {operator === "between" ? "(from)" : ""}{" "}
              <span className="text-muted-foreground">
                ({(value * 100).toFixed(0)}%)
              </span>
            </Label>
            <Input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={value}
              onChange={(e) => setValue(Number(e.target.value))}
            />
          </div>
        )}

        {operator === "between" && (
          <div className="space-y-2">
            <Label>
              Threshold (to){" "}
              <span className="text-muted-foreground">
                ({(valueTo * 100).toFixed(0)}%)
              </span>
            </Label>
            <Input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={valueTo}
              onChange={(e) => setValueTo(Number(e.target.value))}
            />
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Values are normalized scores from 0.0 (lowest) to 1.0 (highest).
          The &quot;default&quot; condition acts as a fallback when no other edge
          matches.
        </p>
      </div>

      <div className="border-t p-4">
        <Button onClick={save} className="w-full">
          Save Condition
        </Button>
      </div>
    </div>
  );
}
