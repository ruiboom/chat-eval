"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ChatTranscript } from "@/components/data/chat-transcript";
import { Badge } from "@/components/ui/badge";
import type { ChatMessage } from "@/types/chat";

interface Chat {
  id: string;
  externalId: string | null;
  messages: string;
  metadata: string | null;
}

interface BatchDetail {
  id: string;
  name: string;
  source: string;
  chatCount: number;
  createdAt: string;
  chats: Chat[];
}

export default function BatchDetailPage() {
  const { projectId, batchId } = useParams<{
    projectId: string;
    batchId: string;
  }>();
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [selectedChat, setSelectedChat] = useState<number>(0);

  useEffect(() => {
    fetch(`/api/batches/${batchId}`)
      .then((r) => r.json())
      .then(setBatch);
  }, [batchId]);

  if (!batch) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 w-48 rounded bg-muted" />
        <div className="h-64 rounded bg-muted" />
      </div>
    );
  }

  const currentChat = batch.chats[selectedChat];
  const messages: ChatMessage[] = currentChat
    ? JSON.parse(currentChat.messages)
    : [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/projects/${projectId}/data`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to batches
        </Link>
        <h2 className="text-2xl font-bold">{batch.name}</h2>
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">
            {batch.source === "csv_upload" ? "CSV" : "Paste"}
          </Badge>
          {batch.chatCount} chat{batch.chatCount !== 1 ? "s" : ""}
        </div>
      </div>

      <div className="flex gap-6">
        {batch.chats.length > 1 && (
          <div className="w-48 shrink-0 space-y-1">
            <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
              Chats
            </p>
            {batch.chats.map((chat, i) => (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(i)}
                className={`w-full rounded px-3 py-2 text-left text-sm transition-colors ${
                  i === selectedChat
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted"
                }`}
              >
                {chat.externalId || `Chat ${i + 1}`}
              </button>
            ))}
          </div>
        )}

        <div className="min-w-0 flex-1">
          {currentChat?.externalId && (
            <p className="mb-3 text-sm text-muted-foreground">
              ID: {currentChat.externalId}
            </p>
          )}
          <ChatTranscript messages={messages} />
        </div>
      </div>
    </div>
  );
}
