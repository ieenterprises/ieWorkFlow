
"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, Request, DocumentReference, FileItem } from "@/lib/types";
import { uploadFile, createFolder, listItems } from "@/lib/firebase-storage";
import { Loader2, FolderPlus, Camera, RefreshCcw } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "./ui/scroll-area";
import { Alert, AlertTitle, AlertDescription } from "./ui/alert";
import { cn } from "@/lib/utils";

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

const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch) throw new Error('Invalid data URL');
    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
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

  const [files, setFiles] = useState<File[]>([]);
  const [targetFolder, setTargetFolder] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [uploadMode, setUploadMode] = useState<'existing' | 'new'>('existing');
  
  const [existingFolders, setExistingFolders] = useState<FileItem[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);

  // Camera states
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [frameOrientation, setFrameOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);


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

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
    if (videoRef.current) {
        videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchFolders();
    } else {
        stopCamera();
        setIsCameraOpen(false);
    }
  }, [isOpen, fetchFolders, stopCamera]);

  useEffect(() => {
    const startCamera = async () => {
        if (isCameraOpen) {
            try {
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error('Camera not supported');
                }
                const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode } });
                streamRef.current = stream;
                setHasCameraPermission(true);
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            } catch (error) {
                console.error("Camera access error:", error);
                setHasCameraPermission(false);
                toast({ title: "Camera Error", description: "Could not access camera. Please check permissions.", variant: 'destructive'});
            }
        } else {
            stopCamera();
        }
    };
    startCamera();
  }, [isCameraOpen, stopCamera, toast, facingMode]);
  

  const resetState = () => {
      setFiles([]);
      setNewFolderName('');
      setIsUploading(false);
      setUploadProgress(0);
      setCurrentFileIndex(0);
      setCapturedImage(null);
      setIsCameraOpen(false);
  };
  
  const handleOpenCapture = () => {
      setIsCameraOpen(true);
      setCapturedImage(null);
  };

  const handleSnap = () => {
    if (videoRef.current && canvasRef.current) {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (context) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
            setCapturedImage(canvas.toDataURL('image/jpeg'));
            stopCamera();
        }
    }
  };

  const handleUseImage = () => {
    if (capturedImage) {
        const file = dataURLtoFile(capturedImage, `capture-${Date.now()}.jpg`);
        setFiles(prev => [...prev, file]);
        setIsCameraOpen(false);
        setCapturedImage(null);
    }
  };

  const finalFolderName = uploadMode === 'new' ? newFolderName : targetFolder;

  const handleUpload = async () => {
    if (files.length === 0 || !loggedInUser?.businessId || !basePath) {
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
          <DialogTitle>{isCameraOpen ? "Capture Document" : "Upload Documents"}</DialogTitle>
          {!isCameraOpen && <DialogDescription>
            {`Select an existing folder or create a new one for your files.`}
          </DialogDescription>}
        </DialogHeader>

        {isCameraOpen ? (
            <div className="py-4 space-y-4">
                <div className="relative aspect-video bg-muted rounded-md overflow-hidden flex items-center justify-center">
                    {hasCameraPermission === false && (
                        <Alert variant="destructive">
                            <AlertTitle>Camera Access Required</AlertTitle>
                            <AlertDescription>Please allow camera access in your browser settings.</AlertDescription>
                        </Alert>
                    )}
                    <video ref={videoRef} className={`w-full h-full object-cover ${capturedImage || hasCameraPermission === false ? 'hidden' : 'block'}`} autoPlay playsInline muted />
                    <div className={cn("absolute border-2 border-dashed border-white/50 pointer-events-none", frameOrientation === 'landscape' ? 'w-[90%] h-[60%]' : 'h-[90%] w-[60%]' )} />
                    <canvas ref={canvasRef} className="hidden" />
                    {capturedImage && <img src={capturedImage} alt="Captured" className="w-full h-full object-contain" />}
                    <div className="absolute top-2 right-2 flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setFrameOrientation(p => p === 'landscape' ? 'portrait' : 'landscape')}>
                            {frameOrientation === 'landscape' ? 'Portrait' : 'Landscape'}
                        </Button>
                        <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                        >
                            <RefreshCcw className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
                 <div className="flex justify-center gap-4">
                    {!capturedImage ? (
                        <Button onClick={handleSnap} size="lg" className="rounded-full h-16 w-16 p-0" disabled={hasCameraPermission === false}><Camera className="h-8 w-8" /></Button>
                    ) : (
                        <>
                            <Button onClick={() => setCapturedImage(null)} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" /> Retake</Button>
                            <Button onClick={handleUseImage}>Use Image</Button>
                        </>
                    )}
                </div>
            </div>
        ) : (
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
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                />
              </div>
              {files.length > 0 && (
                <div className="space-y-2 text-sm text-muted-foreground">
                    <p>Selected files:</p>
                    <ul className="list-disc pl-5">
                        {files.map(file => <li key={file.name} className="truncate">{file.name}</li>)}
                    </ul>
                </div>
              )}
              {isUploading && files.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Uploading file {currentFileIndex + 1} of {files.length}: "{files[currentFileIndex].name}"
                  </p>
                  <Progress value={uploadProgress} />
                </div>
              )}
            </div>
        )}
        
        <DialogFooter>
            {isCameraOpen ? (
                <Button variant="outline" onClick={() => setIsCameraOpen(false)}>Back to Upload</Button>
            ) : (
                <>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    <Button variant="secondary" onClick={handleOpenCapture} disabled={isUploading}>
                        <Camera className="mr-2 h-4 w-4" /> Quick Capture
                    </Button>
                    <Button onClick={handleUpload} disabled={files.length === 0 || !finalFolderName || isUploading}>
                        {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        Upload
                    </Button>
                </>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
