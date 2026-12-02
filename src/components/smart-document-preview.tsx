"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileText, ExternalLink } from "lucide-react";

export function SmartDocumentPreviewContent({ doc }: { doc: { url: string; name: string; type: string } }) {
  const isDirectPdf =
    doc.type === "application/pdf" ||
    doc.name.toLowerCase().endsWith(".pdf") ||
    doc.url.toLowerCase().includes(".pdf");
  const isOffice =
    doc.type.includes("officedocument") ||
    doc.type.includes("msword") ||
    doc.type.includes("msexcel") ||
    /\.(docx?|xlsx?|pptx?)$/i.test(doc.name);

  // Default to image if not explicitly PDF or Office, since routed photos/documents are overwhelmingly images
  const initialMode = isDirectPdf ? "pdf" : isOffice ? "office" : "image";
  const [mode, setMode] = useState<"image" | "pdf" | "office" | "fallback">(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [doc.url, initialMode]);

  if (mode === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={doc.url}
        alt={doc.name}
        className="max-w-full max-h-[75vh] object-contain rounded shadow-xs"
        onError={() => {
          if (isDirectPdf) setMode("pdf");
          else setMode("fallback");
        }}
      />
    );
  }

  if (mode === "pdf") {
    return (
      <iframe
        src={doc.url}
        className="w-full h-full min-h-[70vh] border-0 rounded"
        title={doc.name}
      />
    );
  }

  if (mode === "office") {
    return (
      <iframe
        src={`https://docs.google.com/gview?url=${encodeURIComponent(doc.url)}&embedded=true`}
        className="w-full h-full min-h-[70vh] border-0 rounded"
        title={doc.name}
      />
    );
  }

  return (
    <div className="text-center p-6 space-y-4 max-w-sm">
      <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto text-muted-foreground">
        <FileText className="h-6 w-6" />
      </div>
      <div>
        <p className="text-sm font-semibold">{doc.name}</p>
        <p className="text-xs text-muted-foreground mt-1">Direct preview could not be rendered automatically.</p>
      </div>
      <div className="flex flex-wrap gap-2 justify-center">
        <Button variant="outline" size="sm" className="text-xs" onClick={() => setMode("image")}>
          Try as Image
        </Button>
        <Button variant="outline" size="sm" className="text-xs" onClick={() => setMode("pdf")}>
          Try as PDF
        </Button>
        <Button asChild size="sm" className="text-xs">
          <a href={doc.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in New Tab
          </a>
        </Button>
      </div>
    </div>
  );
}
