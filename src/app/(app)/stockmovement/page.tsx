"use client";

import { useMemo, useState, useRef } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { combineUploadedFiles } from "@/lib/pdf-merge-utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PlusCircle,
  HandHelping,
  Check,
  UserCheck,
  Search,
  Loader2,
  ArrowRight,
  Warehouse,
  ChevronsUpDown,
  Edit,
  Trash2,
  Download,
  Import,
  Eye,
  PackagePlus,
  PackageMinus,
  ShoppingCart,
  Building,
  Briefcase,
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  CheckCircle2,
  FileText,
  FolderOpen,
  RotateCcw,
  Sparkles,
  Layers,
  Paperclip,
  Camera,
  Upload,
} from "lucide-react";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { uploadFile } from "@/lib/firebase-storage";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { doc, collection, runTransaction, updateDoc, setDoc, deleteDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Request, RequestItem, MovingItem } from "@/lib/types";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn, sanitizeFirestoreData } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

import { StockInAndIssueDialog } from "@/components/stock-in-and-issue-dialog";
import { MonthlyStockUsageAuditModal } from "@/components/monthly-stock-usage-audit-modal";
import { hasActionPermission, isPageAllowedForUser } from "@/lib/permissions";
import { useRouter } from "next/navigation";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

export default function StockInAndStockOutPage() {
  const router = useRouter();
  const {
    requests,
    setRequests,
    users,
    jobOrders,
    inventory,
    inventoryCategories,
    loggedInUser,
    currency,
    moveRequisitionToInventory,
    updateRequest,
    deleteRequest,
    departments,
    issuanceNotificationCount,
  } = useSettings();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
  const canProcessStockMovement = useMemo(() => hasActionPermission(loggedInUser, 'PROCESS_STOCK_MOVEMENT', userRole), [loggedInUser, userRole]);
  const isAllowedPage = useMemo(() => isPageAllowedForUser('/stockmovement', loggedInUser, userRole), [loggedInUser, userRole]);

  // Main Tabs State
  const [activeMainTab, setActiveMainTab] = useState<"stock-in" | "stock-out">("stock-in");

  // Tab 1 (Stock In) Filter & Search State
  const [stockInFilter, setStockInFilter] = useState<"pending" | "awaiting" | "history">("pending");
  const [stockInSearch, setStockInSearch] = useState("");

  // Tab 2 (Stock Out) Filter & Search State
  const [stockOutFilter, setStockOutFilter] = useState<"pending" | "awaiting" | "history">("pending");
  const [stockOutSearch, setStockOutSearch] = useState("");

  // Stock In Fulfillment Dialog State
  const [isStockInDialogOpen, setIsStockInDialogOpen] = useState(false);
  const [selectedStockInReq, setSelectedStockInReq] = useState<Request | null>(null);
  const [stockInMovingItems, setStockInMovingItems] = useState<MovingItem[]>([]);
  const [stockInInvoiceFile, setStockInInvoiceFile] = useState<File | null>(null);
  const [isStockInCameraOpen, setIsStockInCameraOpen] = useState(false);
  const stockInFileInputRef = useRef<HTMLInputElement>(null);
  const [stockInRecipientId, setStockInRecipientId] = useState<string>("");
  const [isStockInSaving, setIsStockInSaving] = useState(false);

  // Stock Out Fulfillment Dialog State (Existing Issuance)
  const [isIssuanceDialogOpen, setIsIssuanceDialogOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [authorizerId, setAuthorizerId] = useState<string>("");
  const [issueRecipientId, setIssueRecipientId] = useState<string>("");
  const [issueQuantities, setIssueQuantities] = useState<Record<string, number>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Quick Direct Issuance Dialog State
  const [isNewIssuanceDialogOpen, setIsNewIssuanceDialogOpen] = useState(false);
  const [newIssuanceRecipient, setNewIssuanceRecipient] = useState<string>("");
  const [newIssuanceAuthorizer, setNewIssuanceAuthorizer] = useState<string>("");
  const [newIssuanceJobId, setNewIssuanceJobId] = useState<string>("GENERAL_EXPENSE");
  const [newIssuanceDescription, setNewIssuanceDescription] = useState("");
  const [newIssuanceItems, setNewIssuanceItems] = useState<RequestItem[]>([]);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  const [directAmount, setDirectAmount] = useState(0);

  // Quick Direct Item Dialog State
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const [isManualItem, setIsManualItem] = useState(true);
  const [inventoryPopoverOpen, setInventoryPopoverOpen] = useState(false);
  const [inventorySearch, setInventorySearch] = useState("");

  // Request Preview / View Details Dialog
  const [previewRequest, setPreviewRequest] = useState<Request | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);

  // Global Dialogs
  const [isStockInAndIssueOpen, setIsStockInAndIssueOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);

  // -------------------------------------------------------------
  // DESK REMOVAL & EXISTING RECORDS IMPORT STATE (Like Accountant Desk)
  // -------------------------------------------------------------
  const [requestToRemoveFromDesk, setRequestToRemoveFromDesk] = useState<Request | null>(null);
  const [isRemovingFromDesk, setIsRemovingFromDesk] = useState(false);
  const [localRemovedIds, setLocalRemovedIds] = useState<Set<string>>(new Set());

  const [isSelectExistingModalOpen, setIsSelectExistingModalOpen] = useState(false);
  const [existingModalType, setExistingModalType] = useState<"ALL" | "FOR_STOCK" | "FROM_STOCK">("ALL");
  const [existingSearch, setExistingSearch] = useState("");
  const [existingStatusFilter, setExistingStatusFilter] = useState<"ALL" | "APPROVED" | "PENDING" | "COMPLETED">("ALL");
  const [isFacilitatingRequest, setIsFacilitatingRequest] = useState(false);

  // -------------------------------------------------------------
  // Helpers to Identify "For Stock" vs "From Stock"
  // -------------------------------------------------------------
  const isForStock = (req: Request) =>
    req.requestAssociation === "FOR_STOCK" ||
    (!req.requestAssociation && (req.jobOrderId === "FOR_STOCK" || Boolean(req.isPurchaseForStock)));

  const isFromStock = (req: Request) => {
    // A request cannot be both: if it is FOR_STOCK (restocking), it is not a FROM_STOCK issuance
    if (isForStock(req)) return false;

    return (
      req.requestAssociation === "FROM_STOCK" ||
      req.jobOrderId === "FROM_STOCK" ||
      Boolean(req.isStockRequisition) ||
      Boolean(req.isMovedFromStock) ||
      (!req.requestAssociation && Boolean(req.items && req.items.some((i) => Boolean(i.inventoryItemId))))
    );
  };

  // -------------------------------------------------------------
  // Tab 1: Stock In (For Stock) Data (Excludes items soft-removed from desk)
  // -------------------------------------------------------------
  const allForStockRequests = useMemo(() => {
    return requests
      .filter(
        (r) =>
          isForStock(r) &&
          !r.isRemovedFromStockDesk &&
          !localRemovedIds.has(r.id) &&
          (!r.purchaseOrderNumber || !localRemovedIds.has(r.purchaseOrderNumber))
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, localRemovedIds]);

  // Only requests that have completed Phase 3 (confirmed funds received & restocking goods purchased) can be stocked in
  const isPurchasedForStock = (r: Request) =>
    Boolean(r.isPurchased || r.isReceived || r.receivedByName);

  const pendingForStockRequests = useMemo(() => {
    return allForStockRequests.filter(
      (r) =>
        !r.isMovedToInventory &&
        (r.status === "Pending" ||
          r.status === "For Review" ||
          (r.status === "Approved" && !isPurchasedForStock(r)))
    );
  }, [allForStockRequests]);

  const allApprovedForStockRequests = useMemo(() => {
    return allForStockRequests.filter(
      (r) => r.status === "Approved" || r.status === "Completed" || Boolean(r.isMovedToInventory)
    );
  }, [allForStockRequests]);

  const approvedForStockAwaiting = useMemo(() => {
    return allForStockRequests.filter(
      (r) => r.status === "Approved" && !r.isMovedToInventory && isPurchasedForStock(r)
    );
  }, [allForStockRequests]);

  const stockedInHistory = useMemo(() => {
    return allForStockRequests.filter(
      (r) => r.isMovedToInventory || r.status === "Completed"
    );
  }, [allForStockRequests]);

  const filteredStockInRequests = useMemo(() => {
    let list: Request[] = [];
    if (stockInFilter === "pending") {
      list = pendingForStockRequests;
    } else if (stockInFilter === "awaiting") {
      list = approvedForStockAwaiting;
    } else {
      list = stockedInHistory;
    }

    if (!stockInSearch.trim()) return list;
    const term = stockInSearch.toLowerCase();
    return list.filter((r) =>
      r.purchaseOrderNumber?.toLowerCase().includes(term) ||
      r.description?.toLowerCase().includes(term) ||
      r.vendorName?.toLowerCase().includes(term) ||
      (r.items || []).some((i) => i.name.toLowerCase().includes(term))
    );
  }, [
    allForStockRequests,
    pendingForStockRequests,
    approvedForStockAwaiting,
    stockedInHistory,
    stockInFilter,
    stockInSearch,
  ]);

  // -------------------------------------------------------------
  // Tab 2: Stock Out (From Stock) Data (Excludes items soft-removed from desk)
  // -------------------------------------------------------------
  const allFromStockRequests = useMemo(() => {
    return requests
      .filter(
        (r) =>
          isFromStock(r) &&
          !r.isRemovedFromStockDesk &&
          !localRemovedIds.has(r.id) &&
          (!r.purchaseOrderNumber || !localRemovedIds.has(r.purchaseOrderNumber))
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, localRemovedIds]);

  const pendingFromStockRequests = useMemo(() => {
    return allFromStockRequests.filter(
      (r) => r.status === "Pending" || r.status === "For Review"
    );
  }, [allFromStockRequests]);

  const approvedFromStockAwaiting = useMemo(() => {
    return allFromStockRequests.filter(
      (r) => r.status === "Approved"
    );
  }, [allFromStockRequests]);

  const completedIssuanceHistory = useMemo(() => {
    return allFromStockRequests.filter(
      (r) => r.status === "Completed"
    );
  }, [allFromStockRequests]);

  const filteredStockOutRequests = useMemo(() => {
    let list: Request[] = [];
    if (stockOutFilter === "pending") {
      list = pendingFromStockRequests;
    } else if (stockOutFilter === "awaiting") {
      list = approvedFromStockAwaiting;
    } else {
      list = completedIssuanceHistory;
    }

    if (!stockOutSearch.trim()) return list;
    const term = stockOutSearch.toLowerCase();
    return list.filter((r) => {
      const recipientName = users.find((u) => u.id === r.requestedById)?.name?.toLowerCase() || "";
      const jobDesc = jobOrders.find((j) => j.id === r.jobOrderId)?.jobOrderNumber?.toLowerCase() || "";
      return (
        r.purchaseOrderNumber?.toLowerCase().includes(term) ||
        r.description?.toLowerCase().includes(term) ||
        recipientName.includes(term) ||
        jobDesc.includes(term) ||
        (r.items || []).some((i) => i.name.toLowerCase().includes(term))
      );
    });
  }, [
    allFromStockRequests,
    pendingFromStockRequests,
    approvedFromStockAwaiting,
    completedIssuanceHistory,
    stockOutFilter,
    stockOutSearch,
    users,
    jobOrders,
  ]);

  // -------------------------------------------------------------
  // SELECTABLE EXISTING REQUESTS FOR IMPORT MODAL (Like Accountant Desk)
  // -------------------------------------------------------------
  const selectableExistingRequests = useMemo(() => {
    let list = requests;

    // Filter by category/type tab
    if (existingModalType === "FOR_STOCK") {
      list = list.filter((r) => isForStock(r));
    } else if (existingModalType === "FROM_STOCK") {
      list = list.filter((r) => isFromStock(r));
    }

    // Filter by status
    if (existingStatusFilter === "APPROVED") {
      list = list.filter((r) => r.status === "Approved");
    } else if (existingStatusFilter === "PENDING") {
      list = list.filter((r) => r.status === "Pending" || r.status === "For Review");
    } else if (existingStatusFilter === "COMPLETED") {
      list = list.filter((r) => r.status === "Completed");
    }

    // Filter by search query
    if (existingSearch.trim()) {
      const term = existingSearch.toLowerCase();
      list = list.filter((r) => {
        const reqName = users.find((u) => u.id === r.requestedById)?.name?.toLowerCase() || "";
        return (
          r.purchaseOrderNumber?.toLowerCase().includes(term) ||
          r.vendorName?.toLowerCase().includes(term) ||
          r.description?.toLowerCase().includes(term) ||
          reqName.includes(term) ||
          (r.items || []).some((it) => it.name.toLowerCase().includes(term))
        );
      });
    }

    return [...list].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, existingModalType, existingStatusFilter, existingSearch, users]);

  // -------------------------------------------------------------
  // HANDLERS FOR REMOVING FROM DESK & BRINGING BACK EXISTING RECORDS
  // -------------------------------------------------------------
  const handleOpenAddExistingModal = (type: "ALL" | "FOR_STOCK" | "FROM_STOCK" = "ALL") => {
    setExistingModalType(type);
    setExistingSearch("");
    setExistingStatusFilter("ALL");
    setIsSelectExistingModalOpen(true);
  };

  const handleConfirmRemoveFromDesk = async () => {
    if (!requestToRemoveFromDesk) return;
    const reqToRemove = requestToRemoveFromDesk;
    const targetId = reqToRemove.id;
    const targetPo = reqToRemove.purchaseOrderNumber;

    // Immediately close dialog
    setRequestToRemoveFromDesk(null);
    setIsRemovingFromDesk(true);

    // 1. Instant optimistic local update (0ms latency)
    setLocalRemovedIds((prev) => {
      const next = new Set(prev);
      next.add(targetId);
      if (targetPo) next.add(targetPo);
      return next;
    });

    if (setRequests) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === targetId || (targetPo && r.purchaseOrderNumber === targetPo)
            ? { ...r, isRemovedFromStockDesk: true }
            : r
        )
      );
    }

    // 2. Persist to Firestore
    try {
      await setDoc(
        doc(db, "requests", targetId),
        { isRemovedFromStockDesk: true },
        { merge: true }
      );
      if (targetPo && targetPo !== targetId) {
        try {
          await setDoc(
            doc(db, "requests", targetPo),
            { isRemovedFromStockDesk: true },
            { merge: true }
          );
        } catch (_) {}
      }

      toast({
        title: "Record Removed from Stock Desk",
        description: `PO #${targetPo || targetId.substring(0, 7)} removed from this page. It remains safely preserved in your Requests and Requisitions registries and can be re-added anytime.`,
      });
    } catch (error: any) {
      console.error("Error removing from stock desk:", error);
      toast({
        title: "Removed from View",
        description: `PO #${targetPo || targetId.substring(0, 7)} removed from your desk view.`,
      });
    } finally {
      setIsRemovingFromDesk(false);
    }
  };

  const handleBringExistingRecordToDesk = async (req: Request, forceType?: "FOR_STOCK" | "FROM_STOCK") => {
    setIsFacilitatingRequest(true);
    const targetId = req.id;
    const targetPo = req.purchaseOrderNumber;

    // Instant optimistic update
    setLocalRemovedIds((prev) => {
      const next = new Set(prev);
      next.delete(targetId);
      if (targetPo) next.delete(targetPo);
      return next;
    });

    try {
      const targetType = forceType || (existingModalType !== "ALL" ? existingModalType : null);
      const updateData: Partial<Request> = {
        isRemovedFromStockDesk: false,
        stockDeskOrigin: "REGISTRY_IMPORT",
      };

      if (targetType === "FOR_STOCK" && !isForStock(req)) {
        updateData.requestAssociation = "FOR_STOCK";
        updateData.isPurchaseForStock = true;
        updateData.isStockRequisition = false;
        updateData.isMovedFromStock = false;
      } else if (targetType === "FROM_STOCK" && !isFromStock(req)) {
        updateData.requestAssociation = "FROM_STOCK";
        updateData.isStockRequisition = true;
        updateData.isPurchaseForStock = false;
      }

      if (setRequests) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === targetId || (targetPo && r.purchaseOrderNumber === targetPo)
              ? { ...r, ...updateData, isRemovedFromStockDesk: false }
              : r
          )
        );
      }

      await setDoc(doc(db, "requests", targetId), updateData, { merge: true });
      if (targetPo && targetPo !== targetId) {
        try {
          await setDoc(doc(db, "requests", targetPo), updateData, { merge: true });
        } catch (_) {}
      }

      toast({
        title: "Record Added to Stock Desk!",
        description: `PO #${targetPo || targetId.substring(0, 7)} is now active on the Stock In & Stock Out page.`,
      });

      // Switch to the relevant tab if appropriate
      if (targetType === "FOR_STOCK" || isForStock(req)) {
        setActiveMainTab("stock-in");
      } else if (targetType === "FROM_STOCK" || isFromStock(req)) {
        setActiveMainTab("stock-out");
      }
    } catch (error: any) {
      console.error("Error bringing record to stock desk:", error);
      toast({
        title: "Added to Desk",
        description: `PO #${targetPo || targetId.substring(0, 7)} is now active on your desk view.`,
      });
    } finally {
      setIsFacilitatingRequest(false);
    }
  };

  // -------------------------------------------------------------
  // Stock In Actions (Fulfillment)
  // -------------------------------------------------------------
  const handleOpenStockInDialog = (req: Request) => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to process Stock In intake.",
        variant: "destructive",
      });
      return;
    }
    if (req.status !== "Approved") {
      toast({
        title: "Approval Required",
        description: "This restock requisition is pending approval. It must be approved before warehouse intake can be completed.",
        variant: "destructive",
      });
      return;
    }
    if (!isPurchasedForStock(req)) {
      toast({
        title: "Goods Purchase Not Confirmed (Phase 3 Required)",
        description: "The buyer must confirm receipt of funds and goods purchase (Phase 3) on the Accountant Workflow Desk before physical intake into warehouse store.",
        variant: "destructive",
      });
      return;
    }
    setSelectedStockInReq(req);
    setStockInInvoiceFile(null);
    // Recipient defaults to the requester or loggedInUser, but is selectable from all users
    setStockInRecipientId(req.receivedById || req.requestedById || loggedInUser?.id || "");
    const defaultCatId = inventoryCategories[0]?.id || "";
    const items: MovingItem[] = (req.items || []).map((item) => {
      const match = inventory.find(
        (inv) =>
          (item.inventoryItemId && inv.id === item.inventoryItemId) ||
          inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      return {
        ...item,
        inventoryItemId: item.inventoryItemId || match?.id || null,
        inventoryCategoryId: match?.inventoryCategoryId || defaultCatId,
        imageFile: null,
        waybillPath: null,
      };
    });
    setStockInMovingItems(items);
    setIsStockInDialogOpen(true);
  };

  const handleStockInItemChange = (
    itemId: string,
    field: "price" | "quantity" | "inventoryCategoryId",
    value: number | string
  ) => {
    setStockInMovingItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, [field]: value } : item))
    );
  };

  const handleConfirmStockIn = async () => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to process Stock In intake.",
        variant: "destructive",
      });
      return;
    }
    if (!selectedStockInReq || stockInMovingItems.length === 0) return;
    if (!stockInRecipientId) {
      toast({
        title: "Recipient Required",
        description: "Please select who is receiving the stock from you into the store.",
        variant: "destructive",
      });
      return;
    }
    setIsStockInSaving(true);
    try {
      let finalUploadedInvoicePath: string | null = null;
      if (stockInInvoiceFile && loggedInUser?.businessId) {
        try {
          const filePath = `inventory_invoices/${selectedStockInReq.id}/${stockInInvoiceFile.name}`;
          await uploadFile(loggedInUser.businessId, `inventory_invoices/${selectedStockInReq.id}`, stockInInvoiceFile, () => {});
          finalUploadedInvoicePath = filePath;
        } catch (uploadErr) {
          console.error("Failed to upload stock in invoice:", uploadErr);
        }
      }

      // If an invoice was uploaded, pass invoicePath to moving items
      const itemsToMove: MovingItem[] = stockInMovingItems.map((item) => ({
        ...item,
        ...(finalUploadedInvoicePath ? { invoicePath: finalUploadedInvoicePath } : {}),
      }));

      await moveRequisitionToInventory(selectedStockInReq, itemsToMove);

      // If an invoice was uploaded, ensure all items in inventory match this invoicePath
      if (finalUploadedInvoicePath) {
        for (const item of itemsToMove) {
          const match = inventory.find(
            (inv) => inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
          );
          if (match) {
            try {
              await updateDoc(doc(db, "inventory", match.id), {
                invoicePath: finalUploadedInvoicePath,
              });
            } catch (_) {}
          }
        }
      }

      const recipientUser = users.find((u) => u.id === stockInRecipientId);
      const recipientName = recipientUser?.name || loggedInUser?.name || "Storekeeper";
      const recipientId = stockInRecipientId || loggedInUser?.id || "";

      // Mark as completed in requests collection & link document
      const reqUpdate: Record<string, any> = {
        status: "Completed",
        isMovedToInventory: true,
        receivedById: recipientId,
        receivedByName: recipientName,
        receivedDate: new Date().toISOString(),
        isReceived: true,
        stockedInById: loggedInUser?.id || "",
        stockedInByName: loggedInUser?.name || "Storekeeper",
      };

      // Detect any items that were on the original request but excluded during intake (discrepancy)
      const originalItems = selectedStockInReq.items || [];
      const movingItemIds = new Set(stockInMovingItems.map((m) => m.id));
      const excludedItems = originalItems.filter((it) => !movingItemIds.has(it.id));
      if (excludedItems.length > 0) {
        // Clean up unstocked placeholders from inventory
        for (const exc of excludedItems) {
          let targetInvId = exc.inventoryItemId;
          if (!targetInvId && exc.name) {
            const match = inventory.find((i) => (i.name || "").trim().toLowerCase() === (exc.name || "").trim().toLowerCase());
            if (match) targetInvId = match.id;
          }
          if (targetInvId) {
            try {
              const snap = await getDoc(doc(db, "inventory", targetInvId));
              if (snap.exists() && Number(snap.data().quantity) <= 0) {
                await deleteDoc(doc(db, "inventory", targetInvId));
              }
            } catch (_) {}
          }
        }

        const discrepancyNote = `\n[Stock In Discrepancy ${new Date().toLocaleDateString()}]: Excluded from inventory intake (not received on ground): ${excludedItems.map((e) => `${e.name} (Qty: ${e.quantity})`).join(", ")}.`;
        reqUpdate.description = ((selectedStockInReq.description || "") + discrepancyNote).trim();
        reqUpdate.items = stockInMovingItems.map((m) => ({
          id: m.id,
          name: m.name,
          quantity: m.quantity,
          price: m.price,
          inventoryItemId: m.inventoryItemId,
        }));
        reqUpdate.totalCost = stockInMovingItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
      }

      if (finalUploadedInvoicePath) {
        reqUpdate.invoicePath = finalUploadedInvoicePath;
        const currentDocs = selectedStockInReq.requestDocuments || [];
        const exists = currentDocs.some((d: any) => (typeof d === "string" ? d : d.path) === finalUploadedInvoicePath);
        if (!exists) {
          reqUpdate.requestDocuments = [...currentDocs, { path: finalUploadedInvoicePath }];
        }
      }

      await setDoc(doc(db, "requests", selectedStockInReq.id), reqUpdate, { merge: true });

      toast({
        title: "Stock In Complete!",
        description: `Successfully added ${stockInMovingItems.length} item(s) to warehouse inventory received by ${recipientName}${finalUploadedInvoicePath ? " with invoice attached" : ""}.`,
      });
      setIsStockInDialogOpen(false);
      setSelectedStockInReq(null);
      setStockInMovingItems([]);
      setStockInInvoiceFile(null);
      setStockInRecipientId("");
    } catch (error: any) {
      console.error("Stock In error:", error);
      toast({
        title: "Stock In Failed",
        description: error.message || "Failed to update inventory.",
        variant: "destructive",
      });
    } finally {
      setIsStockInSaving(false);
    }
  };

  // -------------------------------------------------------------
  // Stock Out Actions (Issuance Fulfillment)
  // -------------------------------------------------------------
  const handleOpenIssuance = (req: Request) => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to process Stock Out store issuances.",
        variant: "destructive",
      });
      return;
    }
    if (req.status !== "Approved") {
      toast({
        title: "Approval Required",
        description: "This requisition is pending approval. Store materials cannot be released until approved by management.",
        variant: "destructive",
      });
      return;
    }
    const cleanDesc = (req.description || "")
      .replace(/\[.*?\]/g, "")
      .replace(/\(.*?\)/g, "")
      .trim() || req.description || "Requisition Item";

    const effectiveItems: RequestItem[] = (req.items && req.items.length > 0)
      ? req.items
      : [{
          id: `direct-${req.id}`,
          name: cleanDesc,
          quantity: 1,
          price: 0,
          inventoryItemId: null,
        }];

    setSelectedRequest({
      ...req,
      items: effectiveItems,
    });
    // Locked authorizer: req.approvedById or loggedInUser
    setAuthorizerId(req.approvedById || loggedInUser?.id || "");
    // Recipient defaults to the requester, but is selectable from users
    setIssueRecipientId(req.requestedById || "");
    const initialQtys: Record<string, number> = {};
    effectiveItems.forEach((item) => {
      initialQtys[item.id] = item.quantity;
    });
    setIssueQuantities(initialQtys);
    setIsIssuanceDialogOpen(true);
  };

  const handleConfirmIssuance = async () => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to process Stock Out store issuances.",
        variant: "destructive",
      });
      return;
    }
    if (!selectedRequest || !authorizerId || !loggedInUser?.businessId) {
      toast({
        title: "Authorizer Required",
        description: "Authorizer could not be verified.",
        variant: "destructive",
      });
      return;
    }

    if (!issueRecipientId) {
      toast({
        title: "Recipient Required",
        description: "Please select which staff member received the item(s).",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const requestRef = doc(db, "requests", selectedRequest.id);
        const reqDoc = await transaction.get(requestRef);
        if (!reqDoc.exists()) throw new Error("Request no longer exists.");

        const currentRequest = reqDoc.data() as Request;
        const cleanDesc = (currentRequest.description || selectedRequest.description || "")
          .replace(/\[.*?\]/g, "")
          .replace(/\(.*?\)/g, "")
          .trim() || "Item";

        const effectiveItems: RequestItem[] =
          (selectedRequest.items && selectedRequest.items.length > 0)
            ? selectedRequest.items
            : (currentRequest.items && currentRequest.items.length > 0)
            ? currentRequest.items
            : [{
                id: `direct-${selectedRequest.id}`,
                name: cleanDesc,
                quantity: 1,
                price: currentRequest.totalCost || 0,
                inventoryItemId: null,
              }];

        const inventoryRefs: Record<string, any> = {};
        for (const item of effectiveItems) {
          const issueQty = issueQuantities[item.id] !== undefined ? issueQuantities[item.id] : (item.quantity || 1);
          if (issueQty > 0) {
            let invRef = null;
            let invDoc = null;
            let resolvedInvId = item.inventoryItemId;

            if (resolvedInvId) {
              const testRef = doc(db, "inventory", resolvedInvId);
              const testDoc = await transaction.get(testRef);
              if (testDoc.exists()) {
                invRef = testRef;
                invDoc = testDoc;
              }
            }

            if (!invDoc) {
              const normName = item.name?.trim().toLowerCase();
              const matchedFromCatalog = inventory.find(i => i.name?.trim().toLowerCase() === normName);
              if (matchedFromCatalog?.id) {
                resolvedInvId = matchedFromCatalog.id;
                const testRef = doc(db, "inventory", resolvedInvId);
                const testDoc = await transaction.get(testRef);
                if (testDoc.exists()) {
                  invRef = testRef;
                  invDoc = testDoc;
                }
              }
            }

            if (invRef && invDoc && invDoc.exists()) {
              inventoryRefs[item.id] = { ref: invRef, doc: invDoc, invId: resolvedInvId };
            } else {
              const newRef = doc(collection(db, "inventory"));
              inventoryRefs[item.id] = { isNew: true, newRef, invId: newRef.id, name: item.name, price: item.price };
            }
          }
        }

        // 2. ALL WRITES AFTER READS
        const authorizer = users.find((u) => u.id === (currentRequest.approvedById || authorizerId));
        const requester = users.find((u) => u.id === currentRequest.requestedById);
        const recipient = users.find((u) => u.id === issueRecipientId);

        const updatedItems = effectiveItems.map((item) => ({
          ...item,
          utilizedQuantity: issueQuantities[item.id] !== undefined ? issueQuantities[item.id] : (item.quantity || 1),
          inventoryItemId: inventoryRefs[item.id]?.invId || item.inventoryItemId || null,
        }));

        const newApproval = {
          userId: authorizer?.id || authorizerId,
          userName: authorizer?.name || "N/A",
          date: new Date().toISOString(),
          note: `Physical Store Release: Requested by ${requester?.name || "Staff"}, Authorized by ${authorizer?.name || "Manager"}, Received by ${recipient?.name || "Staff"}. Released from store by ${loggedInUser.name}.`,
        };

        const unissuedItems = updatedItems.filter((it) => (it.utilizedQuantity || 0) <= 0);
        let finalDescription = currentRequest.description || selectedRequest.description || "";
        if (unissuedItems.length > 0) {
          const discrepancyNote = `\n[Store Issuance Discrepancy ${new Date().toLocaleDateString()}]: Item(s) unavailable in store and not issued: ${unissuedItems.map((u) => `${u.name} (Qty: ${u.quantity})`).join(", ")}.`;
          finalDescription = (finalDescription + discrepancyNote).trim();
        }

        // Clean up unissued items from inventory if they have 0 or negative stock
        for (const unissued of unissuedItems) {
          const invInfo = inventoryRefs[unissued.id];
          if (invInfo && invInfo.ref && invInfo.doc) {
            const currentQty = invInfo.doc.data()?.quantity || 0;
            if (currentQty <= 0) {
              transaction.delete(invInfo.ref);
            }
          }
        }

        // Update Request (Sanitize payload to strip any undefined values that Firestore rejects)
        const updatePayload = sanitizeFirestoreData({
          items: updatedItems,
          description: finalDescription,
          status: "Completed",
          approvedById: authorizer?.id || authorizerId || null,
          receivedById: issueRecipientId || null,
          receivedByName: recipient?.name || "Staff Member",
          receivedDate: new Date().toISOString(),
          issuedById: loggedInUser?.id || null,
          issuedByName: loggedInUser?.name || "Storekeeper",
          isMovedFromStock: true,
          approvals: [...(currentRequest.approvals || []), newApproval],
        });
        transaction.update(requestRef, updatePayload);

        // Update Inventory (Allow negative deficit stock if physical store had stock that was unrecorded)
        const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
        const defaultInvCatId = uncategorizedCat?.id || "uncategorized";
        for (const item of updatedItems) {
          const invInfo = inventoryRefs[item.id];
          if (invInfo && item.utilizedQuantity! > 0) {
            if (invInfo.isNew && invInfo.newRef) {
              const newInvPayload = sanitizeFirestoreData({
                name: (item.name || "").trim() || "Item",
                quantity: -item.utilizedQuantity!,
                price: item.price || 0,
                inventoryCategoryId: defaultInvCatId,
                businessId: loggedInUser?.businessId || "",
                createdAt: new Date().toISOString(),
                isNonCurrentAsset: false,
                imageUrl: null,
                invoicePath: null,
              });
              transaction.set(invInfo.newRef, newInvPayload);
            } else if (invInfo.ref && invInfo.doc) {
              const invRef = invInfo.ref;
              const invData = invInfo.doc.data();
              const newQty = (invData.quantity || 0) - item.utilizedQuantity!;
              transaction.update(invRef, { quantity: newQty });
            }
          }
        }
      });

      toast({
        title: "Stock Out Recorded!",
        description: `Materials released to ${users.find((u) => u.id === issueRecipientId)?.name || "staff"} and store inventory updated successfully.`,
      });
      setIsIssuanceDialogOpen(false);
      setSelectedRequest(null);
    } catch (error: any) {
      console.error("Issuance error:", error);
      toast({
        title: "Release Failed",
        description: error.message || "Could not complete release.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetIssuanceToAwaiting = async (req: Request) => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to modify stock movements.",
        variant: "destructive",
      });
      return;
    }

    try {
      await runTransaction(db, async (transaction) => {
        const reqRef = doc(db, "requests", req.id);
        const reqSnap = await transaction.get(reqRef);
        if (!reqSnap.exists()) throw new Error("Request no longer exists.");

        const currentData = reqSnap.data() as Request;

        // 1. Restore inventory quantities if they were deducted
        for (const item of (currentData.items || [])) {
          const qtyToRestore = Number(item.utilizedQuantity ?? item.quantity) || 0;
          if (qtyToRestore > 0) {
            let invId = item.inventoryItemId;
            if (!invId) {
              const matched = inventory.find(i => i.name?.trim().toLowerCase() === item.name?.trim().toLowerCase());
              if (matched?.id) invId = matched.id;
            }
            if (invId) {
              const invRef = doc(db, "inventory", invId);
              const invSnap = await transaction.get(invRef);
              if (invSnap.exists()) {
                const currentQty = invSnap.data().quantity || 0;
                transaction.update(invRef, { quantity: currentQty + qtyToRestore });
              }
            }
          }
        }

        // 2. Reset request status to Approved and isMovedFromStock to false
        const cleanedItems = (currentData.items || []).map((it) => ({
          ...it,
          utilizedQuantity: undefined,
        }));

        const resetPayload = sanitizeFirestoreData({
          status: "Approved",
          isMovedFromStock: false,
          receivedById: null,
          receivedByName: null,
          receivedDate: null,
          issuedById: null,
          issuedByName: null,
          items: cleanedItems,
        });
        transaction.update(reqRef, resetPayload);
      });

      toast({
        title: "Issuance Reverted",
        description: `PO #${req.purchaseOrderNumber || req.id.substring(0, 7)} moved back to Approved Awaiting Release. Inventory restored.`,
      });

      setStockOutFilter("awaiting");
    } catch (err: any) {
      console.error("Error resetting issuance:", err);
      toast({
        title: "Revert Failed",
        description: err.message || "Could not revert issuance.",
        variant: "destructive",
      });
    }
  };

  // -------------------------------------------------------------
  // Quick Direct Issuance Actions
  // -------------------------------------------------------------
  const handleOpenNewIssuance = () => {
    if (!canProcessStockMovement) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to issue stock materials.",
        variant: "destructive",
      });
      return;
    }
    setNewIssuanceRecipient("");
    setNewIssuanceAuthorizer("");
    setNewIssuanceJobId("GENERAL_EXPENSE");
    setNewIssuanceDescription("");
    setNewIssuanceItems([]);
    setIsDirectAmount(false);
    setDirectAmount(0);
    setIsNewIssuanceDialogOpen(true);
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    setEditingItem(
      item ? { ...item } : { id: uid(), name: "", quantity: 1, price: 0, inventoryItemId: null }
    );
    setIsManualItem(!item?.inventoryItemId);
    setIsItemDialogOpen(true);
  };

  const handleSaveItem = () => {
    if (!editingItem) return;
    setNewIssuanceItems((prev) => {
      const exists = prev.findIndex((i) => i.id === editingItem.id);
      if (exists > -1) return prev.map((i) => (i.id === editingItem.id ? editingItem : i));
      return [...prev, editingItem];
    });
    setIsItemDialogOpen(false);
  };

  const handleSaveNewIssuance = async () => {
    if (!newIssuanceRecipient || !newIssuanceAuthorizer || !newIssuanceDescription || !loggedInUser?.businessId) {
      toast({
        title: "Incomplete Details",
        description: "Please fill in recipient, authorizer, and description.",
        variant: "destructive",
      });
      return;
    }

    if (!isDirectAmount && newIssuanceItems.length === 0) {
      toast({
        title: "No Items",
        description: "Please add at least one item to release.",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      const authorizer = users.find((u) => u.id === newIssuanceAuthorizer);
      const totalCost = isDirectAmount
        ? directAmount
        : newIssuanceItems.reduce((acc, i) => acc + i.price * i.quantity, 0);

      await runTransaction(db, async (transaction) => {
        // Read inventory items
        const inventoryRefs: Record<string, any> = {};
        if (!isDirectAmount) {
          for (const item of newIssuanceItems) {
            let invRef = null;
            let invDoc = null;
            let resolvedInvId = item.inventoryItemId;

            if (resolvedInvId) {
              const testRef = doc(db, "inventory", resolvedInvId);
              const testDoc = await transaction.get(testRef);
              if (testDoc.exists()) {
                invRef = testRef;
                invDoc = testDoc;
              }
            }

            if (!invDoc) {
              const normName = item.name?.trim().toLowerCase();
              const matchedFromCatalog = inventory.find(i => i.name?.trim().toLowerCase() === normName);
              if (matchedFromCatalog?.id) {
                resolvedInvId = matchedFromCatalog.id;
                const testRef = doc(db, "inventory", resolvedInvId);
                const testDoc = await transaction.get(testRef);
                if (testDoc.exists()) {
                  invRef = testRef;
                  invDoc = testDoc;
                }
              }
            }

            if (invRef && invDoc && invDoc.exists()) {
              inventoryRefs[item.id] = { ref: invRef, doc: invDoc, invId: resolvedInvId };
            } else {
              const newRef = doc(collection(db, "inventory"));
              inventoryRefs[item.id] = { isNew: true, newRef, invId: newRef.id, name: item.name, price: item.price };
            }
          }
        }

        const newReqRef = doc(db, "requests", `req_${Date.now()}`);
        const newReqData: Omit<Request, "id"> = {
          requestedById: newIssuanceRecipient,
          createdBy: loggedInUser.id,
          approvedById: newIssuanceAuthorizer,
          jobOrderId: newIssuanceJobId,
          requestAssociation: "FROM_STOCK",
          isMovedFromStock: true,
          description: newIssuanceDescription,
          date: new Date().toISOString(),
          status: "Completed",
          paymentStatus: "Fully Paid",
          payments: [],
          totalCost: totalCost,
          businessId: loggedInUser.businessId,
          items: isDirectAmount
            ? [
                {
                  id: uid(),
                  name: newIssuanceDescription,
                  quantity: 1,
                  price: directAmount,
                  inventoryItemId: null,
                  utilizedQuantity: 1,
                },
              ]
            : newIssuanceItems.map((i) => ({
                ...i,
                utilizedQuantity: i.quantity,
                inventoryItemId: inventoryRefs[i.id]?.invId || i.inventoryItemId || null,
              })),
          approvals: [
            {
              userId: newIssuanceAuthorizer,
              userName: authorizer?.name || "N/A",
              date: new Date().toISOString(),
              note: `Direct store release logged by ${loggedInUser.name}`,
            },
          ],
        };

        const safeReqData = sanitizeFirestoreData(newReqData);
        transaction.set(newReqRef, safeReqData);

        // Deduct inventory
        if (!isDirectAmount) {
          const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
          const defaultInvCatId = uncategorizedCat?.id || "uncategorized";
          for (const item of newIssuanceItems) {
            const invInfo = inventoryRefs[item.id];
            if (invInfo) {
              if (invInfo.isNew && invInfo.newRef) {
                const newInvPayload = sanitizeFirestoreData({
                  name: (item.name || "").trim() || "Item",
                  quantity: -item.quantity,
                  price: item.price || 0,
                  inventoryCategoryId: defaultInvCatId,
                  businessId: loggedInUser?.businessId || "",
                  createdAt: new Date().toISOString(),
                  isNonCurrentAsset: false,
                  imageUrl: null,
                  invoicePath: null,
                });
                transaction.set(invInfo.newRef, newInvPayload);
              } else if (invInfo.ref && invInfo.doc) {
                const invData = invInfo.doc.data();
                const newQty = (invData.quantity || 0) - item.quantity;
                transaction.update(invInfo.ref, { quantity: newQty });
              }
            }
          }
        }
      });

      toast({
        title: "Direct Issuance Complete",
        description: "Materials released and store records updated.",
      });
      setIsNewIssuanceDialogOpen(false);
    } catch (error: any) {
      console.error("Direct issuance error:", error);
      toast({
        title: "Failed",
        description: error.message || "Could not record release.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportTemplate = () => {
    const templateData = [{ "Item Name": "", Quantity: 1, "Unit Price": 0 }];
    const csv = Papa.unparse(templateData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.setAttribute("download", "quick_issuance_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportItems = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed: RequestItem[] = (results.data as any[]).map((row) => ({
          id: uid(),
          name: row["Item Name"] || "Imported Item",
          quantity: Number(row.Quantity) || 1,
          price: Number(row["Unit Price"]) || 0,
          inventoryItemId: null,
        }));
        if (parsed.length > 0) {
          setNewIssuanceItems((prev) => [...prev, ...parsed]);
          toast({ title: "Imported", description: `Added ${parsed.length} items.` });
        }
      },
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleOpenDetails = (req: Request) => {
    setPreviewRequest(req);
    setIsPreviewDialogOpen(true);
  };

  if (loggedInUser && !isAllowedPage) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="p-3 bg-amber-100 dark:bg-amber-950/40 rounded-full text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-10 w-10" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight">Access Restricted</h2>
        <p className="text-muted-foreground max-w-md">
          You do not have permission to view or manage warehouse stock movement and store issuance.
        </p>
        <Button onClick={() => router.push('/dashboard')}>
          Return to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Stock In & Stock Out"
        description="Manage warehouse intake of approved restock orders (Stock In) and store material releases to staff and jobs (Stock Out)."
      >
        {issuanceNotificationCount > 0 && (
          <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Requests awaiting warehouse restock intake or store release">
            <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-600 animate-pulse" />
            <span>{issuanceNotificationCount} Pending Movements</span>
          </Badge>
        )}
      </PageHeader>

      {/* Main Mode Tabs: Stock In (For Stock) vs Stock Out (From Stock) */}
      <Tabs
        value={activeMainTab}
        onValueChange={(v) => setActiveMainTab(v as "stock-in" | "stock-out")}
        className="w-full"
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-6">
          <TabsList className="h-11 p-1 bg-muted/80 rounded-xl">
            <TabsTrigger
              value="stock-in"
              className="h-9 px-4 text-xs font-semibold gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <PackagePlus className="h-4 w-4 text-emerald-600" />
              <span>Stock In (For Stock)</span>
              {approvedForStockAwaiting.length > 0 && (
                <Badge className="ml-1 bg-emerald-600 text-white hover:bg-emerald-600 px-1.5 py-0 text-[10px] rounded-full">
                  {approvedForStockAwaiting.length}
                </Badge>
              )}
            </TabsTrigger>

            <TabsTrigger
              value="stock-out"
              className="h-9 px-4 text-xs font-semibold gap-2 data-[state=active]:bg-background data-[state=active]:shadow-sm"
            >
              <PackageMinus className="h-4 w-4 text-blue-600" />
              <span>Stock Out (From Stock)</span>
              {approvedFromStockAwaiting.length > 0 && (
                <Badge className="ml-1 bg-blue-600 text-white hover:bg-blue-600 px-1.5 py-0 text-[10px] rounded-full">
                  {approvedFromStockAwaiting.length}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Quick Utility Actions */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleOpenAddExistingModal(activeMainTab === "stock-in" ? "FOR_STOCK" : "FROM_STOCK")}
              className="text-xs h-9 gap-0 lg:gap-1.5 border-primary/30 text-primary hover:bg-primary/5 font-medium"
              title="Add Existing Records"
            >
              <FolderOpen className="h-4 w-4" /> <span className="hidden lg:inline">Add Existing Records</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAuditModalOpen(true)}
              className="text-xs h-9 gap-0 lg:gap-1.5"
              title="Monthly Usage Audit"
            >
              <UserCheck className="h-4 w-4 text-primary" /> <span className="hidden lg:inline">Monthly Usage Audit</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsStockInAndIssueOpen(true)}
              className="text-xs h-9 gap-0 lg:gap-1.5 border-emerald-500/40 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-300 font-semibold"
              title="Stock-In & Issue (Initial)"
            >
              <Warehouse className="h-4 w-4 text-emerald-600" /> <span className="hidden lg:inline">Stock-In & Issue (Initial)</span>
            </Button>
            <Button
              onClick={handleOpenNewIssuance}
              size="sm"
              className="text-xs h-9 gap-0 lg:gap-1.5"
              disabled={!canProcessStockMovement}
              title={!canProcessStockMovement ? "Permission required: Process Stock In & Stock Out" : "Quick Direct Issuance"}
            >
              <PlusCircle className="h-4 w-4" /> <span className="hidden lg:inline">Quick Direct Issuance</span>
            </Button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: STOCK IN (FOR STOCK - RESTOCKING)                                 */}
        {/* ========================================================================= */}
        <TabsContent value="stock-in" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <PackagePlus className="w-5 h-5 text-emerald-600" />
                      Approved Restock Requests (For Stock)
                    </CardTitle>
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                      Restocking In-Flow
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">
                    Purchases approved to restock internal store inventory. Confirm physical intake to add items directly to inventory.
                  </CardDescription>
                </div>

                {/* Sub-Filters & Add Existing Button */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5 gap-0 lg:gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400"
                    onClick={() => handleOpenAddExistingModal("FOR_STOCK")}
                    title="Existing For-Stock"
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> <span className="hidden lg:inline">Existing For-Stock</span>
                  </Button>

                  <div className="flex rounded-lg border bg-muted/40 p-0.5">
                    <Button
                      variant={stockInFilter === "pending" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockInFilter("pending")}
                    >
                      Pending Approval ({pendingForStockRequests.length})
                    </Button>
                    <Button
                      variant={stockInFilter === "awaiting" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockInFilter("awaiting")}
                    >
                      Approved Awaiting Intake ({approvedForStockAwaiting.length})
                    </Button>
                    <Button
                      variant={stockInFilter === "history" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockInFilter("history")}
                    >
                      Stocked In ({stockedInHistory.length})
                    </Button>
                  </div>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative mt-3">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by PO number, item name, vendor, or description..."
                  value={stockInSearch}
                  onChange={(e) => setStockInSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
            </CardHeader>

            <CardContent>
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="w-[120px]">Date</TableHead>
                      <TableHead>PO / Ref No.</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Items to Stock In</TableHead>
                      <TableHead className="text-right">Total Cost</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStockInRequests.map((req) => {
                      const isAlreadyStocked = req.isMovedToInventory || req.status === "Completed";
                      return (
                        <TableRow key={req.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono">
                            {format(new Date(req.date), "MMM d, yyyy")}
                          </TableCell>
                          <TableCell className="font-semibold text-xs">
                            {req.purchaseOrderNumber || `#${req.id.substring(0, 7)}`}
                          </TableCell>
                          <TableCell className="text-xs">
                            {req.vendorName ? (
                              <span className="flex items-center gap-1 font-medium">
                                <Building className="w-3.5 h-3.5 text-muted-foreground" />
                                {req.vendorName}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs max-w-xs truncate" title={req.description}>
                            {req.description}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="flex flex-wrap gap-1 max-w-sm">
                              {(req.items || []).slice(0, 3).map((item) => (
                                <Badge
                                  key={item.id}
                                  variant="secondary"
                                  className="text-[10px] font-normal px-1.5 py-0 bg-emerald-50 text-emerald-800 border-emerald-200"
                                >
                                  {item.quantity}x {item.name}
                                </Badge>
                              ))}
                              {(req.items || []).length > 3 && (
                                <Badge variant="outline" className="text-[10px] px-1 py-0">
                                  +{(req.items || []).length - 3} more
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {currency}
                            {(req.totalCost ?? 0).toFixed(2)}
                          </TableCell>
                          <TableCell className="text-center">
                            {isAlreadyStocked ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <Badge variant="outline" className="bg-muted text-muted-foreground gap-1 text-[11px]">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Stocked In
                                </Badge>
                                {(req.receivedByName || req.receivedById) && (
                                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                                    Recv: {req.receivedByName || users.find((u) => u.id === req.receivedById)?.name}
                                  </span>
                                )}
                              </div>
                            ) : req.status === "Approved" ? (
                              isPurchasedForStock(req) ? (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 gap-1 text-[11px]">
                                  <PackagePlus className="w-3 h-3" /> Approved (Ready for Intake)
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200 text-[11px]">
                                  <Clock className="w-3 h-3 mr-1" />
                                  {req.payments && req.payments.length > 0
                                    ? "Disbursed (Awaiting Phase 3 Purchase Confirmation)"
                                    : "Approved (Awaiting Phase 2 Disbursal)"}
                                </Badge>
                              )
                            ) : (
                              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[11px]">
                                <Clock className="w-3 h-3 mr-1" /> Pending Approval (Phase 1)
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isAlreadyStocked && (
                                req.status === "Approved" ? (
                                  isPurchasedForStock(req) ? (
                                    <Button
                                      size="sm"
                                      onClick={() => handleOpenStockInDialog(req)}
                                      className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs font-semibold gap-0 lg:gap-1.5 shadow-xs"
                                      disabled={!canProcessStockMovement}
                                      title={!canProcessStockMovement ? "Permission required: Process Stock In & Stock Out" : "Stock In"}
                                    >
                                      <Warehouse className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Stock In</span>
                                    </Button>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs gap-0 lg:gap-1.5 opacity-60 cursor-not-allowed text-muted-foreground border-dashed"
                                      disabled
                                      title="Awaiting Phase 3: Funds must be confirmed received and goods purchased on Accountant Desk before warehouse intake"
                                    >
                                      <Clock className="w-3.5 h-3.5 text-purple-600" /> <span className="hidden lg:inline">Awaiting Phase 3</span>
                                    </Button>
                                  )
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs gap-0 lg:gap-1.5 opacity-60 cursor-not-allowed text-muted-foreground border-dashed"
                                    disabled
                                    title="Awaiting Admin/Manager Approval (Phase 1) before warehouse intake"
                                  >
                                    <Clock className="w-3.5 h-3.5 text-amber-600" /> <span className="hidden lg:inline">Pending Phase 1</span>
                                  </Button>
                                )
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs px-2"
                                onClick={() => handleOpenDetails(req)}
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-xs px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                onClick={() => setRequestToRemoveFromDesk(req)}
                                title="Remove from Stock Desk"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredStockInRequests.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="h-36 text-center text-muted-foreground">
                          <div className="flex flex-col items-center justify-center gap-1.5">
                            <PackagePlus className="w-8 h-8 text-muted-foreground/40" />
                            <p className="font-semibold text-sm">No restock requests found</p>
                            <p className="text-xs">
                              {stockInFilter === "pending"
                                ? "There are currently no pending 'For Stock' requisitions awaiting review/approval."
                                : stockInFilter === "awaiting"
                                ? "There are currently no approved 'For Stock' requisitions awaiting warehouse store intake."
                                : "No completed warehouse intake history found."}
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              className="mt-2 text-xs gap-0 lg:gap-1.5 text-emerald-700 border-emerald-300"
                              onClick={() => handleOpenAddExistingModal("FOR_STOCK")}
                              title="Add Existing For-Stock Records"
                            >
                              <FolderOpen className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Add Existing For-Stock Records</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========================================================================= */}
        {/* TAB 2: STOCK OUT (FROM STOCK - STORE ISSUANCE)                           */}
        {/* ========================================================================= */}
        <TabsContent value="stock-out" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <PackageMinus className="w-5 h-5 text-blue-600" />
                      Approved Store Requests (From Stock)
                    </CardTitle>
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                      Store Issuance Out-Flow
                    </Badge>
                  </div>
                  <CardDescription className="mt-1">
                    Requests approved to take items from warehouse store. Click "Issue Items" to confirm physical handover to employee or job.
                  </CardDescription>
                </div>

                {/* Sub-Filters & Add Existing Button */}
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs px-2.5 gap-0 lg:gap-1 text-blue-700 border-blue-300 hover:bg-blue-50 dark:text-blue-400"
                    onClick={() => handleOpenAddExistingModal("FROM_STOCK")}
                    title="Existing From-Stock"
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> <span className="hidden lg:inline">Existing From-Stock</span>
                  </Button>

                  <div className="flex rounded-lg border bg-muted/40 p-0.5">
                    <Button
                      variant={stockOutFilter === "pending" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockOutFilter("pending")}
                    >
                      Pending Approval ({pendingFromStockRequests.length})
                    </Button>
                    <Button
                      variant={stockOutFilter === "awaiting" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockOutFilter("awaiting")}
                    >
                      Approved Awaiting Release ({approvedFromStockAwaiting.length})
                    </Button>
                    <Button
                      variant={stockOutFilter === "history" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => setStockOutFilter("history")}
                    >
                      Issued ({completedIssuanceHistory.length})
                    </Button>
                  </div>
                </div>
              </div>

              {/* Search Bar */}
              <div className="relative mt-3">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by recipient, job number, item name, or description..."
                  value={stockOutSearch}
                  onChange={(e) => setStockOutSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
            </CardHeader>

            <CardContent>
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="w-[120px]">Date</TableHead>
                      <TableHead>Staff (Requester / Recipient)</TableHead>
                      <TableHead>Job / Purpose</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Items Requested</TableHead>
                      <TableHead className="text-right">Total Value</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStockOutRequests.map((req) => {
                      const recipient = users.find((u) => u.id === req.requestedById);
                      const isCompleted = req.status === "Completed";
                      const job = jobOrders.find((j) => j.id === req.jobOrderId);
                      return (
                        <TableRow key={req.id} className="hover:bg-muted/30">
                          <TableCell className="text-xs font-mono">
                            {format(new Date(req.date), "MMM d, yyyy")}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="flex flex-col">
                              <span className="font-semibold text-foreground flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                                {recipient?.name || "Unknown Staff"}
                              </span>
                              {req.receivedByName && req.receivedByName !== recipient?.name && (
                                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium pl-3.5">
                                  ↳ Collected by: {req.receivedByName}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {req.jobOrderId === "GENERAL_EXPENSE" ? (
                              <Badge variant="outline" className="text-[10px]">
                                General Store
                              </Badge>
                            ) : job ? (
                              <span className="font-medium text-xs">#{job.jobOrderNumber}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs max-w-xs truncate" title={req.description}>
                            {req.description}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="flex flex-wrap gap-1 max-w-sm">
                              {(req.items || []).slice(0, 3).map((item) => {
                                const inv = inventory.find((i) => i.id === item.inventoryItemId);
                                const isDeficit = inv && inv.quantity < item.quantity;
                                return (
                                  <Badge
                                    key={item.id}
                                    variant="secondary"
                                    className={cn(
                                      "text-[10px] font-normal px-1.5 py-0",
                                      isDeficit
                                        ? "bg-rose-50 text-rose-800 border-rose-200"
                                        : "bg-blue-50 text-blue-800 border-blue-200"
                                    )}
                                  >
                                    {item.quantity}x {item.name}
                                    {isDeficit && " (Deficit)"}
                                  </Badge>
                                );
                              })}
                              {(req.items || []).length > 3 && (
                                <Badge variant="outline" className="text-[10px] px-1 py-0">
                                  +{(req.items || []).length - 3} more
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold">
                            {currency}
                            {(req.totalCost ?? 0).toFixed(2)}
                          </TableCell>
                          <TableCell className="text-center">
                            {isCompleted ? (
                              <Badge variant="outline" className="bg-muted text-muted-foreground gap-1 text-[11px]">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Issued
                              </Badge>
                            ) : req.status === "Approved" ? (
                              <Badge className="bg-blue-100 text-blue-800 border-blue-300 gap-1 text-[11px]">
                                <PackageMinus className="w-3 h-3" /> Approved (Issue)
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[11px]">
                                <Clock className="w-3 h-3 mr-1" /> Pending Approval
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {!isCompleted && (
                                req.status === "Approved" ? (
                                  <Button
                                    size="sm"
                                    onClick={() => handleOpenIssuance(req)}
                                    className="bg-blue-600 hover:bg-blue-700 text-white h-8 text-xs font-semibold gap-0 lg:gap-1.5 shadow-xs"
                                    disabled={!canProcessStockMovement}
                                    title={!canProcessStockMovement ? "Permission required: Process Stock In & Stock Out" : "Issue Items"}
                                  >
                                    <HandHelping className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Issue Items</span>
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 text-xs gap-0 lg:gap-1.5 opacity-60 cursor-not-allowed text-muted-foreground border-dashed"
                                    disabled
                                    title="Awaiting Admin/Manager Approval before warehouse release"
                                  >
                                    <Clock className="w-3.5 h-3.5 text-amber-600" /> <span className="hidden lg:inline">Awaiting Approval</span>
                                  </Button>
                                )
                              )}
                              {isCompleted && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs px-2 text-blue-700 hover:text-blue-900 border-blue-200 hover:bg-blue-50"
                                  onClick={() => handleResetIssuanceToAwaiting(req)}
                                  disabled={!canProcessStockMovement}
                                  title="Reset this issuance back to 'Approved Awaiting Release' and restore warehouse stock"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span className="hidden xl:inline ml-1">Reset to Awaiting</span>
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 text-xs px-2"
                                onClick={() => handleOpenDetails(req)}
                                title="View Details"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-xs px-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                onClick={() => setRequestToRemoveFromDesk(req)}
                                title="Remove from Stock Desk"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {filteredStockOutRequests.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="h-36 text-center text-muted-foreground">
                          <div className="flex flex-col items-center justify-center gap-1.5">
                            <PackageMinus className="w-8 h-8 text-muted-foreground/40" />
                            <p className="font-semibold text-sm">No store issuance requests found</p>
                            <p className="text-xs">
                              {stockOutFilter === "pending"
                                ? "There are currently no pending 'From Stock' requests awaiting review/approval."
                                : stockOutFilter === "awaiting"
                                ? "There are currently no approved 'From Stock' requests awaiting material release/handover."
                                : "No completed material issuance history found."}
                            </p>
                            <Button
                              variant="outline"
                              size="sm"
                              className="mt-2 text-xs gap-0 lg:gap-1.5 text-blue-700 border-blue-300"
                              onClick={() => handleOpenAddExistingModal("FROM_STOCK")}
                              title="Add Existing From-Stock Records"
                            >
                              <FolderOpen className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Add Existing From-Stock Records</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ========================================================================= */}
      {/* DIALOG: SELECT EXISTING REQUEST (Like Accountant Desk)                    */}
      {/* ========================================================================= */}
      <Dialog open={isSelectExistingModalOpen} onOpenChange={setIsSelectExistingModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto flex flex-col p-4 sm:p-6">
          <DialogHeader className="pb-3 border-b shrink-0">
            <DialogTitle className="flex items-center gap-2 text-lg text-primary">
              <FolderOpen className="h-5 w-5 text-primary" />
              Add Existing Records to Stock In & Stock Out Page
            </DialogTitle>
            <DialogDescription>
              Select existing requisitions from your company database to bring onto this page for Stock-In intake or Stock-Out issuance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 shrink-0">
            {/* Type selector tabs */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="flex rounded-lg border bg-muted/40 p-0.5">
                <Button
                  size="sm"
                  variant={existingModalType === "ALL" ? "default" : "ghost"}
                  onClick={() => setExistingModalType("ALL")}
                  className="text-xs h-7 px-3"
                >
                  All ({requests.length})
                </Button>
                <Button
                  size="sm"
                  variant={existingModalType === "FOR_STOCK" ? "default" : "ghost"}
                  onClick={() => setExistingModalType("FOR_STOCK")}
                  className="text-xs h-7 px-3 gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium"
                >
                  <PackagePlus className="w-3.5 h-3.5" /> For Stock (Restock)
                </Button>
                <Button
                  size="sm"
                  variant={existingModalType === "FROM_STOCK" ? "default" : "ghost"}
                  onClick={() => setExistingModalType("FROM_STOCK")}
                  className="text-xs h-7 px-3 gap-1.5 text-blue-700 dark:text-blue-400 font-medium"
                >
                  <PackageMinus className="w-3.5 h-3.5" /> From Stock (Store)
                </Button>
              </div>

              {/* Status filter buttons */}
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={existingStatusFilter === "ALL" ? "default" : "outline"}
                  onClick={() => setExistingStatusFilter("ALL")}
                  className="text-xs h-7 px-2.5"
                >
                  All Statuses
                </Button>
                <Button
                  size="sm"
                  variant={existingStatusFilter === "APPROVED" ? "default" : "outline"}
                  onClick={() => setExistingStatusFilter("APPROVED")}
                  className="text-xs h-7 px-2.5"
                >
                  Approved
                </Button>
                <Button
                  size="sm"
                  variant={existingStatusFilter === "PENDING" ? "default" : "outline"}
                  onClick={() => setExistingStatusFilter("PENDING")}
                  className="text-xs h-7 px-2.5"
                >
                  Pending
                </Button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by PO number, requester, vendor, item name, or description..."
                value={existingSearch}
                onChange={(e) => setExistingSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-1.5 space-y-2.5 max-h-[60vh] sm:max-h-[65vh]">
            {selectableExistingRequests.length === 0 ? (
              <div className="text-center py-12 border rounded-lg bg-muted/20">
                <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-muted-foreground">No matching requests found</p>
                <p className="text-xs text-muted-foreground mt-1">Try refining your search terms or filters.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectableExistingRequests.map((req) => {
                  const reqForStock = isForStock(req);
                  const reqFromStock = isFromStock(req);
                  const isRemoved = Boolean(req.isRemovedFromStockDesk);
                  const requester = users.find((u) => u.id === req.requestedById)?.name;

                  return (
                    <div
                      key={req.id}
                      className={cn(
                        "p-3.5 border rounded-lg transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card hover:bg-muted/30",
                        reqForStock
                          ? "hover:border-emerald-400"
                          : reqFromStock
                          ? "hover:border-blue-400"
                          : "hover:border-primary/50"
                      )}
                    >
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground">
                            #{req.purchaseOrderNumber || req.id.substring(0, 8)}
                          </span>

                          {reqForStock ? (
                            <Badge variant="outline" className="text-xs font-normal bg-emerald-50 text-emerald-800 border-emerald-200">
                              <PackagePlus className="w-3 h-3 mr-1 text-emerald-600" /> For Stock (Restock)
                            </Badge>
                          ) : reqFromStock ? (
                            <Badge variant="outline" className="text-xs font-normal bg-blue-50 text-blue-800 border-blue-200">
                              <PackageMinus className="w-3 h-3 mr-1 text-blue-600" /> From Stock (Store)
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs font-normal">
                              General Request
                            </Badge>
                          )}

                          <Badge
                            variant={req.status === "Approved" ? "default" : "secondary"}
                            className={cn(
                              "text-xs",
                              req.status === "Approved" && "bg-emerald-600 text-white"
                            )}
                          >
                            {req.status}
                          </Badge>

                          {isRemoved ? (
                            <Badge variant="outline" className="text-amber-700 bg-amber-50 border-amber-300 text-xs">
                              Removed from Desk
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-300 text-xs font-medium">
                              Active on Desk
                            </Badge>
                          )}
                        </div>

                        <div className="text-xs text-muted-foreground line-clamp-1">
                          {req.description || "Requisition / Request record"}
                        </div>

                        <div className="text-[11px] text-muted-foreground flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1 font-mono">
                            <Clock className="h-3 w-3" />
                            {req.date ? format(new Date(req.date), "dd MMM yyyy") : "Date N/A"}
                          </span>
                          {requester && <span>· Requester: {requester}</span>}
                          {req.vendorName && <span>· Vendor: {req.vendorName}</span>}
                          <span>· Items: {(req.items || []).length}</span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0">
                        <div className="text-right">
                          <div className="text-[11px] text-muted-foreground">Amount</div>
                          <div className="font-bold text-sm font-mono text-foreground">
                            {currency}
                            {(req.totalCost ?? 0).toFixed(2)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            disabled={isFacilitatingRequest}
                            onClick={() => handleBringExistingRecordToDesk(req)}
                            className={cn(
                              "gap-0 lg:gap-1.5 h-8 text-xs font-semibold shrink-0 shadow-xs",
                              reqForStock
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                                : reqFromStock
                                ? "bg-blue-600 hover:bg-blue-700 text-white"
                                : "bg-primary hover:bg-primary/90 text-primary-foreground"
                            )}
                            title={isRemoved ? "Restore to Desk" : "Active / Re-Open"}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span className="hidden lg:inline">{isRemoved ? "Restore to Desk" : "Active / Re-Open"}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t mt-auto shrink-0">
            <Button variant="outline" onClick={() => setIsSelectExistingModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* ALERT DIALOG: REMOVE RECORD FROM STOCK IN & OUT DESK                     */}
      {/* ========================================================================= */}
      <AlertDialog
        open={!!requestToRemoveFromDesk}
        onOpenChange={(open) => !open && setRequestToRemoveFromDesk(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              Remove Record from Stock Desk?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div>
                  Are you sure you want to remove PO #
                  <span className="font-semibold text-foreground">
                    {requestToRemoveFromDesk?.purchaseOrderNumber || requestToRemoveFromDesk?.id.substring(0, 7)}
                  </span>{" "}
                  from the Stock In & Stock Out page?
                </div>
                <div className="text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-md border">
                  <strong>Note:</strong> This record will <strong>NOT</strong> be deleted from the database. It remains safely preserved in your Requests and Requisitions registries and can be re-added to this desk anytime via <strong>"Add Existing Records"</strong>.
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmRemoveFromDesk}
              disabled={isRemovingFromDesk}
              className="bg-destructive hover:bg-destructive/90 text-white font-semibold text-xs"
            >
              {isRemovingFromDesk ? "Removing..." : "Remove from Desk"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* DIALOG: STOCK IN FULFILLMENT MODAL (Confirming restock intake)            */}
      {/* ========================================================================= */}
      <Dialog open={isStockInDialogOpen} onOpenChange={setIsStockInDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <Warehouse className="h-5 w-5 text-emerald-600" />
              Stock In to Warehouse Inventory
            </DialogTitle>
            <DialogDescription>
              Confirm received quantities, unit costs, and inventory categories for Purchase Order{" "}
              <span className="font-semibold text-foreground">
                {selectedStockInReq?.purchaseOrderNumber || `#${selectedStockInReq?.id.substring(0, 7)}`}
              </span>
              .
            </DialogDescription>
          </DialogHeader>

          {selectedStockInReq && (
            <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-2 min-h-0">
              <div className="p-3 bg-muted/30 rounded-lg border flex flex-wrap justify-between items-center text-xs gap-2">
                <div>
                  <span className="text-muted-foreground">Vendor: </span>
                  <span className="font-semibold">{selectedStockInReq.vendorName || "Direct Purchase"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">PO Total: </span>
                  <span className="font-mono font-bold text-foreground">
                    {currency}
                    {(selectedStockInReq.totalCost ?? 0).toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Requested By: </span>
                  <span className="font-semibold">
                    {users.find((u) => u.id === selectedStockInReq.requestedById)?.name || "Storekeeper"}
                  </span>
                </div>
              </div>

              {/* Custody Handover Responsibility */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-3.5 border rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Stocked In By (Handing In):</Label>
                  <Input
                    disabled
                    value={loggedInUser?.name || "Storekeeper / Admin"}
                    className="h-9 bg-muted/50 font-medium cursor-not-allowed text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Recipient (Staff Receiving Stock From Me): *
                  </Label>
                  <Select value={stockInRecipientId} onValueChange={setStockInRecipientId}>
                    <SelectTrigger className="h-9 text-xs border-emerald-300 dark:border-emerald-800 focus:ring-emerald-500 font-medium bg-background">
                      <SelectValue placeholder="Select staff receiving stock..." />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id} className="text-xs">
                          {user.name} ({user.department || "Staff"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Invoice / Receipt Upload & Camera Snap Section */}
              <div className="p-3.5 border rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    Attach / Snap Invoice or Receipt for Stocked In Item(s)
                  </Label>
                  {stockInInvoiceFile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-xs text-destructive hover:bg-destructive/10 px-2"
                      onClick={() => setStockInInvoiceFile(null)}
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Snap a photo or upload the vendor receipt or supplier invoice. This document will be attached to all item(s) being stocked into the inventory.
                </p>

                <input
                  ref={stockInFileInputRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const combined = await combineUploadedFiles(e.target.files, "stock_in_invoice");
                    if (combined) {
                      setStockInInvoiceFile(combined);
                    }
                    e.target.value = "";
                  }}
                />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5 bg-background border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50"
                    onClick={() => stockInFileInputRef.current?.click()}
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                    {stockInInvoiceFile ? "Change File" : "Upload File / PDF"}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5 bg-background border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50"
                    onClick={() => setIsStockInCameraOpen(true)}
                  >
                    <Camera className="w-3.5 h-3.5 text-emerald-600" />
                    Snap Photo
                  </Button>
                  {stockInInvoiceFile && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1 bg-background"
                      onClick={() => {
                        const url = URL.createObjectURL(stockInInvoiceFile);
                        window.open(url, "_blank", "noopener,noreferrer");
                        setTimeout(() => URL.revokeObjectURL(url), 60000);
                      }}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </Button>
                  )}
                </div>

                {stockInInvoiceFile && (
                  <div className="flex items-center justify-between p-2 rounded-md border bg-emerald-100/70 dark:bg-emerald-900/40 border-emerald-300 dark:border-emerald-800">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {stockInInvoiceFile.type.startsWith("image/") ? (
                        <div className="w-10 h-10 rounded overflow-hidden shrink-0 border border-emerald-400 bg-black/10">
                          <img
                            src={URL.createObjectURL(stockInInvoiceFile)}
                            alt="Snapped Receipt"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <FileText className="w-7 h-7 text-emerald-600 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                          {stockInInvoiceFile.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          {(stockInInvoiceFile.size / 1024).toFixed(1)} KB &bull; {stockInInvoiceFile.type.startsWith("image/") ? "Photo / Image" : "Document"}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] bg-emerald-200/60 dark:bg-emerald-800/60 text-emerald-900 dark:text-emerald-100 shrink-0 ml-2">
                      Ready to Save
                    </Badge>
                  </div>
                )}

                {!stockInInvoiceFile && selectedStockInReq.invoicePath && (
                  <div className="text-[11px] text-muted-foreground italic flex items-center gap-1">
                    <Paperclip className="w-3 h-3" /> Existing PO Document on record: {selectedStockInReq.invoicePath.split("/").pop()}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-semibold">Items Being Stocked In:</Label>
                <div className="space-y-3">
                  {stockInMovingItems.map((item) => (
                    <div key={item.id} className="p-3.5 border rounded-lg bg-card space-y-3 shadow-xs">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-sm">{item.name}</h4>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground font-mono">
                            Subtotal: {currency}
                            {(item.price * item.quantity).toFixed(2)}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs text-destructive hover:bg-destructive/10 px-2 gap-1"
                            onClick={() => setStockInMovingItems((prev) => prev.filter((it) => it.id !== item.id))}
                            title="Exclude from intake (Item not received on ground)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Not Received</span>
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Quantity Received</Label>
                          <Input
                            type="number"
                            className="h-8 text-xs font-mono"
                            value={item.quantity}
                            min={1}
                            onChange={(e) =>
                              handleStockInItemChange(item.id, "quantity", Number(e.target.value))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Unit Cost ({currency})</Label>
                          <Input
                            type="number"
                            step="0.01"
                            className="h-8 text-xs font-mono"
                            value={item.price}
                            onChange={(e) =>
                              handleStockInItemChange(item.id, "price", Number(e.target.value))
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Inventory Category</Label>
                          <Select
                            value={item.inventoryCategoryId}
                            onValueChange={(val) =>
                              handleStockInItemChange(item.id, "inventoryCategoryId", val)
                            }
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder="Select Category..." />
                            </SelectTrigger>
                            <SelectContent>
                              {inventoryCategories.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="mt-3 pt-3 border-t shrink-0 flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => setIsStockInDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmStockIn}
              disabled={isStockInSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
            >
              {isStockInSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Confirm & Stock In to Store
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Camera Capture Dialog for snapping stock in receipt / invoice */}
      <CameraCaptureDialog
        open={isStockInCameraOpen}
        onOpenChange={setIsStockInCameraOpen}
        title="Snap Stock In Receipt or Invoice"
        description="Position the vendor receipt or delivery waybill in front of the camera, take the shot, crop or adjust perspective as needed, then click Use This Photo."
        onCapture={(file) => {
          setStockInInvoiceFile(file);
          setIsStockInCameraOpen(false);
          toast({
            title: "Receipt Photo Captured!",
            description: `Captured "${file.name}" ready to attach to inventory intake.`,
          });
        }}
      />

      {/* ========================================================================= */}
      {/* DIALOG: STOCK OUT (ISSUANCE) FULFILLMENT MODAL                            */}
      {/* ========================================================================= */}
      <Dialog open={isIssuanceDialogOpen} onOpenChange={setIsIssuanceDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2">
              <HandHelping className="h-5 w-5 text-blue-600" />
              Issue Materials for Request #{selectedRequest?.id.substring(0, 5)}
            </DialogTitle>
            <DialogDescription>
              Record physical release of items to staff and authorizer approval.
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="py-2 space-y-4 flex-1 overflow-y-auto pr-2 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Requester (Staff Who Requested):</Label>
                  <Input
                    disabled
                    value={users.find((u) => u.id === selectedRequest.requestedById)?.name || "Staff Member"}
                    className="h-9 bg-muted/50 font-medium cursor-not-allowed text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Authorized Release By:</Label>
                  <Input
                    disabled
                    value={
                      users.find((u) => u.id === (selectedRequest.approvedById || authorizerId))?.name ||
                      (selectedRequest as any).approvedByName ||
                      "Authorized Manager"
                    }
                    className="h-9 bg-muted/50 font-medium cursor-not-allowed text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Recipient (Staff Receiving Item): *
                  </Label>
                  <Select value={issueRecipientId} onValueChange={setIssueRecipientId}>
                    <SelectTrigger className="h-9 text-xs border-blue-300 dark:border-blue-800 focus:ring-blue-500 font-medium">
                      <SelectValue placeholder="Select staff receiving item..." />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map((user) => (
                        <SelectItem key={user.id} value={user.id} className="text-xs">
                          {user.name} ({user.department || "Staff"})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <Label className="text-sm font-semibold">Confirm Quantities Released:</Label>
                <div className="border rounded-md overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40">
                        <TableHead>Item Name</TableHead>
                        <TableHead className="text-center">Current Store Stock</TableHead>
                        <TableHead className="text-center">Requested</TableHead>
                        <TableHead className="text-right w-28">Issue Qty</TableHead>
                        <TableHead className="text-center w-24">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(selectedRequest.items || []).map((item) => {
                        const inv = inventory.find((i) => i.id === item.inventoryItemId);
                        const currentStock = inv?.quantity ?? 0;
                        const currentIssueQty = issueQuantities[item.id] !== undefined ? issueQuantities[item.id] : (item.quantity || 1);
                        const isSkipped = currentIssueQty === 0;
                        return (
                          <TableRow key={item.id} className={isSkipped ? "opacity-60 bg-muted/20" : ""}>
                            <TableCell className="font-medium text-xs">
                              <span className={isSkipped ? "line-through text-muted-foreground" : ""}>
                                {item.name}
                              </span>
                            </TableCell>
                            <TableCell className="text-center text-xs">
                              <Badge
                                variant={currentStock <= 0 ? "destructive" : "secondary"}
                                className="text-[10px] px-1.5 py-0"
                              >
                                {currentStock} in store
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center text-xs font-semibold">
                              {item.quantity}
                            </TableCell>
                            <TableCell className="text-right">
                              <Input
                                type="number"
                                className="h-8 text-right font-mono text-xs w-24 ml-auto"
                                value={currentIssueQty}
                                onChange={(e) =>
                                  setIssueQuantities((p) => ({
                                    ...p,
                                    [item.id]: Number(e.target.value),
                                  }))
                                }
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className={`h-7 px-2 text-xs gap-1 ${
                                  isSkipped
                                    ? "bg-destructive/10 text-destructive font-semibold"
                                    : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                }`}
                                onClick={() => {
                                  setIssueQuantities((p) => ({
                                    ...p,
                                    [item.id]: isSkipped ? (item.quantity || 1) : 0,
                                  }));
                                }}
                                title={isSkipped ? "Re-include item for issuance" : "Do not issue (Item unavailable/out of stock)"}
                              >
                                {isSkipped ? (
                                  <>
                                    <RotateCcw className="h-3 w-3" />
                                    <span className="text-[10px]">Skipped</span>
                                  </>
                                ) : (
                                  <>
                                    <Trash2 className="h-3 w-3" />
                                    <span className="text-[10px]">Skip</span>
                                  </>
                                )}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  * Negative inventory is supported: if items are physically issued beyond recorded system stock, the inventory balance will track the deficit.
                </p>
              </div>
            </div>
          )}

          <DialogFooter className="mt-3 pt-3 border-t shrink-0 flex items-center justify-end gap-2">
            <Button variant="outline" onClick={() => setIsIssuanceDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmIssuance}
              disabled={isSaving}
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5"
            >
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Process Store Release
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: QUICK DIRECT ISSUANCE (Walk-in store release)                     */}
      {/* ========================================================================= */}
      <Dialog open={isNewIssuanceDialogOpen} onOpenChange={setIsNewIssuanceDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>Record Quick Direct Issuance</DialogTitle>
            <DialogDescription>
              Fulfill immediate store walk-in requests with direct verbal authorization.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-4">
            <div className="py-4 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Verbal Authorization From:</Label>
                    <Select value={newIssuanceAuthorizer} onValueChange={setNewIssuanceAuthorizer}>
                      <SelectTrigger>
                        <SelectValue placeholder="Who authorized this?" />
                      </SelectTrigger>
                      <SelectContent>
                        {users.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Issuing Items To (Recipient):</Label>
                    <Select value={newIssuanceRecipient} onValueChange={setNewIssuanceRecipient}>
                      <SelectTrigger>
                        <SelectValue placeholder="Who is receiving?" />
                      </SelectTrigger>
                      <SelectContent>
                        {users.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Job / Account Association:</Label>
                    <Select value={newIssuanceJobId} onValueChange={setNewIssuanceJobId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GENERAL_EXPENSE">General Store / Operational</SelectItem>
                        <SelectItem value="FOR_STOCK">Restocking Internal Inventory</SelectItem>
                        <Separator className="my-1" />
                        {jobOrders.map((j) => (
                          <SelectItem key={j.id} value={j.id}>
                            #{j.jobOrderNumber} - {j.customerName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Description / Occasion:</Label>
                    <Textarea
                      placeholder="e.g., Direct release of grinding disks for fabrication workshop."
                      value={newIssuanceDescription}
                      onChange={(e) => setNewIssuanceDescription(e.target.value)}
                      rows={2}
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <Label className="text-sm font-semibold">Items Released</Label>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="is-direct-amt"
                          checked={isDirectAmount}
                          onCheckedChange={setIsDirectAmount}
                        />
                        <Label htmlFor="is-direct-amt" className="text-xs">
                          Direct Amount
                        </Label>
                      </div>
                      {!isDirectAmount && (
                        <Button variant="outline" size="sm" onClick={() => handleOpenItemDialog(null)} title="Add Item">
                          <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add Item</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {isDirectAmount ? (
                    <div className="space-y-2 p-4 border rounded-md bg-muted/20">
                      <Label htmlFor="direct-amt">Total Issuance Value</Label>
                      <Input
                        id="direct-amt"
                        type="number"
                        step="0.01"
                        value={directAmount || ""}
                        onChange={(e) => setDirectAmount(Number(e.target.value))}
                        placeholder="0.00"
                      />
                    </div>
                  ) : (
                    <div className="rounded-md border p-2 min-h-[200px] space-y-2 bg-muted/20">
                      {newIssuanceItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-2 border rounded-md bg-background shadow-xs text-xs"
                        >
                          <div>
                            <p className="font-medium">{item.name}</p>
                            <p className="text-muted-foreground">
                              {item.quantity} units x {currency}
                              {item.price.toFixed(2)}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => handleOpenItemDialog(item)}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() =>
                                setNewIssuanceItems((prev) => prev.filter((i) => i.id !== item.id))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      {newIssuanceItems.length === 0 && (
                        <p className="text-xs text-muted-foreground text-center py-12">
                          No items added yet. Click "Add Item" above.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="text-right text-base font-bold">
                    Total Release Value: {currency}
                    {(isDirectAmount
                      ? directAmount
                      : newIssuanceItems.reduce((acc, i) => acc + i.price * i.quantity, 0)
                    ).toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>

          <DialogFooter className="mt-4 pt-3 border-t">
            <Button variant="outline" onClick={() => setIsNewIssuanceDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveNewIssuance} disabled={isSaving}>
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Record & Release
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: SELECT ITEM MODAL FOR DIRECT ISSUANCE                             */}
      {/* ========================================================================= */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex justify-between items-center">
              <DialogTitle>Select Store Item</DialogTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleExportTemplate} title="Download Template">
                  <Download className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Template</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Import CSV"
                >
                  <Import className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Import</span>
                </Button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept=".csv"
                  onChange={handleImportItems}
                />
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="flex items-center space-x-4 mb-4">
              <Button
                variant={!isManualItem ? "default" : "outline"}
                className="flex-1 text-xs"
                onClick={() => setIsManualItem(false)}
                title="Warehouse Inventory"
              >
                <Warehouse className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Warehouse Inventory</span>
              </Button>
              <Button
                variant={isManualItem ? "default" : "outline"}
                className="flex-1 text-xs"
                onClick={() => setIsManualItem(true)}
                title="Manual Entry"
              >
                <ShoppingCart className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Manual Entry</span>
              </Button>
            </div>

            {editingItem && (
              <div className="space-y-4">
                {!isManualItem ? (
                  <div className="space-y-2">
                    <Label className="text-xs">Inventory Item</Label>
                    <Popover open={inventoryPopoverOpen} onOpenChange={setInventoryPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" role="combobox" className="w-full justify-between text-xs h-9">
                          <span className="truncate">
                            {editingItem.inventoryItemId
                              ? inventory.find((i) => i.id === editingItem.inventoryItemId)?.name
                              : "Select an item from store..."}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <div className="p-2 border-b">
                          <Input
                            placeholder="Search store inventory..."
                            value={inventorySearch}
                            onChange={(e) => setInventorySearch(e.target.value)}
                            className="h-8 text-xs"
                          />
                        </div>
                        <ScrollArea className="h-64">
                          <Accordion type="single" collapsible className="w-full">
                            {inventoryCategories.map((cat) => {
                              const items = inventory.filter(
                                (i) =>
                                  i.inventoryCategoryId === cat.id &&
                                  i.name.toLowerCase().includes(inventorySearch.toLowerCase())
                              );
                              if (items.length === 0) return null;
                              return (
                                <AccordionItem key={cat.id} value={cat.id}>
                                  <AccordionTrigger className="px-4 py-2 hover:no-underline text-xs">
                                    {cat.name}
                                  </AccordionTrigger>
                                  <AccordionContent>
                                    <div className="flex flex-col">
                                      {items.map((item) => (
                                        <Button
                                          key={item.id}
                                          variant="ghost"
                                          className="justify-start h-auto px-4 py-2 text-xs"
                                          onClick={() => {
                                            setEditingItem({
                                              ...editingItem,
                                              name: item.name,
                                              price: item.price,
                                              inventoryItemId: item.id,
                                            });
                                            setInventoryPopoverOpen(false);
                                          }}
                                        >
                                          <div className="flex items-center gap-2 text-left">
                                            <Check
                                              className={cn(
                                                "h-4 w-4",
                                                editingItem.inventoryItemId === item.id
                                                  ? "opacity-100"
                                                  : "opacity-0"
                                              )}
                                            />
                                            <div>
                                              <p className="font-medium">{item.name}</p>
                                              <p className="text-[11px] text-muted-foreground">
                                                {item.quantity} in store | {currency}
                                                {item.price.toFixed(2)}
                                              </p>
                                            </div>
                                          </div>
                                        </Button>
                                      ))}
                                    </div>
                                  </AccordionContent>
                                </AccordionItem>
                              );
                            })}
                          </Accordion>
                        </ScrollArea>
                      </PopoverContent>
                    </Popover>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label className="text-xs">Item Description</Label>
                    <Input
                      value={editingItem.name}
                      onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                      placeholder="e.g., Consumables or Petty Cash release"
                      className="text-xs h-9"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs">Quantity</Label>
                    <Input
                      type="number"
                      value={editingItem.quantity}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, quantity: Number(e.target.value) })
                      }
                      min={1}
                      className="text-xs h-9 font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs">Unit Value ({currency})</Label>
                    <Input
                      type="number"
                      value={editingItem.price}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, price: Number(e.target.value) })
                      }
                      step="0.01"
                      className="text-xs h-9 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveItem}>Confirm Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: REQUEST DETAILS PREVIEW MODAL                                     */}
      {/* ========================================================================= */}
      <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-primary" />
              Request Details: {previewRequest?.purchaseOrderNumber || `#${previewRequest?.id.substring(0, 7)}`}
            </DialogTitle>
            <DialogDescription>{previewRequest?.description}</DialogDescription>
          </DialogHeader>

          {previewRequest && (() => {
            const requesterUser = users.find((u) => u.id === previewRequest.requestedById);
            let requesterName = requesterUser?.name || "";
            if (!requesterName && previewRequest.requestedById) {
              requesterName = previewRequest.requestedById;
            }
            if (!requesterName) {
              const match = previewRequest.description?.match(/For\s+([A-Za-z\s]+?)(?:\s*\(|$)/i);
              if (match) requesterName = match[1].trim();
            }
            if (!requesterName) requesterName = "Nobody";

            const creatorUser = previewRequest.createdBy ? users.find((u) => u.id === previewRequest.createdBy)?.name : null;
            const isBehalf = Boolean(
              creatorUser &&
              previewRequest.createdBy &&
              previewRequest.createdBy !== previewRequest.requestedById &&
              creatorUser.toLowerCase() !== requesterName.toLowerCase()
            );

            const assignedNames = (previewRequest.assignedToIds || [])
              .map((id) => users.find((u) => u.id === id)?.name)
              .filter((n): n is string => Boolean(n));

            const approverUser = previewRequest.approvedById ? users.find((u) => u.id === previewRequest.approvedById) : null;
            let approverCleanName = approverUser?.name || null;
            if (!approverCleanName && previewRequest.approvals && previewRequest.approvals.length > 0) {
              const raw = previewRequest.approvals[previewRequest.approvals.length - 1].userName || "";
              approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
            }
            if (!approverCleanName) {
              const match = previewRequest.description?.match(/Approved by:\s*([A-Za-z\s]+?)(?:\s+via|\s*\(|$)/i);
              if (match) approverCleanName = match[1].trim();
            }

            const steps: string[] = [...assignedNames];
            if ((previewRequest.status === "Approved" || previewRequest.status === "Completed") && approverCleanName) {
              if (!steps.includes(approverCleanName)) {
                steps.push(`${approverCleanName} (Final Approver)`);
              } else {
                const idx = steps.indexOf(approverCleanName);
                steps[idx] = `${approverCleanName} (Approved)`;
              }
            } else if (steps.length === 0 && approverCleanName) {
              steps.push(approverCleanName);
            }
            const approvalFlowText = steps.length > 0 ? steps.join(" ➔ ") : "Nobody (Unassigned)";
            const finalApproverDisplay =
              approverCleanName ||
              (previewRequest.status === "Approved" || previewRequest.status === "Completed"
                ? "Authorized Manager"
                : "Pending Approval");

            const isForStockReq = isForStock(previewRequest);
            const isFromStockReq = isFromStock(previewRequest);

            const recipientName =
              previewRequest.receivedByName ||
              users.find((u) => u.id === previewRequest.receivedById)?.name ||
              (previewRequest.status === "Completed"
                ? isForStockReq
                  ? "Warehouse Storekeeper"
                  : requesterName !== "Nobody"
                  ? requesterName
                  : "Staff Member"
                : isForStockReq
                ? "Pending Warehouse Delivery"
                : "Pending Store Release");

            const receivedDateFormatted = previewRequest.receivedDate
              ? (() => {
                  try {
                    return format(new Date(previewRequest.receivedDate), "MMM d, yyyy h:mm a");
                  } catch {
                    return previewRequest.receivedDate;
                  }
                })()
              : null;

            const issuerName =
              previewRequest.issuedByName ||
              users.find((u) => u.id === previewRequest.issuedById)?.name ||
              (previewRequest.status === "Completed" ? "Warehouse Storekeeper" : "Pending Store Release");

            return (
              <div className="space-y-4 py-2">
                {/* Personnel & Workflow Responsibility Card */}
                <div className="p-3.5 bg-muted/40 rounded-lg border space-y-3 text-xs">
                  <div className="font-semibold text-foreground text-xs uppercase tracking-wider flex items-center gap-1.5 text-muted-foreground border-b pb-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-primary" />
                    Personnel & Fulfillment Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* 1. Who Requested */}
                    <div className="space-y-0.5">
                      <span className="text-muted-foreground block text-[11px] font-medium">Requested By / For</span>
                      <span className="font-semibold text-foreground block text-xs">{requesterName}</span>
                      {isBehalf && (
                        <span className="text-[10px] text-muted-foreground italic block">
                          On behalf by {creatorUser}
                        </span>
                      )}
                    </div>

                    {/* 2. Who Approved */}
                    <div className="space-y-0.5">
                      <span className="text-muted-foreground block text-[11px] font-medium">Approved By</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400 block text-xs">
                        {finalApproverDisplay}
                      </span>
                      {steps.length > 0 && steps.join(" ➔ ") !== finalApproverDisplay && (
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1 flex-wrap mt-0.5">
                          <span className="font-medium">Flow:</span> {approvalFlowText}
                        </span>
                      )}
                    </div>

                    {/* 3. Who Received / Issued */}
                    <div className="space-y-0.5">
                      <span className="text-muted-foreground block text-[11px] font-medium">
                        {isForStockReq ? "Received into Store By" : "Received By (Staff Recipient)"}
                      </span>
                      <span className="font-semibold text-blue-700 dark:text-blue-400 block text-xs">
                        {recipientName}
                      </span>
                      {receivedDateFormatted && (
                        <span className="text-[10px] text-muted-foreground block font-mono">
                          {receivedDateFormatted}
                        </span>
                      )}
                      {isFromStockReq && previewRequest.status === "Completed" && (
                        <span className="text-[10px] text-muted-foreground block">
                          Released by: {issuerName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Core Parameters Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-muted/40 rounded-lg text-xs">
                  <div>
                    <span className="text-muted-foreground block">Date</span>
                    <span className="font-semibold font-mono">
                      {format(new Date(previewRequest.date), "MMM d, yyyy")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Type</span>
                    <span className="font-semibold">
                      {isForStockReq
                        ? "For Stock (Restock)"
                        : isFromStockReq
                        ? "From Stock (Store)"
                        : "General Expense"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Total Cost</span>
                    <span className="font-semibold font-mono">
                      {isFromStockReq ? "—" : `${currency}${(previewRequest.totalCost ?? 0).toFixed(2)}`}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Status</span>
                    <Badge
                      variant={
                        previewRequest.status === "Completed"
                          ? "default"
                          : previewRequest.status === "Approved"
                          ? "secondary"
                          : "outline"
                      }
                      className={cn(
                        "text-[11px] font-medium",
                        previewRequest.status === "Completed" && "bg-emerald-600 text-white"
                      )}
                    >
                      {previewRequest.status}
                    </Badge>
                  </div>
                </div>

                {/* Itemized Breakdown Table */}
                <div>
                  <Label className="text-xs font-semibold mb-2 block">Itemized Breakdown:</Label>
                  <div className="border rounded-md overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40">
                          <TableHead className="text-xs">Item</TableHead>
                          <TableHead className="text-center text-xs">
                            {isForStockReq || isFromStockReq ? "Qty Requested" : "Quantity"}
                          </TableHead>
                          {isForStockReq && (
                            <TableHead className="text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              Qty Stocked In
                            </TableHead>
                          )}
                          {isFromStockReq && (
                            <TableHead className="text-center text-xs font-semibold text-blue-700 dark:text-blue-400">
                              Qty Issued
                            </TableHead>
                          )}
                          {isFromStockReq ? (
                            <>
                              <TableHead className="text-center text-xs">Fulfillment Status</TableHead>
                              <TableHead className="text-right text-xs">Cost</TableHead>
                            </>
                          ) : (
                            <>
                              <TableHead className="text-right text-xs">Unit Price</TableHead>
                              <TableHead className="text-right text-xs">Total</TableHead>
                            </>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(previewRequest.items || []).map((i) => {
                          const isStockedIn = Boolean(previewRequest.isMovedToInventory || previewRequest.status === "Completed");
                          const qtyStockedIn = isStockedIn ? (i.inspectedQuantity ?? i.utilizedQuantity ?? i.quantity) : 0;
                          const isIssued = previewRequest.status === "Completed" || i.utilizedQuantity !== undefined;
                          const qtyIssued = i.utilizedQuantity !== undefined ? i.utilizedQuantity : (previewRequest.status === "Completed" ? i.quantity : 0);

                          return (
                            <TableRow key={i.id}>
                              <TableCell className="text-xs font-medium">{i.name}</TableCell>
                              <TableCell className="text-center text-xs font-mono font-medium">{i.quantity}</TableCell>
                              {isForStockReq && (
                                <TableCell className="text-center text-xs font-mono">
                                  {isStockedIn ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                      {qtyStockedIn}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground text-xs font-medium">0 (Pending Intake)</span>
                                  )}
                                </TableCell>
                              )}
                              {isFromStockReq && (
                                <TableCell className="text-center text-xs font-mono">
                                  {isIssued && qtyIssued > 0 ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                      {qtyIssued}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground text-xs font-medium">0 (Pending Release)</span>
                                  )}
                                </TableCell>
                              )}
                              {isFromStockReq ? (
                                <>
                                  <TableCell className="text-center text-xs">
                                    <Badge
                                      variant={previewRequest.status === "Completed" ? "default" : previewRequest.status === "Approved" ? "secondary" : "outline"}
                                      className={cn("text-[10px] font-medium", previewRequest.status === "Completed" && "bg-emerald-600 text-white")}
                                    >
                                      {previewRequest.status === "Completed" ? "Fully Issued" : previewRequest.status === "Approved" ? "Awaiting Release" : "Pending"}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono text-muted-foreground">
                                    — (No Cost)
                                  </TableCell>
                                </>
                              ) : (
                                <>
                                  <TableCell className="text-right text-xs font-mono">
                                    {currency}{i.price.toFixed(2)}
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono font-semibold">
                                    {currency}{(i.quantity * i.price).toFixed(2)}
                                  </TableCell>
                                </>
                              )}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            );
          })()}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* PERSISTENT MODALS (Initial Stock-In & Issue, Monthly Usage Audit)          */}
      {/* ========================================================================= */}
      <StockInAndIssueDialog
        isOpen={isStockInAndIssueOpen}
        onClose={() => setIsStockInAndIssueOpen(false)}
      />

      <MonthlyStockUsageAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
      />
    </div>
  );
}
