"use client";

import Link from "next/link";
import { Trash2, FileText, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useState } from "react";

interface Batch {
  id: string;
  name: string;
  source: string;
  chatCount: number;
  createdAt: string;
}

interface BatchListProps {
  batches: Batch[];
  projectId: string;
  onDelete: (batchId: string) => void;
}

export function BatchList({ batches, projectId, onDelete }: BatchListProps) {
  const [deletingBatch, setDeletingBatch] = useState<Batch | null>(null);

  if (batches.length === 0) {
    return (
      <div className="py-8 text-center text-muted-foreground">
        No batches uploaded yet
      </div>
    );
  }

  return (
    <>
      <div className="divide-y rounded-lg border">
        {batches.map((batch) => (
          <div
            key={batch.id}
            className="flex items-center justify-between p-4"
          >
            <Link
              href={`/projects/${projectId}/data/${batch.id}`}
              className="flex items-center gap-3 hover:underline"
            >
              <FileText className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="font-medium">{batch.name}</p>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MessageSquare className="h-3 w-3" />
                  {batch.chatCount} chat{batch.chatCount !== 1 ? "s" : ""}
                  <Badge variant="secondary" className="text-xs">
                    {batch.source === "csv_upload" ? "CSV" : "Paste"}
                  </Badge>
                  <span>{new Date(batch.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => setDeletingBatch(batch)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>

      {deletingBatch && (
        <AlertDialog
          open={true}
          onOpenChange={(open) => !open && setDeletingBatch(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete batch?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete{" "}
                <strong>{deletingBatch.name}</strong> and all{" "}
                {deletingBatch.chatCount} chats. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  onDelete(deletingBatch.id);
                  setDeletingBatch(null);
                }}
                className="bg-destructive text-white hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
