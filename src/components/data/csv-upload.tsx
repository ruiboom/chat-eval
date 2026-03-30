"use client";

import { useState, useRef } from "react";
import { Upload, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ColumnMapper } from "./column-mapper";
import type { ColumnMapping } from "@/lib/csv/parser";

interface CsvUploadProps {
  projectId: string;
  onUploaded: () => void;
}

export function CsvUpload({ projectId, onUploaded }: CsvUploadProps) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Column mapper state
  const [mapperOpen, setMapperOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [mapperHeaders, setMapperHeaders] = useState<string[]>([]);
  const [mapperPreview, setMapperPreview] = useState<
    Record<string, string>[]
  >([]);
  const [mapperRowCount, setMapperRowCount] = useState(0);

  const handleFile = async (file: File) => {
    setError(null);
    setUploading(true);

    try {
      // Send CSV text to preview endpoint to check if auto-detect works
      const csvText = await file.text();
      const res = await fetch("/api/batches/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to parse CSV");
      }

      const result = await res.json();

      if (result.status === "parsed") {
        // Auto-detect worked — upload directly
        await uploadDirect(file);
      } else {
        // Needs mapping — show the column picker
        setPendingFile(file);
        setMapperHeaders(result.headers);
        setMapperPreview(result.previewRows);
        setMapperRowCount(result.rowCount);
        setMapperOpen(true);
        setUploading(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to parse CSV");
      setUploading(false);
    }
  };

  const uploadDirect = async (file: File) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", projectId);

      const res = await fetch("/api/batches", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }

      onUploaded();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleMappingConfirm = async (mapping: ColumnMapping) => {
    if (!pendingFile) return;
    setMapperOpen(false);
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", pendingFile);
      formData.append("projectId", projectId);
      formData.append("columnMapping", JSON.stringify(mapping));

      const res = await fetch("/api/batches", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Upload failed");
      }

      onUploaded();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      setPendingFile(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.name.endsWith(".csv")) {
      handleFile(file);
    } else {
      setError("Please upload a CSV file");
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <>
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors",
          dragging
            ? "border-primary bg-primary/5"
            : "border-muted-foreground/25 hover:border-muted-foreground/50",
          uploading && "pointer-events-none opacity-50"
        )}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleFileSelect}
        />
        {uploading ? (
          <>
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="mt-3 text-sm text-muted-foreground">Processing...</p>
          </>
        ) : (
          <>
            <Upload className="h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">
              Drag and drop a CSV file here
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Auto-detects format, or lets you map columns manually
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileText className="mr-2 h-4 w-4" />
              Select CSV
            </Button>
          </>
        )}
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </div>

      <ColumnMapper
        open={mapperOpen}
        onOpenChange={(open) => {
          setMapperOpen(open);
          if (!open) setPendingFile(null);
        }}
        headers={mapperHeaders}
        previewRows={mapperPreview}
        rowCount={mapperRowCount}
        onConfirm={handleMappingConfirm}
      />
    </>
  );
}
