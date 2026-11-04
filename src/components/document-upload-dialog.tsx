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
import { uploadFile, createFolder, listItems, getPublicUrl } from "@/lib/firebase-storage";
import {
  Loader2,
  FolderPlus,
  Camera,
  RefreshCcw,
  UploadCloud,
  Folder,
  FolderOpen,
  FileText,
  Search,
  CheckCircle,
  Home,
  ChevronRight,
  Paperclip,
  Check,
  FolderCheck,
  ArrowRight,
  Unlink,
  Eye,
  ExternalLink,
  Tag,
  Plus,
  X,
  Crop,
} from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "./ui/scroll-area";
import { Alert, AlertTitle, AlertDescription } from "./ui/alert";
import { cn, formatBytes } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import FileIcon from "@/components/file-icon";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveFileMetadata, DEFAULT_FILE_TAGS, DEFAULT_TAG_TYPES, parseTag, formatTag } from "@/lib/file-metadata-service";

type DocumentUploadDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  folder?: string;
  jobOrder?: JobOrder | null;
  requisition?: Partial<Request> | Request | null;
  assetSale?: {
    assetId: string;
    buyerName: string;
  } | null;
  context?: {
    jobOrder?: JobOrder | null;
    requisition?: Partial<Request> | Request | null;
    assetSale?: {
      assetId: string;
      buyerName: string;
    } | null;
  };
  subfolder?: string;
  onUploadComplete: (uploadedPaths: DocumentReference[]) => void;
  onUnlinkComplete?: (updatedDocs: DocumentReference[]) => void;
};

const dataURLtoFile = (dataurl: string, filename: string): File => {
  const arr = dataurl.split(",");
  const mimeMatch = arr[0].match(/:(.*?);/);
  if (!mimeMatch) throw new Error("Invalid data URL");
  const mime = mimeMatch[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new File([u8arr], filename, { type: mime });
};

function SmartDocumentPreviewContent({ doc }: { doc: { url: string; name: string; type: string } }) {
  const isDirectImage =
    doc.type.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|bmp|svg)$/i.test(doc.name) ||
    /\.(jpe?g|png|webp|gif|bmp|svg)/i.test(doc.url);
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

export function DocumentUploadDialog({
  isOpen,
  onOpenChange,
  folder,
  jobOrder: propJobOrder,
  requisition: propRequisition,
  assetSale: propAssetSale,
  context,
  subfolder,
  onUploadComplete,
  onUnlinkComplete,
}: DocumentUploadDialogProps) {
  const jobOrder = propJobOrder || context?.jobOrder;
  const requisition = propRequisition || context?.requisition;
  const assetSale = propAssetSale || context?.assetSale;

  const { loggedInUser } = useSettings();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<"upload" | "file-manager" | "file-existing">("upload");

  // Upload state
  const [files, setFiles] = useState<File[]>([]);
  const [stagedUploadFiles, setStagedUploadFiles] = useState<{ file: File; customName: string; tags: string[]; previewUrl?: string }[]>([]);
  const [stagedPreviewFile, setStagedPreviewFile] = useState<{ file: File; name: string; url: string; type: string; size: number } | null>(null);
  const [stagedTagTypes, setStagedTagTypes] = useState<Record<number, string>>({});
  const [stagedCustomTagTypes, setStagedCustomTagTypes] = useState<Record<number, string>>({});
  const [stagedTagInputs, setStagedTagInputs] = useState<Record<number, string>>({});

  const handlePreviewStagedFile = (staged: { file: File; customName: string; previewUrl?: string }) => {
    const url = staged.previewUrl || URL.createObjectURL(staged.file);
    setStagedPreviewFile({
      file: staged.file,
      name: staged.customName || staged.file.name,
      url,
      type: staged.file.type || "application/octet-stream",
      size: staged.file.size,
    });
  };
  const [targetFolder, setTargetFolder] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [uploadMode, setUploadMode] = useState<"existing" | "new">("existing");

  const [existingFolders, setExistingFolders] = useState<FileItem[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);

  // Camera & Crop state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cropTarget, setCropTarget] = useState<{ index: number; file: File; customName: string; previewUrl?: string } | null>(null);

  // File Manager Linking state
  const [fmCurrentPath, setFmCurrentPath] = useState<string>("");
  const [fmItems, setFmItems] = useState<FileItem[]>([]);
  const [fmLoading, setFmLoading] = useState(false);
  const [fmSearchQuery, setFmSearchQuery] = useState("");
  const [selectedFmFiles, setSelectedFmFiles] = useState<{ name: string; path: string; size?: number; contentType?: string }[]>([]);
  const [isLinking, setIsLinking] = useState(false);

  // File Existing Documents & Unlink state
  const [isFilingExisting, setIsFilingExisting] = useState(false);
  const [isUnlinking, setIsUnlinking] = useState(false);

  // In-app Document Preview state
  const [previewDoc, setPreviewDoc] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  // Calculate standard dedicated folder path for this record in File Manager
  const basePath = useMemo(() => {
    let path = "";
    if (folder) {
      path = folder;
    } else if (jobOrder) {
      const customer = (jobOrder.customerName || "Customer").replace(/[^a-zA-Z0-9_-]/g, "_");
      const joNum = jobOrder.jobOrderNumber || (jobOrder.id ? `JO-${jobOrder.id.substring(0, 5)}` : "JO-NEW");
      path = `${customer}/${joNum}`;
    } else if (requisition) {
      const vendorName = (requisition.vendorName || "Vendor").replace(/[^a-zA-Z0-9_-]/g, "_");
      const poNumber = requisition.purchaseOrderNumber || (requisition.id ? `REQ-${requisition.id.substring(0, 5)}` : "REQ-NEW");
      path = `${vendorName}/${poNumber}`;
    } else if (assetSale) {
      const assetId = assetSale.assetId || "asset";
      const buyer = (assetSale.buyerName || "buyer").replace(/\s+/g, "_");
      path = `asset_sales/${assetId}_${buyer}`;
    } else {
      path = "General_Documents";
    }

    if (subfolder) {
      return `${path}/${subfolder}`;
    }
    return path;
  }, [folder, jobOrder, requisition, assetSale, subfolder]);

  // Existing documents currently on the record
  const initialDocs = useMemo<DocumentReference[]>(() => {
    if (jobOrder?.requestDocuments) return jobOrder.requestDocuments;
    if (requisition?.requestDocuments) return requisition.requestDocuments;
    return [];
  }, [jobOrder, requisition]);

  const [activeRecordDocs, setActiveRecordDocs] = useState<DocumentReference[]>([]);

  useEffect(() => {
    setActiveRecordDocs(initialDocs);
  }, [initialDocs]);

  // Fetch subfolders inside basePath for upload tab
  const fetchFolders = useCallback(async () => {
    if (!basePath || !loggedInUser?.businessId) return;

    setIsLoadingFolders(true);
    try {
      const folders = await listItems(loggedInUser.businessId, basePath, "folders");
      setExistingFolders(folders);
      if (folders.length > 0) {
        if (!targetFolder || !folders.some((f) => f.name === targetFolder)) {
          setTargetFolder(folders[0].name);
        }
        setUploadMode("existing");
      } else {
        setUploadMode("new");
        if (!newFolderName) setNewFolderName("Documents");
      }
    } catch (error) {
      console.error("Failed to fetch folders:", error);
      setExistingFolders([]);
      setUploadMode("new");
      if (!newFolderName) setNewFolderName("Documents");
    } finally {
      setIsLoadingFolders(false);
    }
  }, [basePath, loggedInUser?.businessId, targetFolder, newFolderName]);

  // Fetch items from File Manager when on linking tab
  const fetchFmItems = useCallback(async (path: string) => {
    if (!loggedInUser?.businessId) return;
    setFmLoading(true);
    try {
      const items = await listItems(loggedInUser.businessId, path, "all");
      setFmItems(items);
    } catch (err) {
      console.error("Failed to load File Manager items:", err);
      setFmItems([]);
    } finally {
      setFmLoading(false);
    }
  }, [loggedInUser?.businessId]);

  useEffect(() => {
    if (isOpen && activeTab === "file-manager") {
      fetchFmItems(fmCurrentPath);
    }
  }, [isOpen, activeTab, fmCurrentPath, fetchFmItems]);

  useEffect(() => {
    if (isOpen) {
      fetchFolders();
      if (initialDocs.length > 0 && !(jobOrder?.isFiled || requisition?.isFiled)) {
        setActiveTab("file-existing");
      } else {
        setActiveTab("upload");
      }
    } else {
      setIsCameraOpen(false);
      resetState();
    }
  }, [isOpen, fetchFolders, initialDocs.length, jobOrder?.isFiled, requisition?.isFiled]);

  const resetState = () => {
    setFiles([]);
    setNewFolderName("");
    setIsUploading(false);
    setUploadProgress(0);
    setCurrentFileIndex(0);
    setIsCameraOpen(false);
    setSelectedFmFiles([]);
    setFmSearchQuery("");
  };

  const handleOpenCapture = () => {
    setIsCameraOpen(true);
  };

  const finalFolderName = uploadMode === "new" ? newFolderName.trim() || "Documents" : targetFolder;

  // 1. Upload files and file them under dedicated folder
  const handleUpload = async () => {
    if (files.length === 0 || !loggedInUser?.businessId || !basePath) {
      toast({ variant: "destructive", title: "Upload Error", description: "Please select files." });
      return;
    }

    if (!finalFolderName) {
      toast({
        variant: "destructive",
        title: "Folder Not Specified",
        description: "Please select or create a folder for the upload.",
      });
      return;
    }

    setIsUploading(true);
    const fullFolderPath = `${basePath}/${finalFolderName}`;
    const uploadedPaths: DocumentReference[] = [];

    await createFolder(loggedInUser.businessId, fullFolderPath);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const staged = stagedUploadFiles[i];
      const customName = staged?.customName?.trim() || file.name;
      const fileToUpload = customName !== file.name
        ? new File([file], customName, { type: file.type })
        : file;
      const tags = staged?.tags || [];

      setCurrentFileIndex(i);
      setUploadProgress(0);
      try {
        const filePath = `${fullFolderPath}/${fileToUpload.name}`;
        await uploadFile(loggedInUser.businessId, fullFolderPath, fileToUpload, setUploadProgress);
        const publicUrl = await getPublicUrl(loggedInUser.businessId, filePath).catch(() => "");
        uploadedPaths.push({
          path: filePath,
          name: fileToUpload.name,
          url: publicUrl,
          isPrivate: false,
          source: "upload",
          tags,
        });

        // Save metadata record with tags
        await saveFileMetadata(loggedInUser.businessId, filePath, {
          name: fileToUpload.name,
          type: 'file',
          tags,
          linkedEntityType: jobOrder?.id ? 'job_order' : requisition?.id ? 'request' : 'none',
          linkedEntityId: jobOrder?.id || requisition?.id || null,
          linkedEntityName: jobOrder?.jobOrderNumber || (requisition as any)?.requestNumber || (requisition as any)?.title || null,
          user: loggedInUser ? { id: loggedInUser.id, name: loggedInUser.name } : null,
        });
      } catch (error: any) {
        toast({ variant: "destructive", title: `Error uploading ${file.name}`, description: error.message });
      }
    }

    // Call completion callback
    onUploadComplete(uploadedPaths);

    // Automatically mark record as Filed in Firestore if id is present
    if (jobOrder?.id) {
      const existing = jobOrder.requestDocuments || [];
      const updatedDocs = [...existing, ...uploadedPaths];
      setActiveRecordDocs(updatedDocs);
      await updateDoc(doc(db, "job_orders", jobOrder.id), {
        isFiled: true,
        filedFolderPath: fullFolderPath,
        filedAt: new Date().toISOString(),
        requestDocuments: updatedDocs,
      }).catch((e) => console.error("Error marking job order filed:", e));
    } else if (requisition?.id) {
      const existing = requisition.requestDocuments || [];
      const updatedDocs = [...existing, ...uploadedPaths];
      setActiveRecordDocs(updatedDocs);
      await updateDoc(doc(db, "requests", requisition.id), {
        isFiled: true,
        filedFolderPath: fullFolderPath,
        filedAt: new Date().toISOString(),
        requestDocuments: updatedDocs,
      }).catch((e) => console.error("Error marking requisition filed:", e));
    } else {
      setActiveRecordDocs((prev) => [...prev, ...uploadedPaths]);
    }

    toast({
      title: "Uploaded & Filed Successfully!",
      description: `${files.length} file(s) filed to "${fullFolderPath}" in File Manager.`,
    });

    resetState();
    await fetchFolders();
    onOpenChange(false);
  };

  // 2. Link selected files from File Manager
  const toggleSelectFmFile = (file: FileItem) => {
    const fullFilePath = fmCurrentPath ? `${fmCurrentPath}/${file.name}` : file.name;
    setSelectedFmFiles((prev) => {
      const exists = prev.some((f) => f.path === fullFilePath);
      if (exists) {
        return prev.filter((f) => f.path !== fullFilePath);
      } else {
        return [
          ...prev,
          {
            name: file.name,
            path: fullFilePath,
            size: file.metadata?.size,
            contentType: file.metadata?.contentType,
          },
        ];
      }
    });
  };

  const handleLinkFromFM = async () => {
    if (selectedFmFiles.length === 0 || !loggedInUser?.businessId) return;

    setIsLinking(true);
    try {
      const linkedRefs: DocumentReference[] = await Promise.all(
        selectedFmFiles.map(async (f) => {
          let publicUrl = "";
          try {
            publicUrl = await getPublicUrl(loggedInUser.businessId, f.path);
          } catch (e) {}
          return {
            path: f.path,
            name: f.name,
            url: publicUrl,
            isPrivate: false,
            source: "file-manager",
          };
        })
      );

      onUploadComplete(linkedRefs);

      const targetPath = fmCurrentPath || "File Manager Root";

      // Mark record as Fulfilled and Filed
      if (jobOrder?.id) {
        const existing = jobOrder.requestDocuments || [];
        const updatedDocs = [...existing, ...linkedRefs];
        setActiveRecordDocs(updatedDocs);
        await updateDoc(doc(db, "job_orders", jobOrder.id), {
          isFiled: true,
          filedFolderPath: targetPath,
          filedAt: new Date().toISOString(),
          requestDocuments: updatedDocs,
        }).catch((e) => console.error("Error updating job order filed status:", e));
      } else if (requisition?.id) {
        const existing = requisition.requestDocuments || [];
        const updatedDocs = [...existing, ...linkedRefs];
        setActiveRecordDocs(updatedDocs);
        await updateDoc(doc(db, "requests", requisition.id), {
          isFiled: true,
          filedFolderPath: targetPath,
          filedAt: new Date().toISOString(),
          requestDocuments: updatedDocs,
        }).catch((e) => console.error("Error updating requisition filed status:", e));
      } else {
        setActiveRecordDocs((prev) => [...prev, ...linkedRefs]);
      }

      toast({
        title: "Fulfilled & Filed from File Manager!",
        description: `Linked ${selectedFmFiles.length} file(s) from "${targetPath}". Record is now fulfilled and filed.`,
      });

      setSelectedFmFiles([]);
      onOpenChange(false);
    } catch (err: any) {
      console.error("Error linking files:", err);
      toast({
        title: "Error Linking Files",
        description: err.message || "Failed to link files from File Manager.",
        variant: "destructive",
      });
    } finally {
      setIsLinking(false);
    }
  };

  // 3. Unlink / Unattach a document from this record
  const handleUnlinkDocument = async (docToUnlink: DocumentReference | string) => {
    const targetPath = typeof docToUnlink === "string" ? docToUnlink : docToUnlink.path;
    const targetName =
      typeof docToUnlink === "string"
        ? docToUnlink.split("/").pop() || "Document"
        : docToUnlink.name || docToUnlink.path.split("/").pop() || "Document";

    setIsUnlinking(true);
    try {
      const updatedDocs = activeRecordDocs.filter((d) => {
        const p = typeof d === "string" ? d : d.path;
        return p !== targetPath;
      });

      setActiveRecordDocs(updatedDocs);

      // Persist unlinking to Firestore
      if (jobOrder?.id) {
        const updatePayload: any = {
          requestDocuments: updatedDocs,
        };
        if (updatedDocs.length === 0) {
          updatePayload.isFiled = false;
          updatePayload.filedFolderPath = null;
        }
        await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
      } else if (requisition?.id) {
        const updatePayload: any = {
          requestDocuments: updatedDocs,
        };
        if (updatedDocs.length === 0) {
          updatePayload.isFiled = false;
          updatePayload.filedFolderPath = null;
        }
        await updateDoc(doc(db, "requests", requisition.id), updatePayload);
      }

      if (onUnlinkComplete) {
        onUnlinkComplete(updatedDocs);
      }

      toast({
        title: "Document Unlinked / Unattached",
        description: `"${targetName}" was unlinked from this record. The original file remains in File Manager.`,
      });

      if (updatedDocs.length === 0 && activeTab === "file-existing") {
        setActiveTab("upload");
      }
    } catch (err: any) {
      console.error("Error unlinking document:", err);
      toast({
        variant: "destructive",
        title: "Unlink Failed",
        description: err.message || "Failed to unlink document.",
      });
    } finally {
      setIsUnlinking(false);
    }
  };

  // 4. Unlink ALL documents from this record
  const handleUnlinkAllDocuments = async () => {
    if (activeRecordDocs.length === 0) return;

    setIsUnlinking(true);
    try {
      const updatedDocs: DocumentReference[] = [];
      setActiveRecordDocs(updatedDocs);

      if (jobOrder?.id) {
        await updateDoc(doc(db, "job_orders", jobOrder.id), {
          requestDocuments: [],
          isFiled: false,
          filedFolderPath: null,
        });
      } else if (requisition?.id) {
        await updateDoc(doc(db, "requests", requisition.id), {
          requestDocuments: [],
          isFiled: false,
          filedFolderPath: null,
        });
      }

      if (onUnlinkComplete) {
        onUnlinkComplete(updatedDocs);
      }

      toast({
        title: "All Documents Unlinked",
        description: "All documents were unlinked from this record. Original files remain safely in File Manager.",
      });

      setActiveTab("upload");
    } catch (err: any) {
      console.error("Error unlinking all documents:", err);
      toast({
        variant: "destructive",
        title: "Unlink All Failed",
        description: err.message || "Failed to unlink documents.",
      });
    } finally {
      setIsUnlinking(false);
    }
  };

  // 5. File All Existing Documents into dedicated folder
  const handleFileExistingDocuments = async () => {
    if (!loggedInUser?.businessId || !basePath || activeRecordDocs.length === 0) return;

    setIsFilingExisting(true);
    try {
      const dedicatedFolder = `${basePath}/Documents`;
      await createFolder(loggedInUser.businessId, dedicatedFolder);

      if (jobOrder?.id) {
        await updateDoc(doc(db, "job_orders", jobOrder.id), {
          isFiled: true,
          filedFolderPath: dedicatedFolder,
          filedAt: new Date().toISOString(),
        });
      } else if (requisition?.id) {
        await updateDoc(doc(db, "requests", requisition.id), {
          isFiled: true,
          filedFolderPath: dedicatedFolder,
          filedAt: new Date().toISOString(),
        });
      }

      toast({
        title: "Filed Successfully!",
        description: `All ${activeRecordDocs.length} document(s) filed into "${dedicatedFolder}" in File Manager.`,
      });

      onOpenChange(false);
    } catch (err: any) {
      console.error("Error filing existing documents:", err);
      toast({
        title: "Filing Failed",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsFilingExisting(false);
    }
  };

  // 6. In-App Document Preview handlers
  const handlePreviewDoc = async (docRef: DocumentReference | string) => {
    if (!loggedInUser?.businessId) return;
    setIsPreviewLoading(true);
    try {
      const pathStr = typeof docRef === "string" ? docRef : docRef.path;
      const nameStr =
        (typeof docRef === "object" && docRef.name) ||
        pathStr.split("/").pop() ||
        "Document";

      let url =
        typeof docRef === "object" && docRef.url && docRef.url.startsWith("http")
          ? docRef.url
          : "";

      if (!url) {
        url = await getPublicUrl(loggedInUser.businessId, pathStr);
      }

      // 1. Check explicit type on docRef if present
      let fileType = typeof docRef === "object" ? (docRef.type || docRef.contentType || "") : "";

      // 2. Check extensions from name, path, or url
      const extFromPath = pathStr.split("?")[0].split(".").pop()?.toLowerCase();
      const extFromName = nameStr.split("?")[0].split(".").pop()?.toLowerCase();
      const ext = (extFromName && extFromName !== nameStr.toLowerCase() && extFromName.length <= 5)
        ? extFromName
        : (extFromPath && extFromPath.length <= 5 ? extFromPath : "");

      if (!fileType || fileType === "application/octet-stream") {
        if (ext === "pdf" || url.toLowerCase().includes(".pdf")) {
          fileType = "application/pdf";
        } else if (["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg"].includes(ext || "")) {
          fileType = `image/${ext === "jpg" ? "jpeg" : ext}`;
        } else if (["doc", "docx"].includes(ext || "")) {
          fileType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        } else if (["xls", "xlsx"].includes(ext || "")) {
          fileType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        } else if (pathStr.includes("daily_logs") || (typeof docRef === "object" && (docRef.source === "camera" || docRef.source === "daily_log"))) {
          fileType = "image/jpeg";
        } else {
          fileType = "application/octet-stream";
        }
      }

      setPreviewDoc({ url, name: nameStr, type: fileType });
    } catch (err: any) {
      console.error("Error previewing document:", err);
      toast({
        variant: "destructive",
        title: "Error Loading Preview",
        description: err.message || "Failed to load document preview.",
      });
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const handlePreviewFmFile = async (file: FileItem) => {
    if (!loggedInUser?.businessId) return;
    const fullPath = fmCurrentPath ? `${fmCurrentPath}/${file.name}` : file.name;
    await handlePreviewDoc({ path: fullPath, name: file.name });
  };

  // Filter File Manager items by search
  const filteredFmItems = useMemo(() => {
    if (!fmSearchQuery.trim()) return fmItems;
    const q = fmSearchQuery.toLowerCase();
    return fmItems.filter((i) => i.name.toLowerCase().includes(q));
  }, [fmItems, fmSearchQuery]);

  const fmFolders = useMemo(() => filteredFmItems.filter((i) => i.type === "folder"), [filteredFmItems]);
  const fmFiles = useMemo(() => filteredFmItems.filter((i) => i.type === "file"), [filteredFmItems]);

  // Breadcrumbs for File Manager navigation
  const breadcrumbSegments = useMemo(() => {
    if (!fmCurrentPath) return [];
    return fmCurrentPath.split("/").filter(Boolean);
  }, [fmCurrentPath]);

  const handleNavigateBreadcrumb = (index: number) => {
    if (index === -1) {
      setFmCurrentPath("");
    } else {
      const nextPath = breadcrumbSegments.slice(0, index + 1).join("/");
      setFmCurrentPath(nextPath);
    }
  };

  const recordName = jobOrder
    ? `Job Order #${jobOrder.jobOrderNumber}`
    : requisition
    ? `Requisition ${requisition.purchaseOrderNumber || ""}`
    : "Record";

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
        onOpenChange(open);
        if (!open) resetState();
      }}
    >
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-6 pb-2 border-b">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FolderCheck className="h-5 w-5 text-primary" />
              Document Filing & Cloud Linking
            </DialogTitle>
            <Badge variant="outline" className="text-xs font-normal">
              {recordName}
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            Upload new files, capture photos, or link existing documents from File Manager to fulfill and file this record.
          </DialogDescription>
        </DialogHeader>

        <CameraCaptureDialog
          open={isCameraOpen || Boolean(cropTarget)}
          onOpenChange={(open) => {
            if (!open) {
              setIsCameraOpen(false);
              setCropTarget(null);
            }
          }}
          title={cropTarget ? "Crop & Deskew Document" : "Document Scanner"}
          description={cropTarget ? "Adjust the 4 corner pins with live loupe to crop & deskew." : "Position your document within the A4 frame to scan."}
          defaultOrientation="portrait"
          initialImage={cropTarget ? (cropTarget.previewUrl || URL.createObjectURL(cropTarget.file)) : null}
          initialFileName={cropTarget?.customName}
          onCapture={(file) => {
            if (cropTarget) {
              const targetIdx = cropTarget.index;
              const newPreview = URL.createObjectURL(file);
              setFiles((prev) => prev.map((f, i) => (i === targetIdx ? file : f)));
              setStagedUploadFiles((prev) =>
                prev.map((s, i) =>
                  i === targetIdx
                    ? { ...s, file, previewUrl: newPreview }
                    : s
                )
              );
              setCropTarget(null);
            } else {
              setFiles((prev) => [...prev, file]);
              setStagedUploadFiles((prev) => [
                ...prev,
                { file, customName: file.name, tags: [], previewUrl: URL.createObjectURL(file) }
              ]);
            }
          }}
        />

        <div className="flex-1 overflow-y-auto p-6 pt-4 space-y-4">
            <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="w-full">
              <TabsList className="grid grid-cols-2 md:grid-cols-3 w-full mb-4">
                <TabsTrigger value="upload" className="text-xs gap-1.5">
                  <UploadCloud className="h-3.5 w-3.5" />
                  Upload & File
                </TabsTrigger>
                <TabsTrigger value="file-manager" className="text-xs gap-1.5">
                  <Folder className="h-3.5 w-3.5" />
                  Link from File Manager
                </TabsTrigger>
                {activeRecordDocs.length > 0 && (
                  <TabsTrigger value="file-existing" className="text-xs gap-1.5">
                    <Paperclip className="h-3.5 w-3.5" />
                    Attached Documents ({activeRecordDocs.length})
                  </TabsTrigger>
                )}
              </TabsList>

              {/* ========================================================= */}
              {/* TAB 1: UPLOAD & FILE DIRECTLY INTO DEDICATED CLOUD FOLDER */}
              {/* ========================================================= */}
              <TabsContent value="upload" className="space-y-4 focus-visible:outline-none">
                <div className="p-3 bg-muted/40 rounded-lg border text-xs space-y-1">
                  <p className="font-semibold flex items-center gap-1.5 text-foreground">
                    <FolderOpen className="h-4 w-4 text-primary" />
                    Filing Destination in File Manager:
                  </p>
                  <p className="font-mono text-muted-foreground text-[11px] truncate">
                    {basePath}/{finalFolderName || "Documents"}
                  </p>
                </div>

                <RadioGroup
                  value={uploadMode}
                  onValueChange={(value) => setUploadMode(value as "existing" | "new")}
                  className="space-y-3"
                >
                  {existingFolders.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="existing" id="existing" />
                        <Label htmlFor="existing" className="text-xs font-semibold">
                          Upload to Existing Subfolder
                        </Label>
                      </div>
                      {uploadMode === "existing" && (
                        <div className="pl-6">
                          <ScrollArea className="h-24 rounded-md border p-2">
                            {isLoadingFolders ? (
                              <p className="text-xs text-muted-foreground">Loading folders...</p>
                            ) : (
                              existingFolders.map((folder) => (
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
                                  <Label htmlFor={`folder-${folder.name}`} className="font-normal text-xs">
                                    {folder.name}
                                  </Label>
                                </div>
                              ))
                            )}
                          </ScrollArea>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="new" id="new" />
                      <Label htmlFor="new" className="text-xs font-semibold">
                        Create New Subfolder
                      </Label>
                    </div>
                    {uploadMode === "new" && (
                      <div className="pl-6">
                        <Input
                          id="folder-name"
                          value={newFolderName}
                          onChange={(e) => setNewFolderName(e.target.value)}
                          placeholder="e.g., Invoices, Waybills, Drawings"
                          className="h-8 text-xs"
                        />
                      </div>
                    )}
                  </div>
                </RadioGroup>

                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="file-upload" className="text-xs font-semibold">
                      Select Files from Device
                    </Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={handleOpenCapture}
                      disabled={isUploading}
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Snap Photo
                    </Button>
                  </div>
                  <Input
                    id="file-upload"
                    type="file"
                    multiple
                    onChange={(e) => {
                      const newFiles = Array.from(e.target.files || []);
                      setFiles(newFiles);
                      setStagedUploadFiles(newFiles.map(f => ({ 
                        file: f, 
                        customName: f.name, 
                        tags: [], 
                        previewUrl: URL.createObjectURL(f) 
                      })));
                    }}
                    className="text-xs"
                  />
                </div>

                {stagedUploadFiles.length > 0 && (
                  <div className="space-y-2 text-xs bg-muted/20 p-2.5 rounded border">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-foreground">
                        Files Staged for Upload ({stagedUploadFiles.length}):
                      </p>
                      <span className="text-[10px] text-muted-foreground">Preview, rename, or tag below</span>
                    </div>

                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {stagedUploadFiles.map((staged, idx) => {
                        const currentTagType = stagedTagTypes[idx] || "Document";
                        const currentCustomType = stagedCustomTagTypes[idx] || "";
                        const currentInput = stagedTagInputs[idx] || "";

                        const handleAddStagedTag = () => {
                          const effectiveType = currentTagType === "Custom" ? currentCustomType.trim() : currentTagType;
                          const formatted = formatTag(currentInput, effectiveType);
                          if (formatted && !staged.tags.includes(formatted)) {
                            setStagedUploadFiles(prev => prev.map((s, i) => 
                              i === idx ? { ...s, tags: [...s.tags, formatted] } : s
                            ));
                            setStagedTagInputs(prev => ({ ...prev, [idx]: "" }));
                          }
                        };

                        return (
                          <div key={idx} className="p-2.5 rounded-lg border bg-card space-y-2 shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                              {/* Thumbnail with click to preview */}
                              <div
                                className="relative cursor-pointer group shrink-0"
                                onClick={() => handlePreviewStagedFile(staged)}
                                title="Click to preview file"
                              >
                                {staged.file.type.startsWith("image/") && staged.previewUrl ? (
                                  <div className="relative h-9 w-9 rounded border overflow-hidden bg-muted">
                                    <img
                                      src={staged.previewUrl}
                                      alt={staged.customName}
                                      className="h-full w-full object-cover group-hover:opacity-80 transition"
                                    />
                                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                      <Eye className="h-3 w-3 text-white" />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="h-9 w-9 rounded bg-muted/60 border flex items-center justify-center text-primary group-hover:bg-primary/10 transition">
                                    <FileText className="h-4 w-4" />
                                  </div>
                                )}
                              </div>

                              {/* Custom Name */}
                              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                <Input
                                  value={staged.customName}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setStagedUploadFiles(prev => prev.map((s, i) => i === idx ? { ...s, customName: val } : s));
                                  }}
                                  placeholder="File name"
                                  className="h-7 text-xs"
                                />
                              </div>

                              <span className="text-[10px] text-muted-foreground shrink-0 hidden sm:inline">
                                {(staged.file.size / 1024).toFixed(0)} KB
                              </span>

                              {/* Preview Button */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs gap-1 shrink-0"
                                onClick={() => handlePreviewStagedFile(staged)}
                              >
                                <Eye className="h-3 w-3 text-primary" />
                                <span className="hidden sm:inline">Preview</span>
                              </Button>

                              

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive hover:bg-destructive/10 shrink-0"
                                onClick={() => {
                                  setFiles(prev => prev.filter((_, i) => i !== idx));
                                  setStagedUploadFiles(prev => prev.filter((_, i) => i !== idx));
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            {/* Tags section */}
                            <div className="space-y-1.5 pl-1 sm:pl-11 pt-1 border-t border-border/50">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[9.5px] text-muted-foreground mr-0.5 flex items-center gap-0.5">
                                  <Tag className="h-2 w-2" /> Tags:
                                </span>
                                {staged.tags.length === 0 ? (
                                  <span className="text-[9.5px] text-muted-foreground italic">None added</span>
                                ) : (
                                  staged.tags.map((t) => {
                                    const parsed = parseTag(t);
                                    return (
                                      <Badge key={t} variant="secondary" className="text-[9.5px] py-0 px-1.5 h-4 gap-1 font-normal">
                                        {parsed.type ? (
                                          <>
                                            <span className="font-semibold text-primary">{parsed.type}:</span>
                                            <span>{parsed.name}</span>
                                          </>
                                        ) : (
                                          <span>#{parsed.name}</span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setStagedUploadFiles(prev => prev.map((s, i) => 
                                              i === idx ? { ...s, tags: s.tags.filter(tag => tag !== t) } : s
                                            ));
                                          }}
                                          className="hover:text-destructive"
                                        >
                                          <X className="h-2 w-2" />
                                        </button>
                                      </Badge>
                                    );
                                  })
                                )}
                              </div>

                              {/* Preset tags */}
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {DEFAULT_FILE_TAGS.slice(0, 5).map((preset) => {
                                  const isSelected = staged.tags.includes(preset);
                                  return (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => {
                                        setStagedUploadFiles(prev => prev.map((s, i) => {
                                          if (i !== idx) return s;
                                          const newTags = isSelected
                                            ? s.tags.filter(tag => tag !== preset)
                                            : [...s.tags, preset];
                                          return { ...s, tags: newTags };
                                        }));
                                      }}
                                      className={`text-[9px] px-1.5 py-0.2 rounded border transition-colors ${
                                        isSelected
                                          ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                          : 'bg-muted/40 hover:bg-muted text-muted-foreground border-transparent'
                                      }`}
                                    >
                                      {isSelected ? `✓ ${preset}` : `+ ${preset}`}
                                    </button>
                                  );
                                })}
                              </div>

                              {/* Tag Type + Custom Name Input */}
                              <div className="pt-0.5">
                                <div className="flex flex-col sm:flex-row gap-1 items-stretch sm:items-center">
                                  <div className="w-full sm:w-28 shrink-0">
                                    <Select 
                                      value={currentTagType} 
                                      onValueChange={(val) => setStagedTagTypes(prev => ({ ...prev, [idx]: val }))}
                                    >
                                      <SelectTrigger className="h-6 text-[10.5px]">
                                        <SelectValue placeholder="Tag Type" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {DEFAULT_TAG_TYPES.map((type) => (
                                          <SelectItem key={type} value={type} className="text-xs">
                                            {type}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  {currentTagType === "Custom" && (
                                    <Input
                                      value={currentCustomType}
                                      onChange={(e) => setStagedCustomTagTypes(prev => ({ ...prev, [idx]: e.target.value }))}
                                      placeholder="Custom type..."
                                      className="h-6 text-[11px] w-full sm:w-24 shrink-0"
                                    />
                                  )}
                                  <div className="flex items-center gap-1 flex-1">
                                    <Input
                                      value={currentInput}
                                      onChange={(e) => setStagedTagInputs(prev => ({ ...prev, [idx]: e.target.value }))}
                                      placeholder="Tag name (any name you want)..."
                                      className="h-6 text-[11px] flex-1"
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          handleAddStagedTag();
                                        }
                                      }}
                                    />
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="h-6 px-2 text-xs"
                                      onClick={handleAddStagedTag}
                                    >
                                      <Plus className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isUploading && files.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Uploading & Filing file {currentFileIndex + 1} of {files.length}: &quot;{files[currentFileIndex].name}&quot;
                    </p>
                    <Progress value={uploadProgress} />
                  </div>
                )}

                <div className="pt-2 flex justify-end gap-2 border-t">
                  <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                    Close
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleUpload}
                    disabled={files.length === 0 || !finalFolderName || isUploading}
                    className="gap-1.5"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Uploading & Filing...
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-3.5 w-3.5" />
                        Upload & File ({files.length})
                      </>
                    )}
                  </Button>
                </div>
              </TabsContent>

              {/* ========================================================= */}
              {/* TAB 2: LINK ALREADY UPLOADED FILES FROM FILE MANAGER      */}
              {/* ========================================================= */}
              <TabsContent value="file-manager" className="space-y-4 focus-visible:outline-none">
                <div className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg text-xs space-y-1">
                  <p className="font-semibold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <FolderCheck className="h-4 w-4" />
                    Link Cloud Files to Fulfill & File Record
                  </p>
                  <p className="text-muted-foreground text-[11px]">
                    Browse folders in File Manager. Select any previously uploaded waybill, receipt, or drawing to attach and fulfill this record.
                  </p>
                </div>

                {/* Breadcrumbs & Search */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    {/* Breadcrumbs */}
                    <div className="flex items-center gap-1 text-xs overflow-x-auto py-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs gap-1"
                        onClick={() => handleNavigateBreadcrumb(-1)}
                      >
                        <Home className="h-3.5 w-3.5" />
                        <span>Root</span>
                      </Button>
                      {breadcrumbSegments.map((segment, idx) => (
                        <div key={idx} className="flex items-center gap-1">
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs truncate max-w-[120px]"
                            onClick={() => handleNavigateBreadcrumb(idx)}
                          >
                            {segment}
                          </Button>
                        </div>
                      ))}
                    </div>

                    {/* Quick Search */}
                    <div className="relative w-48 shrink-0">
                      <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        placeholder="Search folder..."
                        value={fmSearchQuery}
                        onChange={(e) => setFmSearchQuery(e.target.value)}
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Items Browser */}
                <ScrollArea className="h-64 rounded-md border p-2">
                  {fmLoading ? (
                    <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-2">
                      <Loader2 className="h-6 w-6 animate-spin text-primary" />
                      <p className="text-xs">Browsing File Manager...</p>
                    </div>
                  ) : filteredFmItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-1">
                      <FolderOpen className="h-8 w-8 opacity-40 mb-1" />
                      <p className="text-xs font-semibold">Folder is empty</p>
                      <p className="text-[11px] text-muted-foreground">
                        {fmSearchQuery ? "No files match your search." : "No files or subfolders found here."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {/* Subfolders */}
                      {fmFolders.map((folder) => (
                        <button
                          key={folder.name}
                          type="button"
                          onClick={() => {
                            const next = fmCurrentPath ? `${fmCurrentPath}/${folder.name}` : folder.name;
                            setFmCurrentPath(next);
                          }}
                          className="w-full flex items-center justify-between p-2 rounded hover:bg-muted/60 text-xs transition-colors group text-left"
                        >
                          <div className="flex items-center gap-2">
                            <Folder className="h-4 w-4 text-amber-500 fill-amber-500/20" />
                            <span className="font-semibold text-foreground group-hover:text-primary">{folder.name}</span>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      ))}

                      {/* Files with Checkbox & Unlink if already linked */}
                      {fmFiles.map((file) => {
                        const fullPath = fmCurrentPath ? `${fmCurrentPath}/${file.name}` : file.name;
                        const isSelected = selectedFmFiles.some((f) => f.path === fullPath);
                        const isAlreadyLinked = activeRecordDocs.some(
                          (d) => (typeof d === "string" ? d : d.path) === fullPath
                        );

                        return (
                          <div
                            key={file.name}
                            onClick={() => {
                              if (!isAlreadyLinked) {
                                toggleSelectFmFile(file);
                              }
                            }}
                            className={cn(
                              "flex items-center justify-between p-2 rounded text-xs transition-colors cursor-pointer border",
                              isAlreadyLinked
                                ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
                                : isSelected
                                ? "bg-primary/10 border-primary/30"
                                : "hover:bg-muted/50 border-transparent"
                            )}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              {!isAlreadyLinked ? (
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleSelectFmFile(file)}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              ) : (
                                <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                              )}
                              <FileIcon item={file} className="h-4 w-4 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{file.name}</span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0 pl-2">
                              <span className="text-[10px] text-muted-foreground">
                                {file.metadata?.size ? formatBytes(file.metadata.size) : "—"}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground gap-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePreviewFmFile(file);
                                }}
                                title="Preview file within application"
                              >
                                <Eye className="h-3 w-3" />
                                <span className="hidden sm:inline">Preview</span>
                              </Button>
                              {isAlreadyLinked ? (
                                <div className="flex items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] bg-emerald-100/60 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                                  >
                                    Linked
                                  </Badge>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 gap-1"
                                    disabled={isUnlinking}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUnlinkDocument(fullPath);
                                    }}
                                    title="Unlink / unattach this file from this record"
                                  >
                                    <Unlink className="h-3 w-3" />
                                    <span className="hidden sm:inline">Unlink</span>
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </ScrollArea>

                <div className="flex items-center justify-between pt-2 border-t text-xs">
                  <span className="text-muted-foreground">
                    {selectedFmFiles.length} file{selectedFmFiles.length === 1 ? "" : "s"} selected
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleLinkFromFM}
                      disabled={selectedFmFiles.length === 0 || isLinking}
                      className="gap-1.5"
                    >
                      {isLinking ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Linking...
                        </>
                      ) : (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Link & Fulfill Record ({selectedFmFiles.length})
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* ========================================================= */}
              {/* TAB 3: ATTACHED DOCUMENTS & FILE TO CLOUD FOLDER          */}
              {/* ========================================================= */}
              {activeRecordDocs.length > 0 && (
                <TabsContent value="file-existing" className="space-y-4 focus-visible:outline-none">
                  <div className="p-3 bg-muted/40 rounded-lg border text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-foreground flex items-center gap-1.5">
                        <Paperclip className="h-4 w-4 text-primary" />
                        Attached Documents ({activeRecordDocs.length}):
                      </p>
                      {activeRecordDocs.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs text-destructive hover:bg-destructive/10 gap-1 px-1.5"
                          onClick={handleUnlinkAllDocuments}
                          disabled={isUnlinking}
                          title="Unlink all documents from this record (files remain in File Manager)"
                        >
                          <Unlink className="h-3 w-3" />
                          Unlink All
                        </Button>
                      )}
                    </div>
                    <p className="text-muted-foreground text-[11px]">
                      These documents are currently attached to this record. You can unlink/unattach individual files or file them all into a dedicated folder in File Manager.
                    </p>
                  </div>

                  <ScrollArea className="h-48 rounded-md border p-2">
                    <div className="space-y-1.5">
                      {activeRecordDocs.map((doc, idx) => {
                        const pathStr = typeof doc === "string" ? doc : doc.path;
                        const nameStr =
                          (typeof doc === "object" && doc.name) || pathStr.split("/").pop() || "Document";
                        const docUrl = typeof doc === "object" ? doc.url : "";

                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 p-2 bg-muted/20 hover:bg-muted/40 rounded text-xs transition-colors border border-transparent hover:border-muted"
                          >
                            <div
                              className="flex items-center gap-2 truncate flex-1 min-w-0 cursor-pointer group"
                              onClick={() => handlePreviewDoc(doc)}
                              title="Click to preview document in application"
                            >
                              <Paperclip className="h-3.5 w-3.5 text-primary shrink-0 group-hover:scale-110 transition-transform" />
                              <span className="truncate font-medium text-foreground group-hover:text-primary group-hover:underline">
                                {nameStr}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge variant="outline" className="text-[10px] bg-background">
                                Attached
                              </Badge>

                              {/* IN-APP PREVIEW BUTTON */}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1.5 text-xs text-primary hover:bg-primary/10 gap-1"
                                onClick={() => handlePreviewDoc(doc)}
                                disabled={isPreviewLoading}
                                title="Preview document within web application"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Preview</span>
                              </Button>

                              {/* UNLINK / UNATTACH BUTTON */}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-xs text-destructive border-destructive/25 hover:bg-destructive/10 hover:text-destructive gap-1"
                                onClick={() => handleUnlinkDocument(doc)}
                                disabled={isUnlinking}
                                title="Unlink / unattach this file from this record (the file will remain safely in File Manager)"
                              >
                                <Unlink className="h-3 w-3" />
                                <span>Unlink</span>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>

                  <div className="p-3 bg-background rounded-md border text-xs space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Filing Target Folder in File Manager
                    </Label>
                    <div className="p-2 bg-muted/30 rounded border font-mono text-[11px] truncate">
                      {basePath}/Documents
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t">
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
                      Close
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleFileExistingDocuments}
                      disabled={isFilingExisting}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    >
                      {isFilingExisting ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Filing...
                        </>
                      ) : (
                        <>
                          <FolderCheck className="h-3.5 w-3.5" />
                          File All Documents to Cloud Folder
                        </>
                      )}
                    </Button>
                  </div>
                </TabsContent>
              )}
            </Tabs>
          </div>
      </DialogContent>
    </Dialog>

        {/* Staged File Pre-Upload Preview Modal */}
    <Dialog open={Boolean(stagedPreviewFile)} onOpenChange={(open) => !open && setStagedPreviewFile(null)}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col p-4 sm:p-6 z-[70]">
        {stagedPreviewFile && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base truncate">
                <Eye className="h-4 w-4 text-primary shrink-0" />
                <span>Pre-Upload Preview: {stagedPreviewFile.name}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                {(stagedPreviewFile.size / 1024).toFixed(0)} KB &middot; Ready to upload
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-auto my-3 p-2 bg-muted/20 rounded-md border flex items-center justify-center min-h-[300px]">
              {(stagedPreviewFile.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif)$/i.test(stagedPreviewFile.name)) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={stagedPreviewFile.url}
                  alt={stagedPreviewFile.name}
                  className="max-h-[65vh] max-w-full object-contain rounded"
                />
              ) : stagedPreviewFile.type === 'application/pdf' || stagedPreviewFile.name.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={stagedPreviewFile.url}
                  title={stagedPreviewFile.name}
                  className="w-full h-[65vh] rounded border-0"
                />
              ) : (
                <div className="text-center py-10 space-y-3">
                  <FileText className="h-16 w-16 mx-auto text-muted-foreground/60" />
                  <p className="text-sm font-medium">{stagedPreviewFile.name}</p>
                  <p className="text-xs text-muted-foreground">Standard preview not supported directly in-browser for this file type.</p>
                  <Button asChild variant="outline" size="sm">
                    <a href={stagedPreviewFile.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                      Open in Tab
                    </a>
                  </Button>
                </div>
              )}
            </div>
            <DialogFooter className="flex items-center justify-between sm:justify-between">
              {(stagedPreviewFile.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif)$/i.test(stagedPreviewFile.name)) ? (
                <Button
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs"
                  onClick={() => {
                    const idx = stagedUploadFiles.findIndex(f => (f.customName || f.file.name) === stagedPreviewFile.name || f.file === stagedPreviewFile.file);
                    if (idx !== -1) {
                      const matched = stagedUploadFiles[idx];
                      setStagedPreviewFile(null);
                      setCropTarget({ index: idx, file: matched.file, customName: matched.customName, previewUrl: matched.previewUrl });
                    }
                  }}
                >
                  <Crop className="h-3.5 w-3.5" />
                  <span>Crop / Deskew</span>
                </Button>
              ) : <div />}
              <Button variant="outline" size="sm" onClick={() => setStagedPreviewFile(null)}>
                Close Preview
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>

    {/* In-App Document Preview Modal */}
    <Dialog open={!!previewDoc} onOpenChange={(open) => !open && setPreviewDoc(null)}>
      <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col z-[70]">
        {previewDoc && (
          <>
            <DialogHeader>
              <DialogTitle className="truncate">{previewDoc.name}</DialogTitle>
              <DialogDescription>Document Preview</DialogDescription>
            </DialogHeader>
            <div className="mt-4 flex-1 overflow-auto flex items-center justify-center p-2 bg-muted/20 rounded-md">
              <SmartDocumentPreviewContent doc={previewDoc} />
            </div>
            <DialogFooter className="mt-4 flex justify-between items-center">
              <Button variant="outline" size="sm" asChild>
                <a href={previewDoc.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in New Tab
                </a>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPreviewDoc(null)}>
                Close
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}
