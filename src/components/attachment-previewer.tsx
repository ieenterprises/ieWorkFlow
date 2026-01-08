
"use client";

import Image from 'next/image';
import { Button } from './ui/button';
import { X, File as FileIcon, Download, Eye } from 'lucide-react';
import type { Attachment } from '@/lib/types';
import FileIconComponent from './file-icon';

interface AttachmentPreviewerProps {
  attachments: Attachment[];
  onRemove?: (attachment: Attachment) => void;
  inMessage?: boolean;
}

export function AttachmentPreviewer({ attachments, onRemove, inMessage = false }: AttachmentPreviewerProps) {

  const handlePreview = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (inMessage) {
    return (
      <div className="grid grid-cols-2 gap-1 rounded-lg overflow-hidden">
        {attachments.map((attachment, index) => {
          if (attachment.contentType?.startsWith('image/')) {
            return (
              <div key={index} className="relative group aspect-square bg-muted">
                <Image src={attachment.url} alt={attachment.name} fill className="object-cover" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-white" onClick={() => handlePreview(attachment.url)}><Eye className="h-4 w-4" /></Button>
                </div>
              </div>
            );
          }
          if (attachment.contentType?.startsWith('video/') || attachment.contentType?.startsWith('audio/')) {
             return <video key={index} src={attachment.url} controls className="rounded-lg max-w-full col-span-2" />;
          }
          return (
            <button key={index} onClick={() => handlePreview(attachment.url)} className="col-span-2 flex items-center gap-2 p-2 bg-muted hover:bg-accent rounded-md text-left">
              <FileIconComponent item={{ type: 'file', metadata: { contentType: attachment.contentType } } as any} className="w-5 h-5 text-muted-foreground flex-shrink-0"/>
              <p className="text-sm truncate">{attachment.name}</p>
            </button>
          )
        })}
      </div>
    );
  }

  // Original component for message input area
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
      {attachments.map((attachment, index) => (
        <div key={index} className="relative group aspect-square border rounded-md overflow-hidden">
          {attachment.contentType?.startsWith('image/') ? (
            <Image src={attachment.url} alt={attachment.name} fill className="object-cover" />
          ) : (
            <div className="flex flex-col items-center justify-center h-full bg-secondary p-2">
              <FileIconComponent item={{ type: 'file', metadata: { contentType: attachment.contentType } } as any} className="w-8 h-8 text-muted-foreground"/>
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
