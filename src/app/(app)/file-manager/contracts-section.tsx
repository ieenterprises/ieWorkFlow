"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { combineUploadedFiles } from "@/lib/pdf-merge-utils";
import { format, addDays, addMonths, addYears, addWeeks, differenceInDays } from "date-fns";
import {
  FileText,
  PlusCircle,
  Camera,
  Search,
  Filter,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle,
  Download,
  ExternalLink,
  Trash2,
  Edit,
  Eye,
  Paperclip,
  UploadCloud,
  Loader2,
  FolderOpen,
  User,
  Building,
  Check,
  ChevronsUpDown,
  RefreshCw,
  X,
  ShieldCheck,
  Ban,
  DollarSign,
  Layers,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
import { db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from "firebase/firestore";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Contract, ContractStatus, Customer } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { FileManagerPickerModal, SelectedFileReference } from "@/components/file-manager-picker-modal";

interface ContractsSectionProps {
  businessId: string;
}

// Countdown Calculation Helper
export function getContractCountdown(startDateStr?: string, endDateStr?: string) {
  if (!endDateStr) {
    return {
      text: "No Expiry",
      days: null,
      status: "Active" as ContractStatus,
      badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300",
      percentElapsed: 0,
      isExpired: false,
      isExpiringSoon: false,
    };
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const start = startDateStr ? new Date(startDateStr) : new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date(endDateStr);
  end.setHours(23, 59, 59, 999);

  const totalDurationMs = end.getTime() - start.getTime();
  const remainingMs = end.getTime() - now.getTime();
  const elapsedMs = now.getTime() - start.getTime();

  const daysRemaining = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
  const percentElapsed =
    totalDurationMs > 0
      ? Math.min(100, Math.max(0, Math.round((elapsedMs / totalDurationMs) * 100)))
      : 100;

  if (now.getTime() < start.getTime()) {
    const daysUntilStart = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return {
      text: `Starts in ${daysUntilStart}d`,
      days: daysRemaining,
      status: "Pending" as ContractStatus,
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 font-medium",
      percentElapsed: 0,
      isExpired: false,
      isExpiringSoon: false,
    };
  }

  if (daysRemaining < 0) {
    const daysAgo = Math.abs(daysRemaining);
    return {
      text: `Expired (${daysAgo}d ago)`,
      days: daysRemaining,
      status: "Expired" as ContractStatus,
      badgeClass: "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950 dark:text-rose-300 font-bold",
      percentElapsed: 100,
      isExpired: true,
      isExpiringSoon: false,
    };
  }

  if (daysRemaining === 0) {
    return {
      text: "Expires Today",
      days: 0,
      status: "Expiring Soon" as ContractStatus,
      badgeClass: "bg-rose-100 text-rose-800 border-rose-300 animate-pulse font-bold",
      percentElapsed: 99,
      isExpired: false,
      isExpiringSoon: true,
    };
  }

  if (daysRemaining <= 30) {
    return {
      text: `${daysRemaining} day${daysRemaining !== 1 ? "s" : ""} left`,
      days: daysRemaining,
      status: "Expiring Soon" as ContractStatus,
      badgeClass:
        daysRemaining <= 7
          ? "bg-rose-50 text-rose-700 border-rose-300 font-bold animate-pulse"
          : "bg-amber-50 text-amber-800 border-amber-300 font-semibold",
      percentElapsed,
      isExpired: false,
      isExpiringSoon: true,
    };
  }

  let formattedText = `${daysRemaining} days left`;
  if (daysRemaining >= 365) {
    const years = (daysRemaining / 365).toFixed(1).replace(".0", "");
    formattedText = `${years} yr${Number(years) !== 1 ? "s" : ""} left (${daysRemaining}d)`;
  } else if (daysRemaining >= 60) {
    const months = Math.round(daysRemaining / 30.4);
    formattedText = `${months} mos left (${daysRemaining}d)`;
  }

  return {
    text: formattedText,
    days: daysRemaining,
    status: "Active" as ContractStatus,
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-300 font-semibold dark:bg-emerald-950 dark:text-emerald-300",
    percentElapsed,
    isExpired: false,
    isExpiringSoon: false,
  };
}

export function ContractsSection({ businessId }: ContractsSectionProps) {
  const { customers, loggedInUser, currency, addCustomer } = useSettings();
  const { toast } = useToast();

  const [contracts, setContracts] = useState<Contract[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [customerFilter, setCustomerFilter] = useState<string>("ALL");

  // Create / Edit Modal State
  const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Fields
  const [formContractNumber, setFormContractNumber] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formCustomerId, setFormCustomerId] = useState("");
  const [formCustomerName, setFormCustomerName] = useState("");
  const [formCustomerEmail, setFormCustomerEmail] = useState("");
  const [formCustomerPhone, setFormCustomerPhone] = useState("");
  const [formStartDate, setFormStartDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [formDurationValue, setFormDurationValue] = useState<number>(12);
  const [formDurationUnit, setFormDurationUnit] = useState<"Days" | "Weeks" | "Months" | "Years">("Months");
  const [formEndDate, setFormEndDate] = useState(format(addMonths(new Date(), 12), "yyyy-MM-dd"));
  const [formContractValue, setFormContractValue] = useState<string>("");
  const [formStatus, setFormStatus] = useState<ContractStatus>("Active");
  const [formDescription, setFormDescription] = useState("");

  // Document attachment
  const [formDocumentFile, setFormDocumentFile] = useState<File | null>(null);
  const [formDocumentUrl, setFormDocumentUrl] = useState<string>("");
  const [formDocumentName, setFormDocumentName] = useState<string>("");
  const [formDocumentPath, setFormDocumentPath] = useState<string>("");
  const [formDocumentType, setFormDocumentType] = useState<string>("");
  const [formDocumentSize, setFormDocumentSize] = useState<number>(0);

  // Popovers & Dialogs
  const [isCustomerPopoverOpen, setIsCustomerPopoverOpen] = useState(false);
  const [newCustomerNameInput, setNewCustomerNameInput] = useState("");
  const [isCameraScanOpen, setIsCameraScanOpen] = useState(false);
  const [isFmPickerOpen, setIsFmPickerOpen] = useState(false);

  // Preview Dialog
  const [previewDocument, setPreviewDocument] = useState<{
    url: string;
    name: string;
    type?: string;
    contractTitle?: string;
  } | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Delete Dialog
  const [contractToDelete, setContractToDelete] = useState<Contract | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // 1. Subscribe to real-time contracts from Firestore
  useEffect(() => {
    if (!businessId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const q = query(collection(db, "contracts"), where("businessId", "==", businessId));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Contract[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<Contract, "id">),
        }));

        // Sort by created descending
        list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setContracts(list);
        setIsLoading(false);
      },
      (error) => {
        console.error("Error fetching contracts:", error);
        toast({ title: "Error", description: "Could not load contracts.", variant: "destructive" });
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [businessId, toast]);

  // Auto-generate Contract Number
  const generateNewContractNumber = useCallback(() => {
    const year = new Date().getFullYear();
    const count = contracts.length + 1;
    const padded = String(count).padStart(3, "0");
    return `CNT-${year}-${padded}`;
  }, [contracts]);

  // Update End Date when Duration changes
  const handleDurationChange = (val: number, unit: "Days" | "Weeks" | "Months" | "Years", baseStart?: string) => {
    const start = new Date(baseStart || formStartDate || new Date());
    let computedEnd = start;
    if (unit === "Days") computedEnd = addDays(start, val);
    else if (unit === "Weeks") computedEnd = addWeeks(start, val);
    else if (unit === "Months") computedEnd = addMonths(start, val);
    else if (unit === "Years") computedEnd = addYears(start, val);

    setFormDurationValue(val);
    setFormDurationUnit(unit);
    setFormEndDate(format(computedEnd, "yyyy-MM-dd"));
  };

  // Update Duration when End Date is manually selected
  const handleEndDateManualChange = (newEndStr: string) => {
    setFormEndDate(newEndStr);
    const start = new Date(formStartDate);
    const end = new Date(newEndStr);
    const diffDays = differenceInDays(end, start);

    if (diffDays >= 365 && diffDays % 365 === 0) {
      setFormDurationValue(Math.round(diffDays / 365));
      setFormDurationUnit("Years");
    } else if (diffDays >= 30 && diffDays % 30 === 0) {
      setFormDurationValue(Math.round(diffDays / 30));
      setFormDurationUnit("Months");
    } else {
      setFormDurationValue(Math.max(1, diffDays));
      setFormDurationUnit("Days");
    }
  };

  // Open Create Modal
  const handleOpenCreateModal = (fileFromScan?: File) => {
    setEditingContract(null);
    setFormContractNumber(generateNewContractNumber());
    setFormTitle("");
    setFormCustomerId("");
    setFormCustomerName("");
    setFormCustomerEmail("");
    setFormCustomerPhone("");
    const today = format(new Date(), "yyyy-MM-dd");
    setFormStartDate(today);
    setFormDurationValue(12);
    setFormDurationUnit("Months");
    setFormEndDate(format(addMonths(new Date(), 12), "yyyy-MM-dd"));
    setFormContractValue("");
    setFormStatus("Active");
    setFormDescription("");

    if (fileFromScan) {
      setFormDocumentFile(fileFromScan);
      setFormDocumentName(fileFromScan.name);
      setFormDocumentType(fileFromScan.type);
      setFormDocumentSize(fileFromScan.size);
      setFormDocumentUrl(URL.createObjectURL(fileFromScan));
      setFormDocumentPath("");
    } else {
      setFormDocumentFile(null);
      setFormDocumentUrl("");
      setFormDocumentName("");
      setFormDocumentPath("");
      setFormDocumentType("");
      setFormDocumentSize(0);
    }

    setIsFormDialogOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (c: Contract) => {
    setEditingContract(c);
    setFormContractNumber(c.contractNumber || "");
    setFormTitle(c.title || "");
    setFormCustomerId(c.customerId || "");
    setFormCustomerName(c.customerName || "");
    setFormCustomerEmail(c.customerEmail || "");
    setFormCustomerPhone(c.customerPhone || "");
    setFormStartDate(c.startDate || format(new Date(), "yyyy-MM-dd"));
    setFormDurationValue(c.durationValue || 12);
    setFormDurationUnit(c.durationUnit || "Months");
    setFormEndDate(c.endDate || format(addMonths(new Date(), 12), "yyyy-MM-dd"));
    setFormContractValue(c.contractValue !== undefined ? String(c.contractValue) : "");
    setFormStatus(c.status || "Active");
    setFormDescription(c.description || "");

    setFormDocumentFile(null);
    setFormDocumentUrl(c.documentUrl || "");
    setFormDocumentName(c.documentName || "");
    setFormDocumentPath(c.documentPath || "");
    setFormDocumentType(c.documentType || "");
    setFormDocumentSize(c.documentSize || 0);

    setIsFormDialogOpen(true);
  };

  // Select Customer
  const handleSelectCustomer = (cust: Customer) => {
    setFormCustomerId(cust.id);
    setFormCustomerName(cust.name);
    setFormCustomerEmail(cust.email || "");
    setFormCustomerPhone(cust.phone || "");
    setIsCustomerPopoverOpen(false);
  };

  // Quick Create Customer inside modal
  const handleQuickCreateCustomer = async () => {
    if (!newCustomerNameInput.trim() || !businessId) return;
    try {
      const docRef = await addDoc(collection(db, "customers"), {
        name: newCustomerNameInput.trim(),
        email: "",
        phone: "",
        address: "",
        businessId,
        created_at: new Date().toISOString(),
      });
      setFormCustomerId(docRef.id);
      setFormCustomerName(newCustomerNameInput.trim());
      setNewCustomerNameInput("");
      setIsCustomerPopoverOpen(false);
      toast({ title: "Customer Added", description: `"${newCustomerNameInput.trim()}" added to client base.` });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  // Handle local file selection
  const handleLocalFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = await combineUploadedFiles(e.target.files, "contract");
    if (!file) return;
    setFormDocumentFile(file);
    setFormDocumentName(file.name);
    setFormDocumentType(file.type);
    setFormDocumentSize(file.size);
    setFormDocumentUrl(URL.createObjectURL(file));
  };

  // Handle Camera Scanned Document
  const handleCameraCapturedFile = (file: File) => {
    setIsCameraScanOpen(false);
    if (isFormDialogOpen) {
      setFormDocumentFile(file);
      setFormDocumentName(file.name);
      setFormDocumentType(file.type);
      setFormDocumentSize(file.size);
      setFormDocumentUrl(URL.createObjectURL(file));
      toast({ title: "Contract Scanned", description: `"${file.name}" attached.` });
    } else {
      // Direct snapshot -> opens new contract form with scanned doc pre-attached!
      handleOpenCreateModal(file);
    }
  };

  // Handle Link from File Manager
  const handleFilePickedFromManager = (picked: SelectedFileReference) => {
    setFormDocumentFile(null);
    setFormDocumentName(picked.name);
    setFormDocumentUrl(picked.url);
    setFormDocumentPath(picked.path);
    setFormDocumentType(picked.contentType || "");
    setFormDocumentSize(picked.size || 0);
    setIsFmPickerOpen(false);
    toast({ title: "Document Linked", description: `"${picked.name}" selected from File Manager.` });
  };

  // Save Contract Form
  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      toast({ title: "Title Required", description: "Please enter a contract title.", variant: "destructive" });
      return;
    }
    if (!formCustomerName.trim()) {
      toast({ title: "Client Required", description: "Please select or enter a client name.", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      let finalDocUrl = formDocumentUrl;
      let finalDocPath = formDocumentPath;
      let finalDocName = formDocumentName;
      let finalDocType = formDocumentType;
      let finalDocSize = formDocumentSize;

      // If a new physical file was chosen or scanned, upload to Firebase Storage
      if (formDocumentFile) {
        const cleanFileName = `contract_${Date.now()}_${formDocumentFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const targetPath = "contracts";
        await uploadFile(businessId, targetPath, new File([formDocumentFile], cleanFileName, { type: formDocumentFile.type }), () => {});
        finalDocPath = `${targetPath}/${cleanFileName}`;
        finalDocUrl = await getPublicUrl(businessId, finalDocPath);
        finalDocName = formDocumentFile.name;
        finalDocType = formDocumentFile.type;
        finalDocSize = formDocumentFile.size;
      }

      const contractPayload: Omit<Contract, "id"> = {
        businessId,
        contractNumber: formContractNumber.trim() || generateNewContractNumber(),
        title: formTitle.trim(),
        customerId: formCustomerId || "",
        customerName: formCustomerName.trim(),
        customerEmail: formCustomerEmail.trim(),
        customerPhone: formCustomerPhone.trim(),
        startDate: formStartDate,
        endDate: formEndDate,
        durationValue: Number(formDurationValue) || 1,
        durationUnit: formDurationUnit,
        contractValue: formContractValue ? Number(formContractValue) : undefined,
        status: formStatus,
        description: formDescription.trim(),
        documentUrl: finalDocUrl,
        documentPath: finalDocPath,
        documentName: finalDocName,
        documentType: finalDocType,
        documentSize: finalDocSize,
        createdById: loggedInUser?.id || "",
        createdByName: loggedInUser?.name || "Staff",
        createdAt: editingContract?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      if (editingContract) {
        await updateDoc(doc(db, "contracts", editingContract.id), contractPayload as any);
        toast({ title: "Contract Updated", description: `"${contractPayload.title}" saved successfully.` });
      } else {
        await addDoc(collection(db, "contracts"), contractPayload);
        toast({ title: "Contract Created", description: `"${contractPayload.title}" has been registered.` });
      }

      setIsFormDialogOpen(false);
      setEditingContract(null);
    } catch (err: any) {
      console.error("Error saving contract:", err);
      toast({ title: "Save Error", description: err.message || "Failed to save contract.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Contract
  const handleConfirmDelete = async () => {
    if (!contractToDelete) return;
    setIsDeleting(true);
    try {
      await archiveAndSoftDelete({
        collectionName: "contracts",
        id: contractToDelete.id,
        docData: contractToDelete,
        user: loggedInUser,
        businessId: loggedInUser?.businessId,
      });
      toast({ title: "Contract Deleted", description: `"${contractToDelete.title}" removed.` });
      setIsDeleteDialogOpen(false);
      setContractToDelete(null);
    } catch (err: any) {
      toast({ title: "Delete Error", description: err.message, variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  };

  // Open Preview
  const handleOpenPreview = (contract: Contract) => {
    if (!contract.documentUrl) {
      toast({ title: "No Document", description: "This contract record has no attached document.", variant: "destructive" });
      return;
    }
    setPreviewDocument({
      url: contract.documentUrl,
      name: contract.documentName || "Contract Document",
      type: contract.documentType || "application/pdf",
      contractTitle: contract.title,
    });
    setIsPreviewOpen(true);
  };

  // Filtered Contracts
  const filteredContracts = useMemo(() => {
    return contracts.filter((c) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (c.title || "").toLowerCase().includes(q);
        const matchCust = (c.customerName || "").toLowerCase().includes(q);
        const matchNum = (c.contractNumber || "").toLowerCase().includes(q);
        const matchDesc = (c.description || "").toLowerCase().includes(q);
        if (!matchTitle && !matchCust && !matchNum && !matchDesc) return false;
      }

      // Customer Filter
      if (customerFilter !== "ALL" && c.customerName !== customerFilter) {
        return false;
      }

      // Status Filter
      if (statusFilter !== "ALL") {
        const countdown = getContractCountdown(c.startDate, c.endDate);
        if (statusFilter === "ACTIVE" && countdown.status !== "Active") return false;
        if (statusFilter === "EXPIRING_SOON" && !countdown.isExpiringSoon) return false;
        if (statusFilter === "EXPIRED" && !countdown.isExpired) return false;
        if (statusFilter === "TERMINATED" && c.status !== "Terminated") return false;
      }

      return true;
    });
  }, [contracts, searchQuery, customerFilter, statusFilter]);

  // Distinct Customers for Filter
  const distinctCustomers = useMemo(() => {
    const set = new Set<string>();
    contracts.forEach((c) => {
      if (c.customerName) set.add(c.customerName);
    });
    return Array.from(set).sort();
  }, [contracts]);

  // KPI Metrics
  const stats = useMemo(() => {
    let total = contracts.length;
    let active = 0;
    let expiringSoon = 0;
    let expired = 0;

    contracts.forEach((c) => {
      const cd = getContractCountdown(c.startDate, c.endDate);
      if (cd.isExpired) expired++;
      else if (cd.isExpiringSoon) expiringSoon++;
      else if (cd.status === "Active") active++;
    });

    return { total, active, expiringSoon, expired };
  }, [contracts]);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-primary shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Total Contracts</span>
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.total}</p>
          <span className="text-[11px] text-muted-foreground">Registered agreements</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Active Contracts</span>
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.active}</p>
          <span className="text-[11px] text-muted-foreground">Currently valid</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Expiring Soon</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.expiringSoon}</p>
          <span className="text-[11px] text-muted-foreground">&lt; 30 days remaining</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Expired Contracts</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.expired}</p>
          <span className="text-[11px] text-muted-foreground">Past validity period</span>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="border-border shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-lg md:text-xl font-bold flex items-center gap-2">
                  <Layers className="h-5 w-5 text-primary" />
                  Client Contracts & Agreements Register
                </CardTitle>
                <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-xs font-semibold">
                  {filteredContracts.length} Record{filteredContracts.length !== 1 ? "s" : ""}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Upload and scan client contracts, track durations with live countdowns, and preview agreements.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCameraScanOpen(true)}
                className="gap-1.5"
                title="Snap physical paper contract using camera scan"
              >
                <Camera className="h-4 w-4 text-primary" />
                <span>Snap Contract</span>
              </Button>
              <Button
                size="sm"
                onClick={() => handleOpenCreateModal()}
                className="gap-1.5 font-semibold"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Create Contract Record</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-2">
          {/* Toolbar & Filters */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filter by title, client, contract #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Status Filter */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 text-xs w-[140px]">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Status</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="EXPIRING_SOON">Expiring Soon</SelectItem>
                  <SelectItem value="EXPIRED">Expired</SelectItem>
                  <SelectItem value="TERMINATED">Terminated</SelectItem>
                </SelectContent>
              </Select>

              {/* Customer Filter */}
              <Select value={customerFilter} onValueChange={setCustomerFilter}>
                <SelectTrigger className="h-9 text-xs w-[150px]">
                  <SelectValue placeholder="All Clients" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Clients</SelectItem>
                  {distinctCustomers.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(searchQuery || statusFilter !== "ALL" || customerFilter !== "ALL") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("ALL");
                    setCustomerFilter("ALL");
                  }}
                  className="h-9 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Reset
                </Button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead className="w-[200px]">Contract & Reference</TableHead>
                  <TableHead className="w-[180px]">Client / Customer</TableHead>
                  <TableHead className="w-[120px]">Start Date</TableHead>
                  <TableHead className="w-[140px]">End Date / Duration</TableHead>
                  <TableHead className="w-[190px]">Live Countdown</TableHead>
                  <TableHead className="w-[120px] text-right">Value</TableHead>
                  <TableHead className="w-[130px] text-center">Document</TableHead>
                  <TableHead className="w-[100px] text-center">Status</TableHead>
                  <TableHead className="w-[110px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        <span>Loading contracts...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredContracts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-36 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <FileText className="h-8 w-8 text-muted-foreground/60" />
                        <p className="font-semibold text-sm">No contract records found.</p>
                        <p className="text-xs text-muted-foreground">
                          {searchQuery || statusFilter !== "ALL" || customerFilter !== "ALL"
                            ? "Try adjusting your search filters."
                            : "Click 'Create Contract Record' or 'Snap Contract' to add your first agreement."}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredContracts.map((contract) => {
                    const countdown = getContractCountdown(contract.startDate, contract.endDate);
                    const hasDoc = Boolean(contract.documentUrl);

                    return (
                      <TableRow key={contract.id} className="hover:bg-muted/30">
                        {/* Contract Title & Number */}
                        <TableCell>
                          <div className="space-y-0.5">
                            <div className="font-semibold text-xs text-foreground truncate max-w-[200px]" title={contract.title}>
                              {contract.title}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground bg-muted/60 inline-block px-1.5 py-0.2 rounded border">
                              {contract.contractNumber || "—"}
                            </div>
                          </div>
                        </TableCell>

                        {/* Client / Customer */}
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">
                              {(contract.customerName || "C").charAt(0).toUpperCase()}
                            </span>
                            <div className="truncate max-w-[140px]">
                              <p className="font-medium text-xs truncate" title={contract.customerName}>
                                {contract.customerName}
                              </p>
                              {contract.customerPhone && (
                                <p className="text-[10px] text-muted-foreground truncate">{contract.customerPhone}</p>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {/* Start Date */}
                        <TableCell className="text-xs font-mono text-muted-foreground">
                          {contract.startDate ? format(new Date(contract.startDate), "MMM d, yyyy") : "—"}
                        </TableCell>

                        {/* End Date & Total Duration */}
                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <div className="font-mono font-medium text-foreground">
                              {contract.endDate ? format(new Date(contract.endDate), "MMM d, yyyy") : "Open"}
                            </div>
                            {contract.durationValue && (
                              <div className="text-[10px] text-muted-foreground">
                                Duration: {contract.durationValue} {contract.durationUnit || "Months"}
                              </div>
                            )}
                          </div>
                        </TableCell>

                        {/* Live Countdown */}
                        <TableCell>
                          <div className="space-y-1.5">
                            <Badge variant="outline" className={cn("text-[11px] px-2 py-0.5 flex items-center gap-1 w-fit", countdown.badgeClass)}>
                              {countdown.isExpired ? (
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                              ) : countdown.isExpiringSoon ? (
                                <Clock className="h-3 w-3 shrink-0" />
                              ) : (
                                <CheckCircle className="h-3 w-3 shrink-0" />
                              )}
                              <span>{countdown.text}</span>
                            </Badge>

                            {/* Mini Elapsed Bar */}
                            {!countdown.isExpired && countdown.percentElapsed > 0 && (
                              <div className="space-y-0.5">
                                <Progress value={countdown.percentElapsed} className="h-1.5 w-32" />
                                <div className="text-[9px] text-muted-foreground">
                                  {countdown.percentElapsed}% elapsed
                                </div>
                              </div>
                            )}
                          </div>
                        </TableCell>

                        {/* Contract Value */}
                        <TableCell className="text-right font-mono text-xs font-semibold text-foreground">
                          {contract.contractValue
                            ? `${currency || "₦"}${Number(contract.contractValue).toLocaleString()}`
                            : "—"}
                        </TableCell>

                        {/* Document Badge / Preview button */}
                        <TableCell className="text-center">
                          {hasDoc ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPreview(contract)}
                              className="h-7 text-[11px] px-2 gap-1 border-primary/40 text-primary hover:bg-primary/10 shadow-2xs"
                              title="Preview uploaded contract document"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Preview</span>
                            </Button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">No document</span>
                          )}
                        </TableCell>

                        {/* Status */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-semibold",
                              contract.status === "Active" && "bg-emerald-50 text-emerald-800 border-emerald-300",
                              contract.status === "Pending" && "bg-blue-50 text-blue-800 border-blue-200",
                              contract.status === "Terminated" && "bg-rose-50 text-rose-800 border-rose-200",
                              countdown.isExpired && "bg-rose-50 text-rose-800 border-rose-300"
                            )}
                          >
                            {contract.status === "Terminated" ? "Terminated" : countdown.status}
                          </Badge>
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {hasDoc && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-primary"
                                onClick={() => handleOpenPreview(contract)}
                                title="View / Preview Document"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => handleOpenEditModal(contract)}
                              title="Edit Contract Details"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => {
                                setContractToDelete(contract);
                                setIsDeleteDialogOpen(true);
                              }}
                              title="Delete Contract Record"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Contract Modal */}
      <Dialog open={isFormDialogOpen} onOpenChange={setIsFormDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSaveContract}>
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                {editingContract ? "Edit Contract Record" : "Create New Contract Record"}
              </DialogTitle>
              <DialogDescription>
                Register client agreement terms, duration, live countdown tracking, and upload the signed document.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Reference Number & Contract Title */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="contract-no">Contract Ref #</Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="contract-no"
                      value={formContractNumber}
                      onChange={(e) => setFormContractNumber(e.target.value)}
                      placeholder="e.g. CNT-2026-001"
                      className="font-mono text-xs h-9"
                      required
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      onClick={() => setFormContractNumber(generateNewContractNumber())}
                      title="Generate new number"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="contract-title">Contract Title / Subject</Label>
                  <Input
                    id="contract-title"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Annual Equipment Maintenance & Service Agreement"
                    className="text-xs h-9 font-medium"
                    required
                  />
                </div>
              </div>

              {/* Client Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Client / Customer</Label>
                  <Popover open={isCustomerPopoverOpen} onOpenChange={setIsCustomerPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between h-9 text-xs font-normal"
                      >
                        <span className="truncate">
                          {formCustomerName || "Select or search client..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <Command>
                        <CommandInput
                          placeholder="Search or add client..."
                          onValueChange={setNewCustomerNameInput}
                        />
                        <CommandList>
                          <CommandEmpty>
                            <div className="p-2 text-center text-xs">
                              <p className="text-muted-foreground mb-2">Client not found.</p>
                              {newCustomerNameInput.trim() && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  className="w-full text-xs"
                                  onClick={handleQuickCreateCustomer}
                                >
                                  Add "{newCustomerNameInput}" to Clients
                                </Button>
                              )}
                            </div>
                          </CommandEmpty>
                          <CommandGroup heading="Existing Clients">
                            {customers.map((c) => (
                              <CommandItem
                                key={c.id}
                                value={c.name}
                                onSelect={() => handleSelectCustomer(c)}
                                className="text-xs"
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-3.5 w-3.5",
                                    formCustomerId === c.id ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                <div className="truncate">
                                  <p className="font-medium">{c.name}</p>
                                  {c.phone && <p className="text-[10px] text-muted-foreground">{c.phone}</p>}
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contract-value">Contract Value ({currency || "₦"}) - Optional</Label>
                  <Input
                    id="contract-value"
                    type="number"
                    min="0"
                    step="any"
                    value={formContractValue}
                    onChange={(e) => setFormContractValue(e.target.value)}
                    placeholder="e.g. 5000000"
                    className="font-mono text-xs h-9"
                  />
                </div>
              </div>

              {/* Start Date & Duration */}
              <div className="rounded-lg border p-3.5 bg-muted/20 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-primary" />
                    Contract Period & Duration Settings
                  </Label>
                  <span className="text-[11px] text-muted-foreground">How long is the contract to run for?</span>
                </div>

                {/* Quick Preset Buttons */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { label: "1 Month", val: 1, unit: "Months" },
                    { label: "3 Months", val: 3, unit: "Months" },
                    { label: "6 Months", val: 6, unit: "Months" },
                    { label: "1 Year", val: 1, unit: "Years" },
                    { label: "2 Years", val: 2, unit: "Years" },
                    { label: "3 Years", val: 3, unit: "Years" },
                  ].map((preset) => {
                    const isSelected = formDurationValue === preset.val && formDurationUnit === preset.unit;
                    return (
                      <Button
                        key={preset.label}
                        type="button"
                        size="sm"
                        variant={isSelected ? "default" : "outline"}
                        className="h-7 text-xs px-2.5 font-medium"
                        onClick={() => handleDurationChange(preset.val, preset.unit as any)}
                      >
                        {preset.label}
                      </Button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* Start Date */}
                  <div className="space-y-1.5">
                    <Label htmlFor="start-date" className="text-[11px] font-medium text-muted-foreground">
                      Start Date
                    </Label>
                    <Input
                      id="start-date"
                      type="date"
                      value={formStartDate}
                      onChange={(e) => {
                        setFormStartDate(e.target.value);
                        handleDurationChange(formDurationValue, formDurationUnit, e.target.value);
                      }}
                      className="text-xs h-9"
                      required
                    />
                  </div>

                  {/* Duration Value & Unit */}
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-medium text-muted-foreground">Duration</Label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min="1"
                        value={formDurationValue}
                        onChange={(e) =>
                          handleDurationChange(Math.max(1, parseInt(e.target.value, 10) || 1), formDurationUnit)
                        }
                        className="text-xs h-9 w-20 text-center font-bold"
                      />
                      <Select
                        value={formDurationUnit}
                        onValueChange={(val: any) => handleDurationChange(formDurationValue, val)}
                      >
                        <SelectTrigger className="h-9 text-xs flex-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Days">Days</SelectItem>
                          <SelectItem value="Weeks">Weeks</SelectItem>
                          <SelectItem value="Months">Months</SelectItem>
                          <SelectItem value="Years">Years</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* End Date */}
                  <div className="space-y-1.5">
                    <Label htmlFor="end-date" className="text-[11px] font-medium text-muted-foreground">
                      Expiry Date (End Date)
                    </Label>
                    <Input
                      id="end-date"
                      type="date"
                      value={formEndDate}
                      onChange={(e) => handleEndDateManualChange(e.target.value)}
                      className="text-xs h-9 font-semibold text-primary"
                      required
                    />
                  </div>
                </div>

                {/* Live Preview Countdown in Form */}
                <div className="pt-2 border-t flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Calculated Live Countdown:</span>
                  <div>
                    {(() => {
                      const cd = getContractCountdown(formStartDate, formEndDate);
                      return (
                        <Badge variant="outline" className={cn("text-xs font-semibold px-2 py-0.5", cd.badgeClass)}>
                          {cd.text}
                        </Badge>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Status & Key Terms */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor="contract-status">Contract Status</Label>
                  <Select value={formStatus} onValueChange={(v: any) => setFormStatus(v)}>
                    <SelectTrigger id="contract-status" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Pending">Pending Signature</SelectItem>
                      <SelectItem value="Terminated">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="contract-desc">Key Terms / Deliverables / Description</Label>
                  <Textarea
                    id="contract-desc"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Brief description of the scope of contract, renewal terms, SLAs..."
                    rows={2}
                    className="text-xs resize-none"
                  />
                </div>
              </div>

              {/* Document Attachment & Snapshot Section */}
              <div className="rounded-lg border p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Paperclip className="h-4 w-4 text-primary" />
                    Contract Document (Upload or Snapshot)
                  </Label>
                  <span className="text-[11px] text-muted-foreground">PDF, Scanned Document, or Photo</span>
                </div>

                {formDocumentName || formDocumentUrl ? (
                  <div className="flex items-center justify-between p-2.5 rounded-md bg-muted/60 border">
                    <div className="flex items-center gap-2 truncate flex-1">
                      <FileText className="h-5 w-5 text-primary shrink-0" />
                      <div className="truncate">
                        <p className="font-semibold text-xs truncate">{formDocumentName || "Attached Contract Document"}</p>
                        {formDocumentSize > 0 && (
                          <p className="text-[10px] text-muted-foreground">
                            {(formDocumentSize / 1024).toFixed(0)} KB {formDocumentType ? `· ${formDocumentType}` : ""}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {formDocumentUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs px-2 gap-1"
                          onClick={() => {
                            setPreviewDocument({
                              url: formDocumentUrl,
                              name: formDocumentName || "Contract Document",
                              type: formDocumentType || "application/pdf",
                              contractTitle: formTitle,
                            });
                            setIsPreviewOpen(true);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setFormDocumentFile(null);
                          setFormDocumentUrl("");
                          setFormDocumentName("");
                          setFormDocumentPath("");
                          setFormDocumentType("");
                          setFormDocumentSize(0);
                        }}
                        title="Remove Document"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {/* 1. Upload Local File */}
                    <label className="flex flex-col items-center justify-center border border-dashed rounded-lg p-3 hover:bg-muted/50 cursor-pointer transition-colors text-center">
                      <UploadCloud className="h-5 w-5 text-primary mb-1" />
                      <span className="font-semibold text-xs">Upload File</span>
                      <span className="text-[10px] text-muted-foreground">PDF, Word, or Image</span>
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                        onChange={handleLocalFileSelect}
                      />
                    </label>

                    {/* 2. Camera Snapshot / Scan */}
                    <button
                      type="button"
                      onClick={() => setIsCameraScanOpen(true)}
                      className="flex flex-col items-center justify-center border border-dashed rounded-lg p-3 hover:bg-muted/50 transition-colors text-center"
                    >
                      <Camera className="h-5 w-5 text-emerald-600 mb-1" />
                      <span className="font-semibold text-xs">Snap / Scan</span>
                      <span className="text-[10px] text-muted-foreground">A4 Perspective Scanner</span>
                    </button>

                    {/* 3. Link from File Manager */}
                    <button
                      type="button"
                      onClick={() => setIsFmPickerOpen(true)}
                      className="flex flex-col items-center justify-center border border-dashed rounded-lg p-3 hover:bg-muted/50 transition-colors text-center"
                    >
                      <FolderOpen className="h-5 w-5 text-blue-600 mb-1" />
                      <span className="font-semibold text-xs">From File Manager</span>
                      <span className="text-[10px] text-muted-foreground">Pick cloud file</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsFormDialogOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting} className="font-semibold gap-1.5">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                {isSubmitting ? "Saving..." : editingContract ? "Save Changes" : "Create Contract"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Document Preview Dialog */}
      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col p-4 sm:p-6">
          {previewDocument && (
            <>
              <DialogHeader className="pb-2 border-b">
                <div className="flex items-center justify-between">
                  <div>
                    <DialogTitle className="text-base font-bold flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      {previewDocument.name}
                    </DialogTitle>
                    {previewDocument.contractTitle && (
                      <DialogDescription className="text-xs">
                        Contract: {previewDocument.contractTitle}
                      </DialogDescription>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-8 text-xs gap-1.5"
                    >
                      <a href={previewDocument.url} target="_blank" rel="noopener noreferrer" download={previewDocument.name}>
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      className="h-8 text-xs gap-1.5"
                    >
                      <a href={previewDocument.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" /> Open in Tab
                      </a>
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              {/* Document View Canvas */}
              <div className="flex-1 mt-3 overflow-auto bg-muted/20 rounded-md flex items-center justify-center p-2">
                {previewDocument.type?.startsWith("image/") ||
                previewDocument.url.match(/\.(jpeg|jpg|gif|png|webp)($|\?)/i) ? (
                  <img
                    src={previewDocument.url}
                    alt={previewDocument.name}
                    className="max-w-full max-h-[75vh] object-contain rounded shadow-xs"
                  />
                ) : (
                  <iframe
                    src={`https://docs.google.com/gview?url=${encodeURIComponent(previewDocument.url)}&embedded=true`}
                    className="w-full h-full min-h-[500px] border-0 rounded"
                    title={previewDocument.name}
                  />
                )}
              </div>

              <DialogFooter className="mt-3">
                <Button variant="outline" size="sm" onClick={() => setIsPreviewOpen(false)}>
                  Close Preview
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Contract Record?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete the contract record "{contractToDelete?.title}" (
              {contractToDelete?.contractNumber})? This will permanently remove the record from the database.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting..." : "Delete Contract"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Camera Capture Dialog */}
      <CameraCaptureDialog
        open={isCameraScanOpen}
        onOpenChange={setIsCameraScanOpen}
        title="Snap & Scan Contract Document"
        description="Position the physical contract within the A4 guide, snap photo, adjust perspective warp, and enhance text clarity."
        onCapture={handleCameraCapturedFile}
      />

      {/* File Manager Picker Modal */}
      <FileManagerPickerModal
        isOpen={isFmPickerOpen}
        onOpenChange={setIsFmPickerOpen}
        title="Pick Contract Document from File Manager"
        description="Browse your organization's cloud storage and select an existing document to attach to this contract."
        multiSelect={false}
        onConfirm={(files) => {
          if (files.length > 0) handleFilePickedFromManager(files[0]);
        }}
      />
    </div>
  );
}
