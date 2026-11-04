"use client";

import * as React from "react";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
import { useState, useEffect, useMemo, useRef } from "react";
import { format, isToday, isYesterday, startOfDay } from "date-fns";
import {
  PlusCircle,
  CheckCircle,
  Calendar as CalendarIcon,
  Search,
  FileText,
  Camera,
  Upload,
  Download,
  Trash2,
  Eye,
  X,
  Filter,
  Clock,
  User as UserIcon,
  Tag,
  Paperclip,
  Loader2,
  Inbox,
  ExternalLink,
  Check,
  RefreshCw,
  FolderUp,
  FolderCheck,
  FolderPlus,
  Folder,
  FolderOpen,
  Briefcase,
  Package,
  ArrowRight,
  Share2,
  Plus,
  Crop,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { collection, addDoc, deleteDoc, doc, query, where, onSnapshot, updateDoc, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, createFolder, getPublicUrl, listAllFolderPaths, copyUrlFileToFolder } from "@/lib/firebase-storage";
import { routeDocumentToEntity, saveFileMetadata, DEFAULT_FILE_TAGS, DEFAULT_TAG_TYPES, parseTag, formatTag } from "@/lib/file-metadata-service";
import { cn } from "@/lib/utils";
import { DailyLog, DailyLogAttachment, User } from "@/lib/types";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { FileManagerPickerModal, SelectedFileReference } from "@/components/file-manager-picker-modal";

interface DailyLogsSectionProps {
  loggedInUser: User | null;
  users: User[];
}

export function DailyLogsSection({ loggedInUser, users }: DailyLogsSectionProps) {
  const { toast } = useToast();

  // Logs state from Firestore
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Search and Filter states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [quickDateFilter, setQuickDateFilter] = useState<"ALL" | "TODAY" | "YESTERDAY" | "CUSTOM">("ALL");

  // Create Log Dialog state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [logDate, setLogDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [logTime, setLogTime] = useState<string>(format(new Date(), "HH:mm"));
  const [loggedById, setLoggedById] = useState<string>("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<{ file: File; preview: string; name: string; tags: string[] }[]>([]);

  // Treated Confirmation Alert Dialog
  const [logToTreat, setLogToTreat] = useState<DailyLog | null>(null);
  const [isTreatConfirmOpen, setIsTreatConfirmOpen] = useState(false);
  const [isTreating, setIsTreating] = useState(false);

  // Delete Confirmation Alert Dialog
  const [logToDelete, setLogToDelete] = useState<DailyLog | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // View / Preview Dialog state
  const [activeLog, setActiveLog] = useState<DailyLog | null>(null);
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<DailyLogAttachment | null>(null);

  // Filing & Routing System State
  const [logToFile, setLogToFile] = useState<DailyLog | null>(null);
  const [isFilingOpen, setIsFilingOpen] = useState(false);
  const [routingDestination, setRoutingDestination] = useState<'folder' | 'job_order' | 'request' | 'inventory'>('folder');
  const [filingTags, setFilingTags] = useState<string[]>([]);
  const [filingTagInput, setFilingTagInput] = useState<string>("");
  const [filingTagType, setFilingTagType] = useState<string>("Document");
  const [filingCustomTagType, setFilingCustomTagType] = useState<string>("");

  // Staged attachments tag states
  const [stagedAttachmentTagTypes, setStagedAttachmentTagTypes] = useState<Record<number, string>>({});
  const [stagedAttachmentCustomTagTypes, setStagedAttachmentCustomTagTypes] = useState<Record<number, string>>({});
  const [stagedAttachmentTagInputs, setStagedAttachmentTagInputs] = useState<Record<number, string>>({});
  const [cropTargetAttachment, setCropTargetAttachment] = useState<{ index: number; file: File; name: string; preview: string } | null>(null);

  const [availableFolders, setAvailableFolders] = useState<string[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string>("");
  const [newFolderInput, setNewFolderInput] = useState<string>("");
  const [isCreatingNewFolder, setIsCreatingNewFolder] = useState(false);

  // Entity lists for routing
  const [jobOrdersList, setJobOrdersList] = useState<{ id: string; jobOrderNumber: string; customerName: string }[]>([]);
  const [selectedJobOrderId, setSelectedJobOrderId] = useState<string>("");

  const [requestsList, setRequestsList] = useState<{ id: string; requestNumber: string; title: string; displayLabel?: string }[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string>("");

  const [inventoryList, setInventoryList] = useState<{ id: string; name: string }[]>([]);
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState<string>("");

  const [isFiling, setIsFiling] = useState(false);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [loadingEntities, setLoadingEntities] = useState(false);

  // Camera and File Manager Linking States
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isFmPickerOpen, setIsFmPickerOpen] = useState(false);
  const [linkedAttachments, setLinkedAttachments] = useState<DailyLogAttachment[]>([]);
  const [targetLogForLinking, setTargetLogForLinking] = useState<DailyLog | null>(null);

  // File input ref for local file selection
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 1. Subscribe to real-time daily_logs from Firestore
  useEffect(() => {
    if (!loggedInUser?.businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, "daily_logs"),
      where("businessId", "==", loggedInUser.businessId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: DailyLog[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DailyLog, "id">),
        }));
        // Sort descending by date & time or createdAt
        list.sort((a, b) => {
          const timeA = new Date(a.date + (a.time ? `T${a.time}` : "")).getTime() || new Date(a.createdAt || 0).getTime();
          const timeB = new Date(b.date + (b.time ? `T${b.time}` : "")).getTime() || new Date(b.createdAt || 0).getTime();
          return timeB - timeA;
        });
        setLogs(list);
        setLoading(false);
      },
      (error) => {
        console.error("Error loading daily logs:", error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [loggedInUser?.businessId]);

  // Set default loggedById when dialog opens or loggedInUser changes
  useEffect(() => {
    if (loggedInUser && !loggedById) {
      setLoggedById(loggedInUser.id);
    }
  }, [loggedInUser, loggedById]);

  // 2. Filter logs based on search and date
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // Exclude logs marked as treated (they are removed from the active Daily Dump table)
      if (log.isTreated) return false;

      // Date filter
      if (quickDateFilter === "TODAY") {
        if (!log.date) return false;
        const logD = new Date(log.date);
        if (!isToday(logD)) return false;
      } else if (quickDateFilter === "YESTERDAY") {
        if (!log.date) return false;
        const logD = new Date(log.date);
        if (!isYesterday(logD)) return false;
      } else if (quickDateFilter === "CUSTOM" && selectedDate) {
        if (!log.date) return false;
        const targetStr = format(selectedDate, "yyyy-MM-dd");
        const logDateStr = log.date.split("T")[0];
        if (logDateStr !== targetStr) return false;
      }

      // Search query filter (matches title, description, loggedByName)
      if (searchQuery.trim()) {
        const queryLower = searchQuery.toLowerCase();
        const matchTitle = (log.title || "").toLowerCase().includes(queryLower);
        const matchDesc = (log.description || "").toLowerCase().includes(queryLower);
        const matchAuthor = (log.loggedByName || "").toLowerCase().includes(queryLower);
        if (!matchTitle && !matchDesc && !matchAuthor) return false;
      }

      return true;
    });
  }, [logs, quickDateFilter, selectedDate, searchQuery]);

  // 3. Handle snapping photo or selecting file
  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newAttachments: { file: File; preview: string; name: string; tags: string[] }[] = [];
    Array.from(files).forEach((file) => {
      const isImg = file.type.startsWith("image/");
      const preview = isImg ? URL.createObjectURL(file) : "";
      newAttachments.push({ file, preview, name: file.name, tags: [] });
    });

    setAttachments((prev) => [...prev, ...newAttachments]);
    // Reset file input value so same file can be selected again
    e.target.value = "";
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => {
      const copy = [...prev];
      if (copy[index]?.preview) {
        URL.revokeObjectURL(copy[index].preview);
      }
      copy.splice(index, 1);
      return copy;
    });
  };

  // Handle confirming file selection from File Manager
  const handleFmConfirm = async (selectedFiles: SelectedFileReference[]) => {
    if (selectedFiles.length === 0) return;

    const mapped: DailyLogAttachment[] = selectedFiles.map((f) => ({
      name: f.name,
      url: f.url,
      path: f.path,
      size: f.size,
      type: f.contentType || "application/octet-stream",
    }));

    if (targetLogForLinking) {
      try {
        const existingAttachments = targetLogForLinking.attachments || [];
        const combined = [...existingAttachments, ...mapped];
        const folderPath = selectedFiles[0].path
          ? selectedFiles[0].path.split("/").slice(0, -1).join("/")
          : "File_Manager";

        await updateDoc(doc(db, "daily_logs", targetLogForLinking.id), {
          attachments: combined,
          isFiled: true,
          filedFolderPath: folderPath,
          filedAt: new Date().toISOString(),
          filedByName: loggedInUser?.name || "Staff",
        });

        toast({
          title: "Files Linked & Filed!",
          description: `${mapped.length} document(s) linked from folder "${folderPath}".`,
        });
      } catch (err: any) {
        console.error("Error linking files to log:", err);
        toast({
          title: "Failed to Link Files",
          description: err.message,
          variant: "destructive",
        });
      } finally {
        setTargetLogForLinking(null);
      }
    } else {
      setLinkedAttachments((prev) => [...prev, ...mapped]);
      setIsFmPickerOpen(false);
      toast({
        title: "Files Added",
        description: `${mapped.length} document(s) selected from File Manager.`,
      });
    }
  };

  // 4. Open Create Record Modal
  const handleOpenCreateModal = () => {
    setTitle("");
    setLogDate(format(new Date(), "yyyy-MM-dd"));
    setLogTime(format(new Date(), "HH:mm"));
    setLoggedById(loggedInUser?.id || "");
    setDescription("");
    setAttachments([]);
    setLinkedAttachments([]);
    setIsCreateOpen(true);
  };

  // 5. Submit New Daily Log Record
  const handleSaveRecord = async () => {
    if (!loggedInUser?.businessId) {
      toast({ title: "Authentication required", variant: "destructive" });
      return;
    }

    if (!title.trim() && !description.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter a title, reference, or description for this record.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const uploadedAttachments: DailyLogAttachment[] = [];

      // Upload any snapped photos or files to Firebase Storage
      if (attachments.length > 0) {
        const dateFolder = logDate || format(new Date(), "yyyy-MM-dd");
        const fullFolderPath = `daily_logs/${dateFolder}`;
        await createFolder(loggedInUser.businessId, fullFolderPath);

        for (const item of attachments) {
          const sanitizedFileName = `${Date.now()}_${item.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
          const renamedFile = new File([item.file], sanitizedFileName, { type: item.file.type });
          const relativePath = `${fullFolderPath}/${sanitizedFileName}`;

          await uploadFile(loggedInUser.businessId, fullFolderPath, renamedFile, () => {});
          const downloadUrl = await getPublicUrl(loggedInUser.businessId, relativePath);

          uploadedAttachments.push({
            name: item.name,
            url: downloadUrl,
            type: item.file.type || "application/octet-stream",
            size: item.file.size,
            path: relativePath,
            tags: item.tags || [],
          });

          await saveFileMetadata(loggedInUser.businessId, relativePath, {
            name: item.name,
            type: 'file',
            tags: item.tags || [],
            linkedEntityType: 'daily_log',
            user: { id: loggedInUser.id, name: loggedInUser.name },
          });
        }
      }

      const authorUser = users.find((u) => u.id === loggedById) || loggedInUser;
      const authorName = authorUser?.name || "Staff";

      // Combine uploaded local files and linked files
      const allFinalAttachments = [...uploadedAttachments, ...linkedAttachments];

      let isFiled = false;
      let filedFolderPath: string | null = null;
      let filedAt: string | null = null;
      let filedByName: string | null = null;

      if (linkedAttachments.length > 0 && uploadedAttachments.length === 0) {
        const firstLinkedPath = linkedAttachments[0].path;
        filedFolderPath = firstLinkedPath ? firstLinkedPath.split("/").slice(0, -1).join("/") : "File_Manager";
        isFiled = true;
        filedAt = new Date().toISOString();
        filedByName = authorName;
      }

      const newLogData: Omit<DailyLog, "id"> = {
        businessId: loggedInUser.businessId,
        title: title.trim() || `Daily Log - ${format(new Date(logDate), "dd MMM")}`,
        category: "General",
        description: description.trim(),
        date: logDate,
        time: logTime,
        loggedById: authorUser?.id || loggedInUser.id,
        loggedByName: authorName,
        attachments: allFinalAttachments,
        isTreated: false,
        treatedAt: null,
        treatedById: null,
        treatedByName: null,
        createdAt: new Date().toISOString(),
        isFiled,
        filedFolderPath,
        filedAt,
        filedByName,
      };

      await addDoc(collection(db, "daily_logs"), newLogData);

      toast({
        title: "Daily Log Created!",
        description: `Record "${newLogData.title}" has been saved to the Daily Dump table.`,
      });

      setIsCreateOpen(false);
      // Clean up object URLs
      attachments.forEach((a) => {
        if (a.preview) URL.revokeObjectURL(a.preview);
      });
      setAttachments([]);
      setLinkedAttachments([]);
    } catch (err: any) {
      console.error("Error creating daily log:", err);
      toast({
        title: "Error Saving Record",
        description: err.message || "Failed to save daily log record.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // 6. Handle "Treated" Action (Deletes/removes record from the Daily Dump table)
  const handleConfirmTreated = async () => {
    if (!logToTreat) return;

    setIsTreating(true);
    try {
      // Delete the record completely from Firestore as requested:
      // "and there will be a treated button if clicked the record will delete from the Daily dump table"
      await archiveAndSoftDelete({
        collectionName: "daily_logs",
        id: logToTreat.id,
        docData: logToTreat,
        user: loggedInUser,
        businessId: loggedInUser?.businessId,
      });

      toast({
        title: "Record Treated & Removed",
        description: `"${logToTreat.title}" has been marked as treated and deleted from the Daily Dump table.`,
      });

      setIsTreatConfirmOpen(false);
      setLogToTreat(null);
      if (activeLog?.id === logToTreat.id) {
        setIsViewDetailsOpen(false);
      }
    } catch (err: any) {
      console.error("Error treating log:", err);
      toast({
        title: "Failed to Treat Record",
        description: err.message || "Could not remove log record.",
        variant: "destructive",
      });
    } finally {
      setIsTreating(false);
    }
  };

  // 7. Handle Delete Action
  const handleConfirmDelete = async () => {
    if (!logToDelete) return;

    setIsDeleting(true);
    try {
      await archiveAndSoftDelete({
        collectionName: "daily_logs",
        id: logToDelete.id,
        docData: logToDelete,
        user: loggedInUser,
        businessId: loggedInUser?.businessId,
      });
      toast({
        title: "Record Deleted",
        description: `"${logToDelete.title}" has been permanently removed.`,
      });
      setIsDeleteConfirmOpen(false);
      setLogToDelete(null);
      if (activeLog?.id === logToDelete.id) {
        setIsViewDetailsOpen(false);
      }
    } catch (err: any) {
      console.error("Error deleting log:", err);
      toast({
        title: "Error Deleting",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // 8. Filing System: Open Modal to file document into File Manager or Route to Job, Request, or Inventory
  const handleOpenFileModal = async (log: DailyLog) => {
    if (!loggedInUser?.businessId) return;
    setLogToFile(log);
    setIsFilingOpen(true);
    setLoadingFolders(true);
    setLoadingEntities(true);
    setIsCreatingNewFolder(false);
    setNewFolderInput("");
    setRoutingDestination("folder");
    setFilingTags(log.tags && log.tags.length > 0 ? [...log.tags] : ["Daily Log"]);
    setFilingTagInput("");

    const currentYear = new Date().getFullYear();
    const defaultSuggest = `Waybills/${currentYear}`;
    setSelectedFolder(defaultSuggest);

    try {
      // 1. Load folders
      const paths = await listAllFolderPaths(loggedInUser.businessId);
      const defaults = [
        `Waybills/${currentYear}`,
        "Waybills",
        "Material_Deliveries",
        "Workshop_Memos",
        "Stock_Intake",
        "General_Documents",
      ];
      const combined = Array.from(new Set([...defaults, ...paths]));
      setAvailableFolders(combined);

      // 2. Load Job Orders, Requests, and Inventory Items in parallel
      const [joSnap, reqSnap, invSnap] = await Promise.all([
        getDocs(query(collection(db, "job_orders"), where("businessId", "==", loggedInUser.businessId))),
        getDocs(query(collection(db, "requests"), where("businessId", "==", loggedInUser.businessId))),
        getDocs(query(collection(db, "inventory_items"), where("businessId", "==", loggedInUser.businessId))),
      ]);

      const jobs = joSnap.docs.map(d => ({
        id: d.id,
        jobOrderNumber: d.data().jobOrderNumber || d.id,
        customerName: d.data().customerName || 'Customer',
      }));
      setJobOrdersList(jobs);
      if (jobs.length > 0) setSelectedJobOrderId(jobs[0].id);

      const reqs = reqSnap.docs.map(d => {
        const data = d.data();
        const poNum = data.purchaseOrderNumber || data.requestNumber || data.poNumber || (d.id.length > 8 ? `REQ-${d.id.slice(0, 6).toUpperCase()}` : d.id);
        const desc = data.description || (data.vendorName ? `Vendor: ${data.vendorName}` : (data.items?.[0]?.name ? `${data.items[0].name}${data.items.length > 1 ? ` (+${data.items.length - 1} items)` : ''}` : 'Requisition'));
        const dateStr = data.date ? ` (${data.date})` : '';
        const costStr = typeof data.totalCost === 'number' && data.totalCost > 0 ? ` [${data.currency || 'NGN'} ${data.totalCost.toLocaleString()}]` : '';
        return {
          id: d.id,
          requestNumber: poNum,
          title: `${desc}${dateStr}${costStr}`,
          displayLabel: `PO #${poNum} — ${desc}${costStr}`,
        };
      });
      reqs.sort((a, b) => b.requestNumber.localeCompare(a.requestNumber));
      setRequestsList(reqs);
      if (reqs.length > 0) setSelectedRequestId(reqs[0].id);

      const items = invSnap.docs.map(d => ({
        id: d.id,
        name: d.data().name || 'Item',
      }));
      setInventoryList(items);
      if (items.length > 0) setSelectedInventoryItemId(items[0].id);
    } catch (e) {
      console.error("Error fetching routing destinations:", e);
      setAvailableFolders([`Waybills/${currentYear}`, "Waybills", "Material_Deliveries"]);
    } finally {
      setLoadingFolders(false);
      setLoadingEntities(false);
    }
  };

  const handleConfirmFiling = async () => {
    if (!logToFile || !loggedInUser?.businessId) return;

    setIsFiling(true);
    try {
      const businessId = loggedInUser.businessId;
      const atts = logToFile.attachments || [];

      if (routingDestination === "folder") {
        const targetFolder = isCreatingNewFolder ? newFolderInput.trim() : selectedFolder.trim();
        if (!targetFolder) {
          toast({
            title: "Folder Required",
            description: "Please specify or select a folder in File Manager.",
            variant: "destructive",
          });
          setIsFiling(false);
          return;
        }

        await createFolder(businessId, targetFolder);

        // Copy each attachment into target folder & save metadata with tags
        for (const att of atts) {
          if (att.url) {
            await copyUrlFileToFolder(businessId, att.url, targetFolder, att.name);
            const targetFilePath = `${targetFolder}/${att.name}`;
            await saveFileMetadata(businessId, targetFilePath, {
              name: att.name,
              type: 'file',
              tags: filingTags,
              linkedEntityType: 'daily_log',
              linkedEntityId: logToFile.id,
              linkedEntityName: logToFile.title,
              user: { id: loggedInUser.id, name: loggedInUser.name },
            });
          }
        }

        await updateDoc(doc(db, "daily_logs", logToFile.id), {
          isFiled: true,
          filedFolderPath: targetFolder,
          filedAt: new Date().toISOString(),
          filedByName: loggedInUser.name,
          filedById: loggedInUser.id,
          tags: filingTags,
        });

        toast({
          title: "Filed Successfully!",
          description: `Document(s) filed to "${targetFolder}" with tags: ${filingTags.join(', ') || 'None'}.`,
        });
      } else if (routingDestination === "job_order") {
        const matchedJob = jobOrdersList.find(j => j.id === selectedJobOrderId);
        if (!matchedJob) {
          toast({ title: "Select a Job Order", variant: "destructive" });
          setIsFiling(false);
          return;
        }

        for (const att of atts) {
          if (att.url) {
            await routeDocumentToEntity({
              businessId,
              fileUrl: att.url,
              filePath: att.path || `daily_logs/${att.name}`,
              fileName: att.name,
              fileType: att.type,
              fileSize: att.size,
              tags: filingTags,
              entityType: 'job_order',
              entityId: matchedJob.id,
              entityName: matchedJob.jobOrderNumber,
              user: { id: loggedInUser.id, name: loggedInUser.name },
            });
          }
        }

        await updateDoc(doc(db, "daily_logs", logToFile.id), {
          isFiled: true,
          filedAt: new Date().toISOString(),
          filedByName: loggedInUser.name,
          filedById: loggedInUser.id,
          linkedJobOrderId: matchedJob.id,
          linkedJobOrderNumber: matchedJob.jobOrderNumber,
          tags: filingTags,
        });

        toast({
          title: "Routed to Job Order!",
          description: `Attachments routed & linked to Job Order #${matchedJob.jobOrderNumber}.`,
        });
      } else if (routingDestination === "request") {
        const matchedReq = requestsList.find(r => r.id === selectedRequestId);
        if (!matchedReq) {
          toast({ title: "Select a Request", variant: "destructive" });
          setIsFiling(false);
          return;
        }

        for (const att of atts) {
          if (att.url) {
            await routeDocumentToEntity({
              businessId,
              fileUrl: att.url,
              filePath: att.path || `daily_logs/${att.name}`,
              fileName: att.name,
              fileType: att.type,
              fileSize: att.size,
              tags: filingTags,
              entityType: 'request',
              entityId: matchedReq.id,
              entityName: matchedReq.requestNumber,
              user: { id: loggedInUser.id, name: loggedInUser.name },
            });
          }
        }

        await updateDoc(doc(db, "daily_logs", logToFile.id), {
          isFiled: true,
          filedAt: new Date().toISOString(),
          filedByName: loggedInUser.name,
          filedById: loggedInUser.id,
          linkedRequestId: matchedReq.id,
          linkedRequestNumber: matchedReq.requestNumber,
          tags: filingTags,
        });

        toast({
          title: "Routed to Requisition / PO!",
          description: `Attachments routed & linked to PO #${matchedReq.requestNumber}.`,
        });
      } else if (routingDestination === "inventory") {
        const matchedInv = inventoryList.find(i => i.id === selectedInventoryItemId);
        if (!matchedInv) {
          toast({ title: "Select an Inventory Item", variant: "destructive" });
          setIsFiling(false);
          return;
        }

        for (const att of atts) {
          if (att.url) {
            await routeDocumentToEntity({
              businessId,
              fileUrl: att.url,
              filePath: att.path || `daily_logs/${att.name}`,
              fileName: att.name,
              fileType: att.type,
              fileSize: att.size,
              tags: filingTags,
              entityType: 'inventory',
              entityId: matchedInv.id,
              entityName: matchedInv.name,
              user: { id: loggedInUser.id, name: loggedInUser.name },
            });
          }
        }

        await updateDoc(doc(db, "daily_logs", logToFile.id), {
          isFiled: true,
          filedAt: new Date().toISOString(),
          filedByName: loggedInUser.name,
          filedById: loggedInUser.id,
          linkedInventoryItemId: matchedInv.id,
          linkedInventoryItemName: matchedInv.name,
          tags: filingTags,
        });

        toast({
          title: "Routed to Inventory!",
          description: `Attachments routed & linked to Inventory Item "${matchedInv.name}".`,
        });
      }

      setIsFilingOpen(false);
      setLogToFile(null);
    } catch (err: any) {
      console.error("Error filing document:", err);
      toast({
        title: "Filing Failed",
        description: err.message || "Could not file document into File Manager.",
        variant: "destructive",
      });
    } finally {
      setIsFiling(false);
    }
  };

  // Helper function to download an attachment directly
  const handleDownloadFile = async (url: string, filename: string) => {
    try {
      toast({ title: "Downloading file...", description: filename });
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      // Fallback: open in new tab
      window.open(url, "_blank");
    }
  };

  return (
    <div className="space-y-4 pt-4">
      {/* Daily Logs Table Card */}
      <Card className="border shadow-sm">
        <CardHeader className="p-4 md:p-6 pb-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-xl font-bold flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Daily Logs & Workshop Records
                </CardTitle>
                <Badge variant="secondary" className="font-semibold text-xs px-2 py-0.5">
                  {filteredLogs.length} Active {filteredLogs.length === 1 ? "Log" : "Logs"}
                </Badge>
                {logs.filter(l => !l.isTreated).length > 0 && (
                  <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs px-2 py-0.5 shadow-xs" title="Untreated dump entries awaiting processing">
                    <Clock className="h-3 w-3 mr-1 text-amber-600 animate-pulse" />
                    {logs.filter(l => !l.isTreated).length} Untreated
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs md:text-sm mt-1">
                Record incoming waybills, material deliveries, drop-offs, and workshop notes. Staff can review and
                click <strong>Treated</strong> once processed to clear the record.
              </CardDescription>
            </div>

            <Button
              onClick={handleOpenCreateModal}
              size="default"
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-xs gap-2 shrink-0 self-start md:self-auto"
            >
              <PlusCircle className="h-4 w-4" />
              Create Record
            </Button>
          </div>

          {/* Search, Filter Toolbar & Calendar Filter */}
          <div className="mt-4 pt-4 border-t flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Left: Search Input */}
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search logs, waybills, notes, staff..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right: Date Filter Buttons & Calendar Picker */}
            <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
              <Button
                variant={quickDateFilter === "ALL" ? "default" : "outline"}
                size="sm"
                className="h-8 text-xs px-2.5"
                onClick={() => {
                  setQuickDateFilter("ALL");
                  setSelectedDate(undefined);
                }}
              >
                All Dates
              </Button>
              <Button
                variant={quickDateFilter === "TODAY" ? "default" : "outline"}
                size="sm"
                className="h-8 text-xs px-2.5"
                onClick={() => {
                  setQuickDateFilter("TODAY");
                  setSelectedDate(new Date());
                }}
              >
                Today
              </Button>
              <Button
                variant={quickDateFilter === "YESTERDAY" ? "default" : "outline"}
                size="sm"
                className="h-8 text-xs px-2.5"
                onClick={() => {
                  setQuickDateFilter("YESTERDAY");
                  const yesterday = new Date();
                  yesterday.setDate(yesterday.getDate() - 1);
                  setSelectedDate(yesterday);
                }}
              >
                Yesterday
              </Button>

              {/* Calendar Popover */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={quickDateFilter === "CUSTOM" ? "default" : "outline"}
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                  >
                    <CalendarIcon className="h-3.5 w-3.5" />
                    <span>
                      {quickDateFilter === "CUSTOM" && selectedDate
                        ? format(selectedDate, "dd MMM yyyy")
                        : "Pick Date"}
                    </span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    onSelect={(date) => {
                      if (date) {
                        setSelectedDate(date);
                        setQuickDateFilter("CUSTOM");
                      }
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              {(searchQuery || quickDateFilter !== "ALL") && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearchQuery("");
                    setQuickDateFilter("ALL");
                    setSelectedDate(undefined);
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        {/* Table Content */}
        <CardContent className="p-0 border-t">
          {loading ? (
            <div className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin mb-2 text-primary" />
              <p className="text-sm">Loading daily logs...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground">
              <Inbox className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-semibold text-foreground">No active daily logs found</p>
              <p className="text-xs text-muted-foreground max-w-sm mt-1">
                {searchQuery || quickDateFilter !== "ALL"
                  ? "No records match the current filters. Try adjusting your search query or date range."
                  : "All workshop waybills, deliveries, and memos are treated and up to date! Click 'Create Record' to log a new entry."}
              </p>
              <Button onClick={handleOpenCreateModal} variant="outline" size="sm" className="mt-4 gap-1.5 text-xs">
                <PlusCircle className="h-3.5 w-3.5" />
                Create First Record
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[140px] text-xs font-semibold">Date & Time</TableHead>
                    <TableHead className="w-[200px] text-xs font-semibold">Reference / Subject</TableHead>
                    <TableHead className="text-xs font-semibold">Instructions & Description</TableHead>
                    <TableHead className="w-[100px] text-xs font-semibold text-center">Attachment(s)</TableHead>
                    <TableHead className="w-[130px] text-xs font-semibold">Filing Status</TableHead>
                    <TableHead className="w-[130px] text-xs font-semibold">Logged By</TableHead>
                    <TableHead className="w-[180px] text-xs font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => {
                    const attachmentsCount = log.attachments?.length || 0;
                    const dateFormatted = log.date ? format(new Date(log.date), "dd MMM yyyy") : "—";

                    return (
                      <TableRow key={log.id} className="hover:bg-muted/40 transition-colors">
                        {/* Date & Time */}
                        <TableCell className="text-xs py-3 align-top">
                          <div className="font-semibold text-foreground">{dateFormatted}</div>
                          {log.time && (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                              <Clock className="h-3 w-3" />
                              {log.time}
                            </div>
                          )}
                        </TableCell>

                        {/* Reference / Title */}
                        <TableCell className="text-xs py-3 align-top font-medium">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground break-words">{log.title}</span>
                            {!log.isTreated && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300 font-semibold animate-pulse">
                                Untreated
                              </Badge>
                            )}
                          </div>
                        </TableCell>

                        {/* Description */}
                        <TableCell className="text-xs py-3 align-top">
                          <p className="line-clamp-2 text-muted-foreground whitespace-pre-wrap break-words">
                            {log.description || "—"}
                          </p>
                          {log.description && log.description.length > 80 && (
                            <button
                              onClick={() => {
                                setActiveLog(log);
                                setIsViewDetailsOpen(true);
                              }}
                              className="text-[11px] text-primary hover:underline font-medium mt-0.5 inline-block"
                            >
                              View full details...
                            </button>
                          )}
                        </TableCell>

                        {/* Attachments / Snaps */}
                        <TableCell className="text-xs py-3 align-top text-center">
                          {attachmentsCount > 0 ? (
                            <div className="flex flex-col items-center gap-1">
                              {log.attachments?.[0]?.type?.startsWith("image/") ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewAttachment(log.attachments![0]);
                                  }}
                                  className="relative group rounded border overflow-hidden w-10 h-10 bg-muted hover:ring-2 hover:ring-primary transition-all inline-block"
                                  title="Click to preview image"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={log.attachments[0].url}
                                    alt={log.attachments[0].name}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-[11px] px-2 gap-1"
                                  onClick={() => {
                                    setActiveLog(log);
                                    setIsViewDetailsOpen(true);
                                  }}
                                >
                                  <Paperclip className="h-3 w-3 text-primary" />
                                  <span>{attachmentsCount} file{attachmentsCount > 1 ? "s" : ""}</span>
                                </Button>
                              )}
                              {attachmentsCount > 1 && (
                                <span className="text-[10px] text-muted-foreground font-medium">
                                  +{attachmentsCount - 1} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">None</span>
                          )}
                        </TableCell>

                        {/* Filing Status */}
                        <TableCell className="text-xs py-3 align-top">
                          {attachmentsCount === 0 ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setTargetLogForLinking(log)}
                              className="h-6 text-[11px] px-2 text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-800 gap-1 font-medium"
                              title="Link existing document from File Manager"
                            >
                              <Folder className="h-3 w-3 text-amber-500" />
                              <span>Link File</span>
                            </Button>
                          ) : log.isFiled ? (
                            <div className="flex flex-col items-start gap-1">
                              {log.linkedJobOrderId ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 font-medium flex items-center gap-1"
                                >
                                  <Briefcase className="h-3 w-3 text-blue-600" />
                                  <span>Job #{log.linkedJobOrderNumber}</span>
                                </Badge>
                              ) : log.linkedRequestId ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 font-medium flex items-center gap-1"
                                >
                                  <FileText className="h-3 w-3 text-purple-600" />
                                  <span>Req #{log.linkedRequestNumber}</span>
                                </Badge>
                              ) : log.linkedInventoryItemId ? (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1"
                                >
                                  <Package className="h-3 w-3 text-amber-600" />
                                  <span>{log.linkedInventoryItemName}</span>
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1"
                                >
                                  <FolderCheck className="h-3 w-3 text-emerald-600" />
                                  <span>Filed</span>
                                </Badge>
                              )}
                              {log.filedFolderPath && (
                                <span
                                  className="text-[10px] text-muted-foreground truncate max-w-[120px]"
                                  title={log.filedFolderPath}
                                >
                                  {log.filedFolderPath}
                                </span>
                              )}
                              {log.tags && log.tags.length > 0 && (
                                <div className="flex flex-wrap gap-0.5 max-w-[130px]">
                                  {log.tags.slice(0, 2).map((t) => (
                                    <span key={t} className="text-[9px] text-muted-foreground bg-muted px-1 rounded">
                                      #{t}
                                    </span>
                                  ))}
                                  {log.tags.length > 2 && (
                                    <span className="text-[9px] text-muted-foreground">+{log.tags.length - 2}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenFileModal(log)}
                              className="h-6 text-[11px] px-2 text-primary border-primary/30 hover:bg-primary/10 gap-1 font-medium"
                              title="File or route document to Job, Request, Inventory, or Folder"
                            >
                              <FolderUp className="h-3 w-3" />
                              <span>File & Route</span>
                            </Button>
                          )}
                        </TableCell>

                        {/* Logged By */}
                        <TableCell className="text-xs py-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <div className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">
                              {(log.loggedByName || "U").charAt(0).toUpperCase()}
                            </div>
                            <span className="truncate max-w-[100px] font-medium text-foreground">
                              {log.loggedByName}
                            </span>
                          </div>
                        </TableCell>

                        {/* Actions: Treated, View, Delete */}
                        <TableCell className="text-xs py-3 align-top text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Treated Button */}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setLogToTreat(log);
                                setIsTreatConfirmOpen(true);
                              }}
                              className="h-7 text-xs px-2.5 font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-900/60"
                              title="Mark this log as treated (removes from active list)"
                            >
                              <CheckCircle className="h-3.5 w-3.5 mr-1 text-emerald-600 dark:text-emerald-400" />
                              Treated
                            </Button>

                            {/* View / Details */}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setActiveLog(log);
                                setIsViewDetailsOpen(true);
                              }}
                              title="View full record details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>

                            {/* Delete */}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => {
                                setLogToDelete(log);
                                setIsDeleteConfirmOpen(true);
                              }}
                              title="Delete record"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ========================================================================= */}
      {/* 1. CREATE RECORD / NEW DAILY LOG MODAL DIALOG                            */}
      {/* ========================================================================= */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-0">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              New Daily Log Entry (Workshop Dump)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Log incoming deliveries, waybills, and workshop memos. Records remain in the Daily Dump table until marked as treated.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-2 space-y-4">
            {/* Title & Logged By */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="log-title" className="text-xs font-semibold">
                  Title / Waybill / Reference <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="log-title"
                  placeholder="e.g. Waybill #WB-4091 from Dangote, Drop-off 10x Flanges, etc."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="log-author" className="text-xs font-semibold">
                  Logged By (Staff)
                </Label>
                <Select value={loggedById} onValueChange={setLoggedById}>
                  <SelectTrigger id="log-author" className="h-9 text-xs">
                    <SelectValue placeholder="Select Staff" />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        {u.name} {u.department ? `(${u.department})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="log-date" className="text-xs font-semibold">
                  Record Date
                </Label>
                <Input
                  id="log-date"
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="log-time" className="text-xs font-semibold">
                  Record Time
                </Label>
                <Input
                  id="log-time"
                  type="time"
                  value={logTime}
                  onChange={(e) => setLogTime(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Description / Instructions */}
            <div className="space-y-1.5">
              <Label htmlFor="log-desc" className="text-xs font-semibold">
                Description / Instructions / Details
              </Label>
              <Textarea
                id="log-desc"
                placeholder="Enter details, driver name, items delivered, instructions for store keeper, or workshop notes..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="text-xs"
              />
            </div>

            {/* Snap Document & Upload Buttons */}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-primary" />
                  Snap or Attach Document / Waybill
                </Label>
                <span className="text-[11px] text-muted-foreground">Downloadable after saving</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* 1. Camera Document Scanner (True A4 Portrait / Landscape with live preview) */}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCameraOpen(true)}
                  className="h-8 text-xs gap-1.5 bg-blue-50/50 hover:bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-900"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Snap Document / Waybill
                </Button>

                {/* 2. General Local File Upload */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                  multiple
                  className="hidden"
                  onChange={handleFilesSelected}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 text-xs gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Local File
                </Button>

                {/* 3. Link from File Manager */}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTargetLogForLinking(null);
                    setIsFmPickerOpen(true);
                  }}
                  className="h-8 text-xs gap-1.5 bg-amber-50/50 hover:bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900"
                >
                  <Folder className="h-3.5 w-3.5 text-amber-600" />
                  Link from File Manager
                </Button>
              </div>

              {/* Linked from File Manager Preview */}
              {linkedAttachments.length > 0 && (
                <div className="space-y-1 pt-1.5">
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1">
                    <FolderCheck className="h-3 w-3" />
                    Linked from File Manager ({linkedAttachments.length}):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {linkedAttachments.map((att, idx) => (
                      <Badge
                        key={idx}
                        variant="secondary"
                        className="text-xs py-1 px-2 gap-1.5 bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-normal"
                      >
                        <FileText className="h-3 w-3 text-amber-600 shrink-0" />
                        <span className="truncate max-w-[170px]" title={att.path || att.name}>
                          {att.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLinkedAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-destructive ml-0.5"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Attachments preview list with Renaming & Tags */}
              {attachments.length > 0 && (
                <div className="space-y-2 pt-2">
                  <Label className="text-xs font-semibold text-foreground">
                    Attached Files ({attachments.length}): <span className="font-normal text-muted-foreground text-[10.5px]">Preview, rename, or tag files below</span>
                  </Label>
                  <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                    {attachments.map((att, idx) => {
                      const currentTagType = stagedAttachmentTagTypes[idx] || "Document";
                      const currentCustomType = stagedAttachmentCustomTagTypes[idx] || "";
                      const currentInput = stagedAttachmentTagInputs[idx] || "";

                      const handleAddAttTag = () => {
                        const effectiveType = currentTagType === "Custom" ? currentCustomType.trim() : currentTagType;
                        const formatted = formatTag(currentInput, effectiveType);
                        if (formatted && !att.tags.includes(formatted)) {
                          setAttachments(prev => prev.map((a, i) =>
                            i === idx ? { ...a, tags: [...a.tags, formatted] } : a
                          ));
                          setStagedAttachmentTagInputs(prev => ({ ...prev, [idx]: "" }));
                        }
                      };

                      const handlePreviewThis = () => {
                        const url = att.preview || URL.createObjectURL(att.file);
                        setPreviewAttachment({
                          name: att.name,
                          url,
                          type: att.file.type || "application/octet-stream",
                        });
                      };

                      return (
                        <div
                          key={idx}
                          className="border rounded-lg p-2.5 bg-card space-y-2 text-xs shadow-xs"
                        >
                          <div className="flex items-center gap-2">
                            {/* Thumbnail or Icon with Preview click */}
                            <div 
                              className="relative cursor-pointer group shrink-0" 
                              onClick={handlePreviewThis}
                              title="Click to preview attachment"
                            >
                              {att.preview ? (
                                <div className="relative w-8 h-8 rounded border overflow-hidden bg-muted">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={att.preview}
                                    alt={att.name}
                                    className="w-full h-full object-cover group-hover:opacity-80 transition"
                                  />
                                  <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                                    <Eye className="h-3 w-3 text-white" />
                                  </div>
                                </div>
                              ) : (
                                <div className="w-8 h-8 rounded bg-muted/60 border flex items-center justify-center text-primary group-hover:bg-primary/10 transition">
                                  <FileText className="h-4 w-4" />
                                </div>
                              )}
                            </div>

                            {/* Attachment Name */}
                            <Input
                              value={att.name}
                              onChange={(e) => {
                                const newName = e.target.value;
                                setAttachments(prev => prev.map((a, i) => i === idx ? { ...a, name: newName } : a));
                              }}
                              placeholder="File name"
                              className="h-7 text-xs flex-1"
                            />

                            <span className="text-[10px] text-muted-foreground shrink-0 hidden sm:inline">
                              {(att.file.size / 1024).toFixed(0)} KB
                            </span>

                            {/* Preview Button */}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs gap-1 shrink-0"
                              onClick={handlePreviewThis}
                            >
                              <Eye className="h-3 w-3 text-primary" />
                              <span className="hidden sm:inline">Preview</span>
                            </Button>

                            

                            <button
                              type="button"
                              onClick={() => handleRemoveAttachment(idx)}
                              className="text-muted-foreground hover:text-destructive p-1 shrink-0"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          {/* Tag Section */}
                          <div className="space-y-1.5 pl-1 sm:pl-10 pt-1 border-t border-border/50">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[9.5px] text-muted-foreground mr-0.5 flex items-center gap-0.5">
                                <Tag className="h-2 w-2" /> Tags:
                              </span>
                              {att.tags.length === 0 ? (
                                <span className="text-[9.5px] text-muted-foreground italic">None added</span>
                              ) : (
                                att.tags.map((t) => {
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
                                          setAttachments(prev => prev.map((a, i) =>
                                            i === idx ? { ...a, tags: a.tags.filter(tag => tag !== t) } : a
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
                              {["Waybill", "Receipt", "Invoice", "Quote", "Stock Intake"].map((preset) => {
                                const isSelected = att.tags.includes(preset);
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => {
                                      setAttachments(prev => prev.map((a, i) => {
                                        if (i !== idx) return a;
                                        const newTags = isSelected
                                          ? a.tags.filter(tag => tag !== preset)
                                          : [...a.tags, preset];
                                        return { ...a, tags: newTags };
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
                                    onValueChange={(val) => setStagedAttachmentTagTypes(prev => ({ ...prev, [idx]: val }))}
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
                                    onChange={(e) => setStagedAttachmentCustomTagTypes(prev => ({ ...prev, [idx]: e.target.value }))}
                                    placeholder="Custom type..."
                                    className="h-6 text-[11px] w-full sm:w-24 shrink-0"
                                  />
                                )}
                                <div className="flex items-center gap-1 flex-1">
                                  <Input
                                    value={currentInput}
                                    onChange={(e) => setStagedAttachmentTagInputs(prev => ({ ...prev, [idx]: e.target.value }))}
                                    placeholder="Tag name (any name you want)..."
                                    className="h-6 text-[11px] flex-1"
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleAddAttTag();
                                      }
                                    }}
                                  />
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-6 px-2 text-xs"
                                    onClick={handleAddAttTag}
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
            </div>
          </div>

          <DialogFooter className="p-4 border-t flex flex-row justify-between items-center bg-muted/10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveRecord}
              disabled={isSubmitting}
              className="gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving & Uploading...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Save Record
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 2. CONFIRM MARK AS TREATED ALERT DIALOG (Deletes record from Daily Dump)  */}
      {/* ========================================================================= */}
      <AlertDialog open={isTreatConfirmOpen} onOpenChange={setIsTreatConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle className="h-5 w-5" />
              Mark as Treated & Remove?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to mark <strong>&quot;{logToTreat?.title}&quot;</strong> as treated?
              <br />
              <span className="block mt-2 font-medium text-foreground">
                Once treated, this record will be cleared and deleted from the active Daily Logs table as requested.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel disabled={isTreating}>Cancel</AlertDialogCancel>
            {logToTreat && (logToTreat.attachments || []).length > 0 && !logToTreat.isFiled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const log = logToTreat;
                  setIsTreatConfirmOpen(false);
                  if (log) handleOpenFileModal(log);
                }}
                className="text-xs text-primary border-primary/40 hover:bg-primary/10 gap-1.5"
              >
                <FolderUp className="h-3.5 w-3.5" />
                File & Route Attachments First
              </Button>
            )}
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmTreated();
              }}
              disabled={isTreating}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {isTreating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  Treating...
                </>
              ) : (
                "Yes, Mark Treated"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* 3. CONFIRM DELETE ALERT DIALOG                                            */}
      {/* ========================================================================= */}
      <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Delete Daily Log Record?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to permanently delete this log record: <strong>&quot;{logToDelete?.title}&quot;</strong>?
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {isDeleting ? "Deleting..." : "Delete Record"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* 4. VIEW RECORD DETAILS & DOWNLOAD MODAL                                  */}
      {/* ========================================================================= */}
      <Dialog open={isViewDetailsOpen} onOpenChange={setIsViewDetailsOpen}>
        <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="p-6 pb-3 border-b">
            <DialogTitle className="text-lg font-bold break-words">
              {activeLog?.title}
            </DialogTitle>
            <DialogDescription className="text-xs flex items-center gap-3 pt-1 text-muted-foreground">
              <span>Date: {activeLog?.date ? format(new Date(activeLog.date), "dd MMMM yyyy") : "—"}</span>
              {activeLog?.time && <span>Time: {activeLog.time}</span>}
              <span>Logged by: {activeLog?.loggedByName}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* Full Description / Instructions */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Description & Instructions
              </Label>
              <div className="p-3 bg-muted/40 rounded-md text-xs whitespace-pre-wrap leading-relaxed border">
                {activeLog?.description || "No written description provided."}
              </div>
            </div>

            {/* Filing Status Banner */}
            {activeLog && (
              <div className="pt-2 border-t">
                {activeLog.isFiled ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <FolderCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold">Filed to File Manager</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          Folder: <span className="font-mono text-emerald-800 dark:text-emerald-200">{activeLog.filedFolderPath}</span>
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-100 shrink-0"
                      onClick={() => {
                        window.location.href = `/file-manager?path=${encodeURIComponent(activeLog.filedFolderPath || "")}`;
                      }}
                    >
                      <FolderOpen className="h-3 w-3 mr-1" /> Open Folder
                    </Button>
                  </div>
                ) : (activeLog.attachments && activeLog.attachments.length > 0) ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <FolderUp className="h-4 w-4 text-amber-600 shrink-0" />
                      <div>
                        <p className="font-semibold">Unfiled Record</p>
                        <p className="text-[11px] text-muted-foreground">
                          Organize and archive these waybill / delivery files into File Manager.
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="default"
                      className="h-7 text-xs bg-primary hover:bg-primary/90 text-white font-semibold shrink-0 gap-1"
                      onClick={() => {
                        handleOpenFileModal(activeLog);
                      }}
                    >
                      <FolderUp className="h-3.5 w-3.5" /> File Record Now
                    </Button>
                  </div>
                ) : null}
              </div>
            )}

            {/* Attached Documents / Photos */}
            {activeLog && activeLog.attachments && activeLog.attachments.length > 0 && (
              <div className="space-y-2 pt-2 border-t">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-primary" />
                  Attached Documents ({activeLog.attachments.length})
                </Label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeLog.attachments.map((att, idx) => {
                    const isImg = att.type?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif)$/i.test(att.name);

                    return (
                      <div
                        key={idx}
                        className="border rounded-md p-2.5 bg-background flex flex-col justify-between gap-2 shadow-2xs hover:border-primary/50 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          {isImg ? (
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(att)}
                              className="w-12 h-12 rounded border overflow-hidden shrink-0 group relative cursor-pointer"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={att.url} alt={att.name} className="w-full h-full object-cover" />
                            </button>
                          ) : (
                            <div className="w-12 h-12 rounded border bg-muted flex items-center justify-center shrink-0">
                              <FileText className="h-6 w-6 text-muted-foreground" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate" title={att.name}>
                              {att.name}
                            </p>
                            {att.size && (
                              <p className="text-[10px] text-muted-foreground">
                                {(att.size / 1024).toFixed(1)} KB
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1 border-t mt-1">
                          {isImg && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-7 text-xs flex-1 gap-1"
                              onClick={() => setPreviewAttachment(att)}
                            >
                              <Eye className="h-3 w-3" />
                              View
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs flex-1 gap-1"
                            onClick={() => handleDownloadFile(att.url, att.name)}
                          >
                            <Download className="h-3 w-3" />
                            Download
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-4 border-t flex flex-row justify-between items-center bg-muted/10">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsViewDetailsOpen(false)}
            >
              Close
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setTargetLogForLinking(activeLog);
                  setIsViewDetailsOpen(false);
                }}
                className="text-xs gap-1.5"
              >
                <Folder className="h-3.5 w-3.5 text-amber-500" />
                Link File from File Manager
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setLogToTreat(activeLog);
                  setIsTreatConfirmOpen(true);
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 text-xs"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Mark as Treated
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 5. IMAGE FULL-SCREEN PREVIEW DIALOG                                       */}
      {/* ========================================================================= */}
      <Dialog open={!!previewAttachment} onOpenChange={(open) => !open && setPreviewAttachment(null)}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-background">
          <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-semibold truncate flex items-center gap-2">
              <Camera className="h-4 w-4 text-primary" />
              {previewAttachment?.name}
            </DialogTitle>
            <div className="flex items-center gap-2 mr-6">
              {previewAttachment && (() => {
                const stagedIdx = attachments.findIndex(
                  (a) => a.name === previewAttachment.name || a.preview === previewAttachment.url
                );
                if (stagedIdx !== -1 && (attachments[stagedIdx].file.type.startsWith("image/") || /\.(jpe?g|png|webp|bmp|gif)$/i.test(attachments[stagedIdx].name))) {
                  return (
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                      onClick={() => {
                        const target = attachments[stagedIdx];
                        setPreviewAttachment(null);
                        setCropTargetAttachment({
                          index: stagedIdx,
                          file: target.file,
                          name: target.name,
                          preview: target.preview || URL.createObjectURL(target.file),
                        });
                      }}
                      title="Crop & deskew with Adobe Scan studio"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      <span>Crop / Deskew</span>
                    </Button>
                  );
                }
                return null;
              })()}
              {previewAttachment && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => handleDownloadFile(previewAttachment.url, previewAttachment.name)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </Button>
              )}
            </div>
          </DialogHeader>
          <div className="p-4 flex items-center justify-center max-h-[75vh] overflow-auto bg-black/5 dark:bg-black/40">
            {previewAttachment && (
              previewAttachment.type === 'application/pdf' || previewAttachment.name.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={previewAttachment.url}
                  className="w-full h-[70vh] rounded border-0"
                  title={previewAttachment.name}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.name}
                  className="max-h-[70vh] max-w-full rounded object-contain shadow-md"
                />
              )
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 6. FILE & ROUTE RECORD MODAL (Folders, Job Orders, Requests, Inventory)   */}
      {/* ========================================================================= */}
      <Dialog open={isFilingOpen} onOpenChange={setIsFilingOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <FolderUp className="h-5 w-5 text-primary" />
              File & Route Attachments
            </DialogTitle>
            <DialogDescription className="text-xs">
              File into File Manager or route directly to a Job Order, Request, or Inventory item for <strong>&quot;{logToFile?.title}&quot;</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-1">
            {/* 1. Destination Category Tabs */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-muted-foreground uppercase">Routing Destination</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={routingDestination === "folder" ? "default" : "outline"}
                  className="text-xs h-8 gap-1.5"
                  onClick={() => setRoutingDestination("folder")}
                >
                  <Folder className="h-3.5 w-3.5" />
                  <span>Folder</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={routingDestination === "job_order" ? "default" : "outline"}
                  className="text-xs h-8 gap-1.5"
                  onClick={() => setRoutingDestination("job_order")}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Job Order</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={routingDestination === "request" ? "default" : "outline"}
                  className="text-xs h-8 gap-1.5"
                  onClick={() => setRoutingDestination("request")}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Request</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={routingDestination === "inventory" ? "default" : "outline"}
                  className="text-xs h-8 gap-1.5"
                  onClick={() => setRoutingDestination("inventory")}
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>Inventory</span>
                </Button>
              </div>
            </div>

            {/* Destination Detail Picker */}
            {routingDestination === "folder" && (
              <div className="space-y-3 p-3 rounded-lg border bg-muted/20">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={!isCreatingNewFolder ? "default" : "outline"}
                    className="text-xs h-7 flex-1"
                    onClick={() => setIsCreatingNewFolder(false)}
                  >
                    Existing Folder
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={isCreatingNewFolder ? "default" : "outline"}
                    className="text-xs h-7 flex-1"
                    onClick={() => setIsCreatingNewFolder(true)}
                  >
                    New Folder
                  </Button>
                </div>

                {!isCreatingNewFolder ? (
                  <div className="space-y-1">
                    <Label className="text-xs">Select Folder</Label>
                    {loadingFolders ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Loading folders...
                      </div>
                    ) : (
                      <Select value={selectedFolder} onValueChange={setSelectedFolder}>
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue placeholder="Select folder..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-56">
                          {availableFolders.map((folder) => (
                            <SelectItem key={folder} value={folder} className="text-xs">
                              📁 {folder}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs">New Folder Name or Path</Label>
                    <Input
                      value={newFolderInput}
                      onChange={(e) => setNewFolderInput(e.target.value)}
                      placeholder="e.g. Waybills/2026 or Material_Deliveries"
                      className="h-8 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {routingDestination === "job_order" && (
              <div className="space-y-2 p-3 rounded-lg border bg-muted/20">
                <Label className="text-xs font-medium flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5 text-blue-600" />
                  Select Target Job Order
                </Label>
                {loadingEntities ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Loading jobs...
                  </div>
                ) : jobOrdersList.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No job orders found.</p>
                ) : (
                  <Select value={selectedJobOrderId} onValueChange={setSelectedJobOrderId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select job order..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {jobOrdersList.map((job) => (
                        <SelectItem key={job.id} value={job.id} className="text-xs">
                          Job #{job.jobOrderNumber} — {job.customerName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <p className="text-[10.5px] text-muted-foreground">
                  Attachments will be linked into this Job Order&apos;s Documents (All Documents).
                </p>
              </div>
            )}

            {routingDestination === "request" && (
              <div className="space-y-2 p-3 rounded-lg border bg-muted/20">
                <Label className="text-xs font-medium flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-purple-600" />
                  Select Target Requisition (PO Number)
                </Label>
                {loadingEntities ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Loading Requisitions & POs...
                  </div>
                ) : requestsList.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No requisitions found.</p>
                ) : (
                  <Select value={selectedRequestId} onValueChange={setSelectedRequestId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select PO / Requisition..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {requestsList.map((req) => (
                        <SelectItem key={req.id} value={req.id} className="text-xs">
                          <div className="flex flex-col text-left py-0.5">
                            <span className="font-semibold font-mono text-foreground">PO #{req.requestNumber}</span>
                            <span className="text-[11px] text-muted-foreground truncate max-w-[340px]">{req.title}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <p className="text-[10.5px] text-muted-foreground">
                  Attachments will be linked into this Requisition / PO&apos;s Supporting Documents.
                </p>
              </div>
            )}

            {routingDestination === "inventory" && (
              <div className="space-y-2 p-3 rounded-lg border bg-muted/20">
                <Label className="text-xs font-medium flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-amber-600" />
                  Select Target Inventory Item
                </Label>
                {loadingEntities ? (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Loading inventory...
                  </div>
                ) : inventoryList.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No inventory items found.</p>
                ) : (
                  <Select value={selectedInventoryItemId} onValueChange={setSelectedInventoryItemId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Select inventory item..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {inventoryList.map((item) => (
                        <SelectItem key={item.id} value={item.id} className="text-xs">
                          📦 {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <p className="text-[10.5px] text-muted-foreground">
                  Attachments will be linked into this Inventory Item&apos;s Documents (and image preview if image).
                </p>
              </div>
            )}

            {/* Tags for this filing/routing */}
            <div className="space-y-2">
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-primary" />
                Assign Tags
              </Label>
              {filingTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2 rounded border bg-muted/30">
                  {filingTags.map((tag) => {
                    const parsed = parseTag(tag);
                    return (
                      <Badge key={tag} variant="secondary" className="gap-1 text-xs py-0.5 font-normal">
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
                          onClick={() => setFilingTags(prev => prev.filter(t => t !== tag))}
                          className="hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    );
                  })}
                </div>
              )}

              {/* Quick Preset Pills */}
              <div className="flex flex-wrap gap-1">
                {DEFAULT_FILE_TAGS.slice(0, 8).map((preset) => {
                  const isAdded = filingTags.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        if (isAdded) {
                          setFilingTags(prev => prev.filter(t => t !== preset));
                        } else {
                          setFilingTags(prev => [...prev, preset]);
                        }
                      }}
                      className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                        isAdded
                          ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                          : 'bg-muted/50 text-slate-700 dark:text-slate-300 hover:bg-muted border-transparent'
                      }`}
                    >
                      {isAdded ? `✓ #${preset}` : `+ #${preset}`}
                    </button>
                  );
                })}
              </div>

              {/* Add Custom Tag with Type */}
              <div className="space-y-1.5 pt-1">
                <Label className="text-[11px] font-medium text-muted-foreground">Add Tag with Type</Label>
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-1">
                    <Select value={filingTagType} onValueChange={setFilingTagType}>
                      <SelectTrigger className="h-8 text-xs">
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
                  <div className={filingTagType === 'Custom' ? 'col-span-2 space-y-1.5' : 'col-span-2'}>
                    {filingTagType === 'Custom' && (
                      <Input
                        value={filingCustomTagType}
                        onChange={(e) => setFilingCustomTagType(e.target.value)}
                        placeholder="Custom type..."
                        className="h-8 text-xs mb-1"
                      />
                    )}
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={filingTagInput}
                        onChange={(e) => setFilingTagInput(e.target.value)}
                        placeholder="Tag name (any name you want)..."
                        className="h-8 text-xs flex-1"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const effectiveType = filingTagType === 'Custom' ? filingCustomTagType.trim() : filingTagType;
                            const formatted = formatTag(filingTagInput, effectiveType);
                            if (formatted && !filingTags.includes(formatted)) {
                              setFilingTags(prev => [...prev, formatted]);
                              setFilingTagInput('');
                            }
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                        onClick={() => {
                          const effectiveType = filingTagType === 'Custom' ? filingCustomTagType.trim() : filingTagType;
                          const formatted = formatTag(filingTagInput, effectiveType);
                          if (formatted && !filingTags.includes(formatted)) {
                            setFilingTags(prev => [...prev, formatted]);
                            setFilingTagInput('');
                          }
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Summary of documents being routed */}
            <div className="p-2.5 bg-muted/40 rounded border space-y-1 text-xs">
              <p className="font-semibold text-foreground">
                Document(s) to File & Route: {logToFile?.attachments?.length || 0}
              </p>
              <ul className="text-muted-foreground text-[11px] space-y-0.5 list-disc pl-4 max-h-20 overflow-y-auto">
                {logToFile?.attachments?.map((att, i) => (
                  <li key={i} className="truncate">{att.name}</li>
                ))}
              </ul>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 mt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsFilingOpen(false)}
              disabled={isFiling}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmFiling}
              size="sm"
              disabled={
                isFiling ||
                (routingDestination === "folder" && !isCreatingNewFolder && !selectedFolder) ||
                (routingDestination === "folder" && isCreatingNewFolder && !newFolderInput.trim()) ||
                (routingDestination === "job_order" && !selectedJobOrderId) ||
                (routingDestination === "request" && !selectedRequestId) ||
                (routingDestination === "inventory" && !selectedInventoryItemId)
              }
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5"
            >
              {isFiling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Filing & Routing...
                </>
              ) : (
                <>
                  <FolderCheck className="h-3.5 w-3.5" /> Confirm Filing & Routing
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* 7. DOCUMENT CAMERA SCANNER (TRUE A4 PORTRAIT / LANDSCAPE)                 */}
      {/* ========================================================================= */}
      <CameraCaptureDialog
        open={isCameraOpen || Boolean(cropTargetAttachment)}
        onOpenChange={(open) => {
          if (!open) {
            setIsCameraOpen(false);
            setCropTargetAttachment(null);
          }
        }}
        title={cropTargetAttachment ? "Crop & Deskew Document" : "Snap Document / Waybill"}
        description={cropTargetAttachment ? "Drag the 4 corner pins with live zoom loupe to crop & deskew." : "Position your waybill or paper document within the A4 frame to capture."}
        defaultOrientation="portrait"
        initialImage={cropTargetAttachment?.preview || (cropTargetAttachment ? URL.createObjectURL(cropTargetAttachment.file) : null)}
        initialFileName={cropTargetAttachment?.name}
        onCapture={(file) => {
          if (cropTargetAttachment) {
            const targetIdx = cropTargetAttachment.index;
            const newPreview = URL.createObjectURL(file);
            setAttachments((prev) =>
              prev.map((a, i) =>
                i === targetIdx ? { ...a, file, preview: newPreview } : a
              )
            );
            setCropTargetAttachment(null);
          } else {
            const preview = URL.createObjectURL(file);
            setAttachments((prev) => [...prev, { file, preview, name: `snap_${Date.now()}.jpg`, tags: ['Daily Log'] }]);
          }
        }}
      />

      {/* ========================================================================= */}
      {/* 8. FILE MANAGER LINKING MODAL                                             */}
      {/* ========================================================================= */}
      <FileManagerPickerModal
        isOpen={isFmPickerOpen || !!targetLogForLinking}
        onOpenChange={(open) => {
          if (!open) {
            setIsFmPickerOpen(false);
            setTargetLogForLinking(null);
          }
        }}
        title={targetLogForLinking ? `Link Document to "${targetLogForLinking.title}"` : "Link from File Manager"}
        description="Select any document from your business folders to attach."
        onConfirm={handleFmConfirm}
      />
    </div>
  );
}
