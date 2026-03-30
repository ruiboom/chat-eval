"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import type { ChatMessage } from "@/types/chat";

interface PasteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onCreated: () => void;
}

export function PasteDialog({
  open,
  onOpenChange,
  projectId,
  onCreated,
}: PasteDialogProps) {
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parseMessages = (raw: string): ChatMessage[] => {
    // Try JSON first
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Not JSON, try line-based format
    }

    // Parse line-based: "User: message" / "Assistant: message"
    const messages: ChatMessage[] = [];
    const lines = raw.split("\n");
    let currentRole: ChatMessage["role"] | null = null;
    let currentContent: string[] = [];

    for (const line of lines) {
      const userMatch = line.match(/^(user|human|customer):\s*(.*)/i);
      const assistantMatch = line.match(
        /^(assistant|bot|agent|ai):\s*(.*)/i
      );
      const systemMatch = line.match(/^system:\s*(.*)/i);

      const match = userMatch || assistantMatch || systemMatch;
      if (match) {
        if (currentRole && currentContent.length > 0) {
          messages.push({
            role: currentRole,
            content: currentContent.join("\n").trim(),
          });
        }
        currentRole = userMatch
          ? "user"
          : assistantMatch
            ? "assistant"
            : "system";
        currentContent = [match[2] || ""];
      } else if (currentRole) {
        currentContent.push(line);
      }
    }

    if (currentRole && currentContent.length > 0) {
      messages.push({
        role: currentRole,
        content: currentContent.join("\n").trim(),
      });
    }

    return messages;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const messages = parseMessages(text);
    if (messages.length === 0) {
      setError(
        'Could not parse messages. Use JSON array or line format like "User: hello"'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          name: name.trim() || "Pasted chat",
          messages,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save");
      }

      setText("");
      setName("");
      onOpenChange(false);
      onCreated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Paste Chat Dialogue</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="paste-name">Name (optional)</Label>
            <Input
              id="paste-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Support ticket #1234"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="paste-text">Chat transcript</Label>
            <Textarea
              id="paste-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Paste chat in any format:\n\nUser: Hello, I need help\nAssistant: Hi! How can I help?\n\nOr paste a JSON array of messages.`}
              rows={12}
              className="font-mono text-sm"
              required
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!text.trim() || submitting}>
              {submitting ? "Saving..." : "Add Chat"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
