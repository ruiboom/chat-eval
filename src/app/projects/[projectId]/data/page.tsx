"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CsvUpload } from "@/components/data/csv-upload";
import { PasteDialog } from "@/components/data/paste-dialog";
import { BatchList } from "@/components/data/batch-list";
import { toast } from "sonner";

interface Batch {
  id: string;
  name: string;
  source: string;
  chatCount: number;
  createdAt: string;
}

export default function DataPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [pasteOpen, setPasteOpen] = useState(false);

  const fetchBatches = useCallback(async () => {
    try {
      const res = await fetch(`/api/batches?projectId=${projectId}`);
      if (!res.ok) throw new Error();
      setBatches(await res.json());
    } catch {
      toast.error("Failed to load batches");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const handleDelete = async (batchId: string) => {
    const res = await fetch(`/api/batches/${batchId}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to delete batch");
      return;
    }
    toast.success("Batch deleted");
    fetchBatches();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Data</h2>
          <p className="text-sm text-muted-foreground">
            Upload chat batches or paste individual dialogues
          </p>
        </div>
        <Button variant="outline" onClick={() => setPasteOpen(true)}>
          <ClipboardPaste className="mr-2 h-4 w-4" />
          Paste Chat
        </Button>
      </div>

      <CsvUpload
        projectId={projectId}
        onUploaded={() => {
          toast.success("Batch uploaded");
          fetchBatches();
        }}
      />

      {loading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : (
        <BatchList
          batches={batches}
          projectId={projectId}
          onDelete={handleDelete}
        />
      )}

      <PasteDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        projectId={projectId}
        onCreated={() => {
          toast.success("Chat added");
          fetchBatches();
        }}
      />
    </div>
  );
}
