"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Folder,
  FolderOpen,
  FileText,
  Image as ImageIcon,
  Search,
  ArrowLeft,
  ChevronRight,
  Check,
  Loader2,
  FileIcon as GenericFileIcon,
  HardDrive,
  Eye,
  CheckCircle2,
} from "lucide-react";
import { useSettings } from "@/hooks/use-settings";
import { listItems, getPublicUrl } from "@/lib/firebase-storage";
import { FileItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface SelectedFileReference {
  name: string;
  path: string;
  url: string;
  size?: number;
  contentType?: string;
}

interface FileManagerPickerModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  initialPath?: string;
  multiSelect?: boolean;
  allowedExtensions?: string[]; // e.g. ['.jpg', '.jpeg', '.png', '.pdf']
  onConfirm: (selectedFiles: SelectedFileReference[]) => void;
}

export function FileManagerPickerModal({
  isOpen,
  onOpenChange,
  title = "Link from File Manager",
  description = "Browse folders and select documents to link to this record.",
  initialPath = "",
  multiSelect = true,
  allowedExtensions,
  onConfirm,
}: FileManagerPickerModalProps) {
  const { loggedInUser } = useSettings();
  const [currentPath, setCurrentPath] = useState<string>(initialPath);
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<FileItem[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [previewFile, setPreviewFile] = useState<{ name: string; url: string } | null>(null);

  // Load items in current directory
  const fetchItems = useCallback(async () => {
    if (!loggedInUser?.businessId || !isOpen) return;
    setLoading(true);
    try {
      const data = await listItems(loggedInUser.businessId, currentPath, "all");
      setItems(data);
    } catch (err) {
      console.error("Error fetching file manager items:", err);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [loggedInUser?.businessId, currentPath, isOpen]);

  useEffect(() => {
    if (isOpen) {
      fetchItems();
    } else {
      setSelectedFiles([]);
      setSearchQuery("");
      setPreviewFile(null);
    }
  }, [isOpen, fetchItems]);

  // Reset path when initialPath changes on open
  useEffect(() => {
    if (isOpen && initialPath !== undefined) {
      setCurrentPath(initialPath);
    }
  }, [isOpen, initialPath]);

  // Breadcrumb navigation segments
  const breadcrumbSegments = useMemo(() => {
    if (!currentPath) return [];
    return currentPath.split("/").filter(Boolean);
  }, [currentPath]);

  const handleNavigateBreadcrumb = (index: number) => {
    if (index === -1) {
      setCurrentPath("");
    } else {
      const nextPath = breadcrumbSegments.slice(0, index + 1).join("/");
      setCurrentPath(nextPath);
    }
  };

  const handleGoBack = () => {
    if (breadcrumbSegments.length <= 1) {
      setCurrentPath("");
    } else {
      setCurrentPath(breadcrumbSegments.slice(0, -1).join("/"));
    }
  };

  // Filter items
  const filteredItems = useMemo(() => {
    let result = items;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((i) => i.name.toLowerCase().includes(q));
    }
    if (allowedExtensions && allowedExtensions.length > 0) {
      result = result.filter((i) => {
        if (i.type === "folder") return true;
        const ext = `.${i.name.split(".").pop()?.toLowerCase()}`;
        return allowedExtensions.includes(ext);
      });
    }
    return result;
  }, [items, searchQuery, allowedExtensions]);

  const folders = useMemo(() => filteredItems.filter((i) => i.type === "folder"), [filteredItems]);
  const files = useMemo(() => filteredItems.filter((i) => i.type === "file"), [filteredItems]);

  // Selection toggle
  const handleToggleFile = (file: FileItem) => {
    if (multiSelect) {
      setSelectedFiles((prev) => {
        const exists = prev.some((f) => f.name === file.name);
        if (exists) {
          return prev.filter((f) => f.name !== file.name);
        } else {
          return [...prev, file];
        }
      });
    } else {
      setSelectedFiles([file]);
    }
  };

  // Preview an image or PDF
  const handlePreview = async (e: React.MouseEvent, file: FileItem) => {
    e.stopPropagation();
    if (!loggedInUser?.businessId) return;
    try {
      const filePath = currentPath ? `${currentPath}/${file.name}` : file.name;
      const url = await getPublicUrl(loggedInUser.businessId, filePath);
      setPreviewFile({ name: file.name, url });
    } catch (err) {
      console.error("Preview failed:", err);
    }
  };

  // Final confirm: resolve public download URLs for all selected items
  const handleConfirmSelection = async () => {
    if (selectedFiles.length === 0 || !loggedInUser?.businessId) return;
    setIsConfirming(true);
    try {
      const resolved: SelectedFileReference[] = await Promise.all(
        selectedFiles.map(async (file) => {
          const filePath = currentPath ? `${currentPath}/${file.name}` : file.name;
          const url = await getPublicUrl(loggedInUser.businessId, filePath);
          return {
            name: file.name,
            path: filePath,
            url,
            size: file.metadata?.size,
            contentType: file.metadata?.contentType,
          };
        })
      );
      onConfirm(resolved);
      onOpenChange(false);
    } catch (err) {
      console.error("Error resolving selected file URLs:", err);
    } finally {
      setIsConfirming(false);
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-6 pb-3 border-b">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FolderOpen className="h-5 w-5 text-primary" />
              {title}
            </DialogTitle>
            {selectedFiles.length > 0 && (
              <Badge variant="secondary" className="font-medium text-xs">
                {selectedFiles.length} file{selectedFiles.length > 1 ? "s" : ""} selected
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs">{description}</DialogDescription>
        </DialogHeader>

        {/* Toolbar: Breadcrumbs, Back, and Search */}
        <div className="p-4 pb-2 border-b bg-muted/20 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto text-xs py-1">
              <Button
                variant={currentPath === "" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => handleNavigateBreadcrumb(-1)}
              >
                <HardDrive className="h-3 w-3" />
                Root
              </Button>
              {breadcrumbSegments.map((segment, idx) => (
                <React.Fragment key={idx}>
                  <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
                  <Button
                    variant={idx === breadcrumbSegments.length - 1 ? "secondary" : "ghost"}
                    size="sm"
                    className="h-7 text-xs px-2 truncate max-w-[140px]"
                    onClick={() => handleNavigateBreadcrumb(idx)}
                    title={segment}
                  >
                    {segment}
                  </Button>
                </React.Fragment>
              ))}
            </div>

            {currentPath && (
              <Button variant="outline" size="sm" className="h-7 text-xs px-2 shrink-0 gap-1" onClick={handleGoBack}>
                <ArrowLeft className="h-3 w-3" />
                Up
              </Button>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search current folder..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs bg-background"
            />
          </div>
        </div>

        {/* Items Listing */}
        <div className="flex-1 overflow-y-auto p-4 min-h-[300px] max-h-[50vh]">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="text-xs">Loading files and folders...</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 gap-2 text-muted-foreground text-center">
              <Folder className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-xs font-medium">This folder is empty</p>
              <p className="text-[11px] text-muted-foreground">
                {searchQuery ? "No files match your search query." : "Upload files or select a different folder."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Folders Section */}
              {folders.length > 0 && (
                <div>
                  <h5 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Folders ({folders.length})
                  </h5>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {folders.map((folder) => (
                      <button
                        key={folder.name}
                        type="button"
                        onClick={() => {
                          const next = currentPath ? `${currentPath}/${folder.name}` : folder.name;
                          setCurrentPath(next);
                        }}
                        className="flex items-center gap-2 p-2 rounded-lg border bg-card hover:bg-accent/60 hover:border-primary/40 transition-colors text-left group"
                      >
                        <Folder className="h-4 w-4 text-amber-500 group-hover:scale-110 transition-transform shrink-0" />
                        <span className="text-xs font-medium truncate flex-1">{folder.name}</span>
                        <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0 opacity-40 group-hover:opacity-100" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Files Section */}
              {files.length > 0 && (
                <div>
                  <h5 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Files ({files.length})
                  </h5>
                  <div className="space-y-1.5">
                    {files.map((file) => {
                      const isSelected = selectedFiles.some((f) => f.name === file.name);
                      const isImage = file.name.match(/\.(jpe?g|png|gif|webp|svg)$/i);
                      const isPdf = file.name.match(/\.pdf$/i);

                      return (
                        <div
                          key={file.name}
                          onClick={() => handleToggleFile(file)}
                          className={cn(
                            "flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer select-none",
                            isSelected
                              ? "bg-primary/10 border-primary shadow-xs"
                              : "bg-card hover:bg-muted/60 border-border"
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => handleToggleFile(file)}
                              className="shrink-0"
                            />
                            {isImage ? (
                              <ImageIcon className="h-4 w-4 text-blue-500 shrink-0" />
                            ) : isPdf ? (
                              <FileText className="h-4 w-4 text-rose-500 shrink-0" />
                            ) : (
                              <GenericFileIcon className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium truncate">{file.name}</p>
                              {file.metadata?.size && (
                                <p className="text-[10px] text-muted-foreground">
                                  {formatFileSize(file.metadata.size)}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-2">
                            {(isImage || isPdf) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                onClick={(e) => handlePreview(e, file)}
                                title="Quick Preview"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {isSelected && <Check className="h-4 w-4 text-primary shrink-0" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick image preview dialog */}
        {previewFile && (
          <Dialog open={!!previewFile} onOpenChange={() => setPreviewFile(null)}>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle className="text-xs truncate">{previewFile.name}</DialogTitle>
              </DialogHeader>
              <div className="flex items-center justify-center p-2 max-h-[60vh] overflow-hidden bg-black/5 rounded">
                {previewFile.name.match(/\.pdf$/i) ? (
                  <iframe src={previewFile.url} className="w-full h-[50vh] border rounded" title={previewFile.name} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewFile.url}
                    alt={previewFile.name}
                    className="max-h-[50vh] w-auto object-contain rounded"
                  />
                )}
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Footer */}
        <DialogFooter className="p-4 border-t bg-muted/20 flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            {selectedFiles.length > 0 ? (
              <span className="text-primary font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> {selectedFiles.length} file(s) ready to link
              </span>
            ) : (
              <span>Select files to link</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isConfirming}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmSelection}
              disabled={selectedFiles.length === 0 || isConfirming}
            >
              {isConfirming ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Linking...
                </>
              ) : (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Link {selectedFiles.length > 0 ? `(${selectedFiles.length})` : ""}
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
