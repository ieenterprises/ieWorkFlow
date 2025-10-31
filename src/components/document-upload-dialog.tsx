
"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, Request, DocumentReference } from "@/lib/types";
import { uploadFile, createFolder } from "@/lib/firebase-storage";
import { Loader2 } from "lucide-react";

type DocumentUploadDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  jobOrder?: JobOrder | null;
  requisition?: Request | null;
  onUploadComplete: (uploadedPaths: DocumentReference[]) => void;
};

export function DocumentUploadDialog({
  isOpen,
  onOpenChange,
  jobOrder,
  requisition,
  onUploadComplete,
}: DocumentUploadDialogProps) {
  const { loggedInUser } = useSettings();
  const { toast } = useToast();

  const [files, setFiles] = useState<FileList | null>(null);
  const [folderName, setFolderName] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);

  const getBasePath = () => {
    if (jobOrder) {
      return `${jobOrder.customerName}/${jobOrder.jobOrderNumber}`;
    }
    if (requisition) {
      return `requests/${requisition.id}`;
    }
    return '';
  };

  const handleUpload = async () => {
    const basePath = getBasePath();
    if (!files || files.length === 0 || !loggedInUser?.businessId || !basePath) {
      toast({
        variant: 'destructive',
        title: 'Upload Error',
        description: 'Please select files and ensure a target is selected.',
      });
      return;
    }
    
    if (!folderName) {
      toast({
        variant: 'destructive',
        title: 'Folder Name Required',
        description: 'Please enter a name for the folder where files will be stored.',
      });
      return;
    }

    setIsUploading(true);
    const fullFolderPath = `${basePath}/${folderName}`;
    const uploadedPaths: DocumentReference[] = [];

    // Create the folder first. The function is idempotent.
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
        toast({
          variant: 'destructive',
          title: `Error uploading ${file.name}`,
          description: error.message,
        });
        // Continue to next file
      }
    }

    onUploadComplete(uploadedPaths);
    setIsUploading(false);
    onOpenChange(false); // Close dialog on completion
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Documents</DialogTitle>
          <DialogDescription>
            {`Upload files for ${jobOrder?.jobOrderNumber || `Requisition #${requisition?.id.substring(0,5)}...`}. Enter a folder name to organize them.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
            <div className="space-y-2">
                <Label htmlFor="folder-name">Folder Name</Label>
                <Input
                    id="folder-name"
                    value={folderName}
                    onChange={(e) => setFolderName(e.target.value)}
                    placeholder="e.g., Invoices, Drawings, Certificates"
                />
            </div>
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
          {files && Array.from(files).length > 0 && !isUploading && (
            <div className="space-y-1 text-sm text-muted-foreground max-h-24 overflow-y-auto">
              <p className="font-medium">Selected files:</p>
              <ul className="list-disc pl-5">
                {Array.from(files).map(file => (
                  <li key={file.name} className="truncate">{file.name}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleUpload} disabled={!files || !folderName || isUploading}>
            {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Upload
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

    