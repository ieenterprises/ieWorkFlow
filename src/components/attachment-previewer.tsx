
"use client";

import Image from 'next/image';
import { Button } from './ui/button';
import { X, File as FileIcon, Download, Eye } from 'lucide-react';
import type { Attachment } from '@/lib/types';

interface AttachmentPreviewerProps {
  attachments: Attachment[];
  onRemove?: (attachment: Attachment) => void;
}

export function AttachmentPreviewer({ attachments, onRemove }: AttachmentPreviewerProps) {

  const handlePreview = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
      {attachments.map((attachment, index) => (
        <div key={index} className="relative group aspect-square border rounded-md overflow-hidden">
          {attachment.contentType?.startsWith('image/') ? (
            <Image src={attachment.url} alt={attachment.name} fill className="object-cover" />
          ) : (
            <div className="flex flex-col items-center justify-center h-full bg-secondary p-2">
              <FileIcon className="w-8 h-8 text-muted-foreground" />
              <p className="text-xs text-center text-muted-foreground mt-2 truncate">{attachment.name}</p>
            </div>
          )}
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
            <Button size="icon" variant="ghost" className="h-7 w-7 text-white" onClick={() => handlePreview(attachment.url)}>
              <Eye className="h-4 w-4" />
            </Button>
            {onRemove && (
              <Button size="icon" variant="ghost" className="h-7 w-7 text-white hover:bg-destructive/50" onClick={() => onRemove(attachment)}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
