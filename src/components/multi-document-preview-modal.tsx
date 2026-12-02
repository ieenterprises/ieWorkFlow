"use client";

import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SmartDocumentPreviewContent } from "@/components/smart-document-preview";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";

export interface PreviewableDocItem {
  url: string;
  name: string;
  type: string;
}

export interface MultiDocumentPreviewModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  files: PreviewableDocItem[];
  initialIndex?: number;
  title?: string;
  zIndexClassName?: string;
}

export function MultiDocumentPreviewModal({
  isOpen,
  onOpenChange,
  files,
  initialIndex = 0,
  title = "Document Preview",
  zIndexClassName = "z-[90]",
}: MultiDocumentPreviewModalProps) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);

  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(0, Math.min(Math.max(0, files.length - 1), initialIndex));
      setActiveIndex(clamped);
    }
  }, [isOpen, initialIndex, files.length]);

  const currentDoc = files[activeIndex] || files[0] || null;
  if (!currentDoc) return null;

  const hasMultiple = files.length > 1;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className={`max-w-4xl w-full h-[90vh] flex flex-col ${zIndexClassName}`}>
        <DialogHeader className="shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-6">
            <DialogTitle className="truncate flex items-center gap-2 text-base">
              <span className="truncate">{currentDoc.name}</span>
              {hasMultiple && (
                <Badge variant="secondary" className="text-[11px] font-mono shrink-0">
                  File {activeIndex + 1} of {files.length}
                </Badge>
              )}
            </DialogTitle>
          </div>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>

        {hasMultiple && (
          <div className="flex items-center justify-between gap-2 p-2 rounded-md border bg-muted/30 shrink-0 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap flex-1 min-w-0">
              {files.map((file, idx) => (
                <Button
                  key={`${file.name}-${idx}`}
                  type="button"
                  size="sm"
                  variant={idx === activeIndex ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs max-w-[200px]"
                  onClick={() => setActiveIndex(idx)}
                  title={file.name}
                >
                  <span className="font-mono mr-1">{idx + 1}.</span>
                  <span className="truncate">{file.name}</span>
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={activeIndex === 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                title="Previous file"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={activeIndex >= files.length - 1}
                onClick={() => setActiveIndex((i) => Math.min(files.length - 1, i + 1))}
                title="Next file"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        <div className="mt-2 flex-1 overflow-auto flex items-center justify-center p-2 bg-muted/20 rounded-md min-h-0">
          <SmartDocumentPreviewContent key={currentDoc.url} doc={currentDoc} />
        </div>

        <DialogFooter className="mt-3 flex justify-between items-center shrink-0">
          <Button variant="outline" size="sm" asChild>
            <a href={currentDoc.url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              {hasMultiple ? `Open File ${activeIndex + 1} in New Tab` : "Open in New Tab"}
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
