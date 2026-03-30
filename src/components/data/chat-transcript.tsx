import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/chat";

interface ChatTranscriptProps {
  messages: ChatMessage[];
}

export function ChatTranscript({ messages }: ChatTranscriptProps) {
  return (
    <div className="space-y-3">
      {messages.map((msg, i) => (
        <div
          key={i}
          className={cn(
            "rounded-lg px-4 py-3",
            msg.role === "user"
              ? "bg-primary/10 ml-8"
              : msg.role === "assistant"
                ? "bg-muted mr-8"
                : "bg-yellow-500/10 text-sm italic"
          )}
        >
          <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
            {msg.role}
          </p>
          <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
        </div>
      ))}
    </div>
  );
}
