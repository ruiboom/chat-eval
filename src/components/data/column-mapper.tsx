"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { ColumnMapping } from "@/lib/csv/parser";

const UNMAPPED = "__none__";

interface ColumnMapperProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  headers: string[];
  previewRows: Record<string, string>[];
  rowCount: number;
  onConfirm: (mapping: ColumnMapping) => void;
}

export function ColumnMapper({
  open,
  onOpenChange,
  headers,
  previewRows,
  rowCount,
  onConfirm,
}: ColumnMapperProps) {
  const [userMessage, setUserMessage] = useState(UNMAPPED);
  const [chatbotResponse, setChatbotResponse] = useState(UNMAPPED);
  const [expectedOutput, setExpectedOutput] = useState(UNMAPPED);
  const [conversationId, setConversationId] = useState(UNMAPPED);

  const canSubmit = userMessage !== UNMAPPED && chatbotResponse !== UNMAPPED;

  const mappedCols = new Set(
    [userMessage, chatbotResponse, expectedOutput, conversationId].filter(
      (v) => v !== UNMAPPED
    )
  );
  const metadataColumns = headers.filter((h) => !mappedCols.has(h));

  const handleSubmit = () => {
    if (!canSubmit) return;
    onConfirm({
      userMessage,
      chatbotResponse,
      ...(expectedOutput !== UNMAPPED && { expectedOutput }),
      ...(conversationId !== UNMAPPED && { conversationId }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col">
        <DialogHeader>
          <DialogTitle>Map CSV Columns</DialogTitle>
          <DialogDescription>
            Found {rowCount} rows and {headers.length} columns. Map your columns
            below.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto pr-1">
          {/* Column mappings — stacked vertically */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <MappingSelect
                label="User message"
                description="The user's input / utterance"
                required
                value={userMessage}
                onChange={setUserMessage}
                headers={headers}
              />
              <MappingSelect
                label="Chatbot response"
                description="The chatbot's actual response"
                required
                value={chatbotResponse}
                onChange={setChatbotResponse}
                headers={headers}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <MappingSelect
                label="Expected output"
                description="Ideal / gold-standard response (optional)"
                value={expectedOutput}
                onChange={setExpectedOutput}
                headers={headers}
              />
              <MappingSelect
                label="Conversation ID"
                description="Groups rows into multi-turn chats (optional)"
                value={conversationId}
                onChange={setConversationId}
                headers={headers}
              />
            </div>
          </div>

          {/* Metadata info */}
          {metadataColumns.length > 0 && (
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                Additional columns (available via {"{{metadata}}"} in prompts)
              </p>
              <div className="flex flex-wrap gap-1">
                {metadataColumns.map((col) => (
                  <Badge key={col} variant="secondary" className="text-xs">
                    {col}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Preview table */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              Preview (first {previewRows.length} rows)
            </p>
            <div className="max-h-44 overflow-auto rounded-lg border">
              <table className="text-xs">
                <thead className="sticky top-0">
                  <tr className="border-b bg-muted">
                    {headers.map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-3 py-2 text-left font-medium"
                      >
                        <span>{h}</span>
                        {h === userMessage && (
                          <Badge className="ml-1.5 bg-blue-500 text-[10px]">
                            user
                          </Badge>
                        )}
                        {h === chatbotResponse && (
                          <Badge className="ml-1.5 bg-purple-500 text-[10px]">
                            bot
                          </Badge>
                        )}
                        {h === expectedOutput && (
                          <Badge className="ml-1.5 bg-green-500 text-[10px]">
                            expected
                          </Badge>
                        )}
                        {h === conversationId && (
                          <Badge className="ml-1.5 bg-amber-500 text-[10px]">
                            id
                          </Badge>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, i) => (
                    <tr key={i} className="border-b last:border-0">
                      {headers.map((h) => (
                        <td
                          key={h}
                          className="max-w-[180px] truncate px-3 py-1.5 text-muted-foreground"
                        >
                          {row[h] || ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <DialogFooter className="pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            Import {rowCount} rows
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MappingSelect({
  label,
  description,
  required,
  value,
  onChange,
  headers,
}: {
  label: string;
  description: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  headers: string[];
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="Select column..." />
        </SelectTrigger>
        <SelectContent>
          {!required && (
            <SelectItem value={UNMAPPED}>
              <span className="text-muted-foreground">None</span>
            </SelectItem>
          )}
          {headers.map((h) => (
            <SelectItem key={h} value={h}>
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}
