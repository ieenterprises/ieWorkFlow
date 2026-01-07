
"use client";

import { useState, useEffect, useMemo, useCallback } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { Home, ChevronRight, Folder } from 'lucide-react';
import { useSettings } from '@/hooks/use-settings';
import { listItems, getPublicUrl } from '@/lib/firebase-storage';
import type { FileItem, Attachment } from '@/lib/types';
import FileIcon from '@/components/file-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';

interface FileManagerPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (files: Attachment[]) => void;
  multiple?: boolean;
}

export function FileManagerPickerDialog({ open, onOpenChange, onSelect, multiple = false }: FileManagerPickerDialogProps) {
  const { loggedInUser } = useSettings();
  const { toast } = useToast();
  const [path, setPath] = useState<string>('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedItems, setSelectedItems] = useState<FileItem[]>([]);

  const fetchItems = useCallback(async () => {
    if (!open || !loggedInUser?.businessId) return;
    setIsLoading(true);
    try {
      const fetchedItems = await listItems(loggedInUser.businessId, path, 'all');
      setItems(fetchedItems);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error loading files' });
    } finally {
      setIsLoading(false);
    }
  }, [path, open, loggedInUser?.businessId, toast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleItemClick = (item: FileItem) => {
    if (item.type === 'folder') {
      setPath(prev => prev ? `${prev}/${item.name}` : item.name);
      setSelectedItems([]);
    }
  };

  const handleSelectionChange = (item: FileItem) => {
    if (item.type === 'folder') return; // Can't select folders
    setSelectedItems(prev => {
      if (prev.some(i => i.name === item.name)) {
        return prev.filter(i => i.name !== item.name);
      } else {
        return multiple ? [...prev, item] : [item];
      }
    });
  };

  const handleConfirmSelection = async () => {
    if (!loggedInUser?.businessId) return;
    try {
      const attachments: Attachment[] = await Promise.all(
        selectedItems.map(async item => {
          const fullPath = path ? `${path}/${item.name}` : item.name;
          const url = await getPublicUrl(loggedInUser.businessId!, fullPath);
          return { name: item.name, url, contentType: item.metadata?.contentType };
        })
      );
      onSelect(attachments);
      onOpenChange(false);
      reset();
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error creating shareable links.' });
    }
  };
  
  const reset = () => {
    setPath('');
    setItems([]);
    setSelectedItems([]);
  };

  const pathSegments = useMemo(() => {
    const segments = path.split('/').filter(Boolean);
    return segments.map((segment, index) => ({
      name: segment,
      path: segments.slice(0, index + 1).join('/'),
    }));
  }, [path]);

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-w-3xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Select from File Manager</DialogTitle>
          <DialogDescription>Choose files to attach to your message.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-1 text-sm text-muted-foreground p-2 border-b">
          <button onClick={() => setPath('')} className="flex items-center gap-1 hover:text-primary"><Home className="h-4 w-4" /></button>
          {pathSegments.map((segment, index) => (
            <div key={segment.path} className="flex items-center gap-1">
              <ChevronRight className="h-4 w-4 flex-shrink-0" />
              <button onClick={() => setPath(segment.path)} className="hover:text-primary truncate">{segment.name}</button>
            </div>
          ))}
        </div>
        <ScrollArea className="flex-1">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12"></TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Last Modified</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-5 w-5" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  </TableRow>
                ))
              ) : items.map(item => (
                <TableRow key={item.name} className={item.type === 'folder' ? 'cursor-pointer' : ''} onClick={() => handleItemClick(item)}>
                  <TableCell>
                    {item.type === 'file' && <Checkbox checked={selectedItems.some(i => i.name === item.name)} onCheckedChange={() => handleSelectionChange(item)} />}
                  </TableCell>
                  <TableCell className="font-medium flex items-center gap-2">
                    <FileIcon item={item} />
                    <span>{item.name}</span>
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">{new Date(item.metadata.updated).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
        <DialogFooter>
          <Button variant="outline" onClick={() => { onOpenChange(false); reset(); }}>Cancel</Button>
          <Button onClick={handleConfirmSelection} disabled={selectedItems.length === 0}>
            Select ({selectedItems.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
