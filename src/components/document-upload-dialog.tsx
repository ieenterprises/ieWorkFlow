
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, Request, DocumentReference, FileItem } from "@/lib/types";
import { uploadFile, createFolder, listItems } from "@/lib/firebase-storage";
import { Loader2, FolderPlus } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "./ui/scroll-area";

type DocumentUploadDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  jobOrder?: JobOrder | null;
  requisition?: Request | null;
  assetSale?: {
    assetId: string;
    buyerName: string;
  } | null;
  subfolder?: string;
  onUploadComplete: (uploadedPaths: DocumentReference[]) => void;
};

export function DocumentUploadDialog({
  isOpen,
  onOpenChange,
  jobOrder,
  requisition,
  assetSale,
  subfolder,
  onUploadComplete,
}: DocumentUploadDialogProps) {
  const { loggedInUser } = useSettings();
  const { toast } = useToast();

  const [files, setFiles] = useState<FileList | null>(null);
  const [targetFolder, setTargetFolder] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadMode, setUploadMode] = useState<'existing' | 'new'>('existing');
  
  const [existingFolders, setExistingFolders] = useState<FileItem[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);

  const basePath = useMemo(() => {
      let path = '';
      if (jobOrder) {
          path = `${jobOrder.customerName}/${jobOrder.jobOrderNumber}`;
      } else if (requisition) {
          const vendorName = requisition.vendorName || 'Unknown_Vendor';
          const poNumber = requisition.purchaseOrderNumber || `REQ-${requisition.id.substring(0,5)}`;
          path = `${vendorName}/${poNumber}`;
      } else if (assetSale) {
          path = `asset_sales/${assetSale.assetId}_${assetSale.buyerName.replace(/\s+/g, '_')}`;
      }
      
      if (subfolder) {
          return `${path}/${subfolder}`;
      }
      return path;
  }, [jobOrder, requisition, assetSale, subfolder]);
  
  
  const fetchFolders = useCallback(async () => {
    if (!basePath || !loggedInUser?.businessId) return;

    setIsLoadingFolders(true);
    try {
      const folders = await listItems(loggedInUser.businessId, basePath, 'folders');
      setExistingFolders(folders);
      if (folders.length > 0) {
        if (!targetFolder || !folders.some(f => f.name === targetFolder)) {
          setTargetFolder(folders[0].name);
        }
        setUploadMode('existing');
      } else {
        setUploadMode('new');
      }
    } catch (error) {
      console.error("Failed to fetch folders:", error);
      setExistingFolders([]);
      setUploadMode('new');
    } finally {
      setIsLoadingFolders(false);
    }
  }, [basePath, loggedInUser?.businessId, targetFolder]);

  useEffect(() => {
    if (isOpen) {
      fetchFolders();
    }
  }, [isOpen, fetchFolders]);

  const resetState = () => {
      setFiles(null);
      setNewFolderName('');
      setIsUploading(false);
      setUploadProgress(0);
      setCurrentFileIndex(0);
  };

  const finalFolderName = uploadMode === 'new' ? newFolderName : targetFolder;

  const handleUpload = async () => {
    if (!files || files.length === 0 || !loggedInUser?.businessId || !basePath) {
      toast({ variant: 'destructive', title: 'Upload Error', description: 'Please select files.' });
      return;
    }
    
    if (!finalFolderName) {
      toast({ variant: 'destructive', title: 'Folder Not Specified', description: 'Please select or create a folder for the upload.'});
      return;
    }

    setIsUploading(true);
    const fullFolderPath = `${basePath}/${finalFolderName}`;
    const uploadedPaths: DocumentReference[] = [];

    // Create the folder first (idempotent)
    await createFolder(loggedInUser.businessId, fullFolderPath);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setCurrentFileIndex(i);
      setUploadProgress(0);
      try {
        const filePath = `${fullFolderPath}/${file.name}`;
        await uploadFile(loggedInUser.businessId, fullFolderPath, file, setUploadProgress);
        uploadedPaths.push({ path: filePath, isPrivate: false });
      } catch (error: any) {
        toast({ variant: 'destructive', title: `Error uploading ${file.name}`, description: error.message });
      }
    }

    onUploadComplete(uploadedPaths);
    toast({ title: 'Upload Complete', description: `${files.length} file(s) uploaded to "${finalFolderName}".`});
    
    // Reset form and refresh folder list for next upload
    resetState();
    await fetchFolders(); 
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) resetState();
    }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload Documents</DialogTitle>
          <DialogDescription>
            {`Select an existing folder or create a new one for your files.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 py-4">
            <RadioGroup value={uploadMode} onValueChange={(value) => setUploadMode(value as 'existing' | 'new')}>
              {existingFolders.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="existing" id="existing" />
                    <Label htmlFor="existing">Upload to Existing Folder</Label>
                  </div>
                  {uploadMode === 'existing' && (
                    <div className="pl-6">
                      <ScrollArea className="h-24 rounded-md border p-2">
                        {isLoadingFolders ? <p className="text-sm text-muted-foreground">Loading folders...</p> :
                          existingFolders.map(folder => (
                          <div key={folder.name} className="flex items-center p-1">
                            <input
                              type="radio"
                              id={`folder-${folder.name}`}
                              name="folder-selection"
                              value={folder.name}
                              checked={targetFolder === folder.name}
                              onChange={(e) => setTargetFolder(e.target.value)}
                              className="mr-2"
                            />
                            <Label htmlFor={`folder-${folder.name}`} className="font-normal">{folder.name}</Label>
                          </div>
                        ))}
                      </ScrollArea>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="new" id="new" />
                  <Label htmlFor="new">Create New Folder</Label>
                </div>
                {uploadMode === 'new' && (
                  <div className="pl-6">
                    <Input
                        id="folder-name"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        placeholder="e.g., Invoices, Drawings"
                    />
                  </div>
                )}
              </div>
            </RadioGroup>
          
          <div className="space-y-2">
            <Label htmlFor="file-upload">Files</Label>
            <Input
              id="file-upload"
              type="file"
              multiple
              onChange={(e) => setFiles(e.target.files)}
            />
          </div>
          {isUploading && files && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Uploading file {currentFileIndex + 1} of {files.length}: "{files[currentFileIndex].name}"
              </p>
              <Progress value={uploadProgress} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={handleUpload} disabled={!files || !finalFolderName || isUploading}>
            {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
