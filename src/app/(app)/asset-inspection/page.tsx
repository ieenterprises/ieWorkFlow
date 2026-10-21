"use client";

import { useState, useMemo } from "react";
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Request, AssetReport, RequestItem, Payment, PaymentStatus, DocumentReference } from "@/lib/types";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getAssetColumns, getReportColumns, type AssetRow, type ReportRow } from "./columns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  PlusCircle,
  ChevronsUpDown,
  Check,
  RefreshCw,
  Edit,
  XCircle,
  CheckCircle,
  Clock,
  UserCheck,
  UploadCloud,
  Paperclip,
  ShoppingCart,
  Store,
  ClipboardCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { collection, addDoc, doc, updateDoc, writeBatch, getDocs, query, where, deleteDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { canUserViewFinancials, isUserAdmin } from "@/lib/merge-utils";
import { hasActionPermission } from "@/lib/permissions";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

const EMPTY_REQUISITION: Partial<Request> = {
  purchaseOrderNumber: "",
  requestAssociation: "NON_CURRENT_ASSET",
  jobOrderId: "",
  requestedById: "",
  assignedToIds: [],
  vendorName: "",
  vendorId: "",
  vendorAddress: "",
  date: new Date().toISOString(),
  status: "Pending",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
  isStockRequisition: false,
};

export default function AssetInspectionPage() {
  const {
    requests,
    expenseCategories,
    currency,
    loggedInUser,
    assetReports,
    addAssetReport,
    users,
    addExpenseCategory,
    deleteAssetReport,
    addReminder,
    suppliers,
    addSupplier,
    inventory,
    inventoryCategories,
    paymentTypes,
    jobOrders,
    assetInspectionNotificationCount,
    deleteRequest,
  } = useSettings();
  const { toast } = useToast();

  // Requisition Dialog State
  const [isAssetDialogOpen, setIsAssetDialogOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Partial<Request>>(EMPTY_REQUISITION);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  const [approvalMode, setApprovalMode] = useState<"ALREADY_APPROVED" | "PENDING_APPROVAL">("ALREADY_APPROVED");
  const [approvedById, setApprovedById] = useState<string>("");

  // Popover States for Requisition
  const [jobOrderPopover, setJobOrderPopover] = useState(false);
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [assignToPopoverOpen, setAssignToPopoverOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");

  // Item Dialog & POS State
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const [itemTotalPrice, setItemTotalPrice] = useState<number>(0);
  const [isManualItem, setIsManualItem] = useState<boolean>(true);
  const [inventoryPopover, setInventoryPopover] = useState(false);
  const [isInventoryPosOpen, setIsInventoryPosOpen] = useState(false);

  // Document Upload Dialog
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);

  // Situation Reports State
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);
  const [reportContent, setReportContent] = useState("");
  const [assetPopoverOpen, setAssetPopoverOpen] = useState(false);
  const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
  const [activeAssetId, setActiveAssetId] = useState<string | null>(null);

  // Permissions & Financial Visibility
  const isAdmin = isUserAdmin(loggedInUser);
  const canViewFinancials = canUserViewFinancials(loggedInUser);
  const canApproveRequisitions = hasActionPermission(loggedInUser, "APPROVE_PURCHASE_ORDERS_REQUISITIONS") || isAdmin;
  const canBulkDelete = loggedInUser?.permissions.includes("BULK_DELETE_RECORDS");

  // Assets Register Data (Filtered for Non-Current Assets on Balance Sheet)
  const assets = useMemo<AssetRow[]>(() => {
    return requests
      .filter((req) => {
        if (req.requestAssociation === "NON_CURRENT_ASSET" || req.expenditureType === "CAPEX") return true;
        if (req.expenseCategoryId === "MANUAL_ASSET") return true;
        const category = expenseCategories.find((c) => c.id === req.expenseCategoryId);
        return category?.type === "Non-Current Asset (for Balance Sheet)";
      })
      .map((req) => ({
        id: req.id,
        name: req.description || (req.items?.[0]?.name ? `${req.items[0].name}${req.items.length > 1 ? ` (+${req.items.length - 1} items)` : ""}` : "Unnamed Asset"),
        purchaseDate: req.date,
        cost: req.totalCost || 0,
        category: req.expenseCategoryName || "Non-Current Assets",
        isExcludedFromRequisitions: Boolean(req.excludeFromRequisitions),
        rawRequest: req,
      }));
  }, [requests, expenseCategories]);

  // Situation Reports Data (Shows all by default, or filtered if an asset is selected)
  const displayedSituationReports = useMemo<ReportRow[]>(() => {
    const list = activeAssetId
      ? assetReports.filter((r) => r.assetIds.includes(activeAssetId))
      : assetReports;
    return list
      .map((r) => ({
        ...r,
        reportedByName: users.find((u) => u.id === r.reportedBy)?.name || "N/A",
        requestedByName: users.find((u) => u.id === r.requestedBy)?.name || "N/A",
        assignedToNames: r.assignedToIds?.map((id) => users.find((u) => u.id === id)?.name).filter(Boolean).join(", ") || "N/A",
        isRequestCreated: Boolean((r as any).isRequestCreated || (r as any).requestId),
        requestId: (r as any).requestId || undefined,
        purchaseOrderNumber: (r as any).purchaseOrderNumber || undefined,
      }))
      .sort((a, b) => new Date(b.requestDate).getTime() - new Date(a.requestDate).getTime());
  }, [assetReports, activeAssetId, users]);

  const pendingReportsCount = useMemo(() => {
    return assetReports.filter((r) => r.status === "Submitted" || r.status === "Pending").length;
  }, [assetReports]);

  // Handler to open the standard Requisition Form
  const handleOpenAssetDialog = () => {
    const nextNum = generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });

    setEditingRequisition({
      ...EMPTY_REQUISITION,
      purchaseOrderNumber: nextNum,
      requestAssociation: "NON_CURRENT_ASSET",
      requestedById: loggedInUser?.id || "",
      date: new Date().toISOString(),
      items: [],
      payments: [],
      requestDocuments: [],
      description: "",
      totalCost: 0,
    });
    setIsDirectAmount(false);
    setApprovalMode("ALREADY_APPROVED");
    setApprovedById(loggedInUser?.id || "");
    setIsAssetDialogOpen(true);
  };

  const handleGeneratePurchaseNumber = () => {
    const nextNum = generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });
    setEditingRequisition((prev) => ({ ...prev, purchaseOrderNumber: nextNum }));
  };

  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find((s) => s.id === vendorId);
    if (vendor) {
      setEditingRequisition((prev) => ({
        ...prev,
        vendorName: vendor.name,
        vendorId: vendor.id,
        vendorAddress: vendor.address || prev.vendorAddress || "",
      }));
    }
    setVendorPopoverOpen(false);
  };

  const handleCreateNewVendor = async (name: string) => {
    if (!name.trim()) return;
    try {
      const newSupplierData = {
        name: name.trim(),
        email: "",
        phone: "",
        address: "",
        contactPerson: "",
        created_at: new Date().toISOString(),
      };
      await addSupplier(newSupplierData);
      toast({ title: "Supplier Created", description: `"${name}" has been added to your client base.` });
      setEditingRequisition((prev) => ({ ...prev, vendorName: name.trim() }));
      setVendorPopoverOpen(false);
      setNewVendorName("");
    } catch (error: any) {
      console.error("Error creating supplier:", error);
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };

  // Item Management Handlers
  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { id: uid(), name: "", quantity: 1, price: 0, inventoryItemId: null };
    setEditingItem(newItem);
    setItemTotalPrice((newItem.price || 0) * (newItem.quantity || 1));
    setIsManualItem(!item?.inventoryItemId);
    setIsItemDialogOpen(true);
  };

  const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPrice = parseFloat(e.target.value) || 0;
    if (editingItem) {
      setEditingItem((prev) => ({ ...prev!, price: newPrice }));
      setItemTotalPrice(newPrice * (editingItem.quantity || 1));
    }
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuantity = parseInt(e.target.value, 10) || 0;
    if (editingItem) {
      setEditingItem((prev) => ({ ...prev!, quantity: newQuantity }));
      setItemTotalPrice(newQuantity * (editingItem.price || 0));
    }
  };

  const handleTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTotal = parseFloat(e.target.value) || 0;
    setItemTotalPrice(newTotal);
    if (editingItem?.quantity && editingItem.quantity > 0) {
      const newPrice = newTotal / editingItem.quantity;
      setEditingItem((prev) => ({ ...prev!, price: parseFloat(newPrice.toFixed(2)) }));
    }
  };

  const handleSaveItem = () => {
    if (!editingItem) return;
    if (!editingItem.name.trim()) {
      toast({ title: "Item Name Required", description: "Please enter or select an item name.", variant: "destructive" });
      return;
    }
    let updatedItems = [...(editingRequisition.items || [])];
    const existingIndex = updatedItems.findIndex((i) => i.id === editingItem.id);
    if (existingIndex > -1) {
      updatedItems[existingIndex] = editingItem;
    } else {
      updatedItems.push(editingItem);
    }
    const isFromStock = editingRequisition.requestAssociation === "FROM_STOCK";
    const newTotal = isFromStock ? 0 : updatedItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
    setEditingRequisition((prev) => ({
      ...prev,
      items: updatedItems,
      totalCost: newTotal,
      description: prev.description ? prev.description : editingItem.name,
    }));
    setIsItemDialogOpen(false);
    setEditingItem(null);
  };

  const handleDeleteItem = (itemId: string) => {
    const updated = (editingRequisition.items || []).filter((i) => i.id !== itemId);
    const isFromStock = editingRequisition.requestAssociation === "FROM_STOCK";
    const newTotal = isFromStock ? 0 : updated.reduce((sum, it) => sum + it.price * it.quantity, 0);
    setEditingRequisition((prev) => ({
      ...prev,
      items: updated,
      totalCost: newTotal,
    }));
  };

  const handleSetManualItem = (manual: boolean) => {
    setIsManualItem(manual);
    if (!manual) {
      setIsInventoryPosOpen(true);
    }
    if (manual && editingItem) {
      setEditingItem((prev) => ({
        ...prev!,
        name: "",
        price: 0,
        inventoryItemId: null,
      }));
      setItemTotalPrice(0);
    }
  };

  const handleConfirmPosPicks = (picks: SelectedInventoryPick[]) => {
    if (!editingRequisition) return;
    const isFromStock = editingRequisition.requestAssociation === "FROM_STOCK";
    const existing = editingRequisition.items || [];

    const newItems: RequestItem[] = picks.map((p) => ({
      id: uid(),
      name: p.name,
      quantity: p.quantity,
      price: isFromStock ? 0 : (p.price || 0),
      inventoryItemId: p.inventoryItemId,
    }));

    if (isItemDialogOpen && editingItem) {
      const filtered = existing.filter((i) => i.id !== editingItem.id);
      const combined = [...filtered, ...newItems];
      const newTotal = isFromStock ? 0 : combined.reduce((sum, it) => sum + it.price * it.quantity, 0);
      setEditingRequisition((prev) => ({
        ...prev,
        items: combined,
        totalCost: newTotal,
        description: prev.description ? prev.description : combined[0]?.name || "",
      }));
      setIsItemDialogOpen(false);
      setEditingItem(null);
    } else {
      const merged = [...existing];
      newItems.forEach((newItem) => {
        const idx = merged.findIndex((m) => m.inventoryItemId && m.inventoryItemId === newItem.inventoryItemId);
        if (idx > -1) {
          merged[idx] = {
            ...merged[idx],
            quantity: merged[idx].quantity + newItem.quantity,
            price: isFromStock ? 0 : (newItem.price || merged[idx].price || 0),
          };
        } else {
          merged.push(newItem);
        }
      });
      const newTotal = isFromStock ? 0 : merged.reduce((sum, it) => sum + it.price * it.quantity, 0);
      setEditingRequisition((prev) => ({
        ...prev,
        items: merged,
        totalCost: newTotal,
        description: prev.description ? prev.description : merged[0]?.name || "",
      }));
    }

    setIsInventoryPosOpen(false);
    toast({
      title: isFromStock ? "Inventory Stock Selected" : "Stock Items Added",
      description: `Added ${picks.length} item(s) to requisition.`,
    });
  };

  // Payment Management Handlers
  const handleAddPayment = () => {
    const newPayments = [
      ...(editingRequisition.payments || []),
      { id: uid(), amount: 0, date: new Date().toISOString(), method: paymentTypes[0]?.name || "Cash" },
    ];
    setEditingRequisition((prev) => ({ ...prev, payments: newPayments }));
  };

  const handleRemovePayment = (paymentId: string) => {
    const updated = (editingRequisition.payments || []).filter((p) => p.id !== paymentId);
    setEditingRequisition((prev) => ({ ...prev, payments: updated }));
  };

  const handlePaymentChange = (paymentId: string, field: "date" | "amount" | "method", value: any) => {
    const updated = (editingRequisition.payments || []).map((p) => {
      if (p.id === paymentId) {
        return { ...p, [field]: value };
      }
      return p;
    });
    setEditingRequisition((prev) => ({ ...prev, payments: updated }));
  };

  // Supporting Document Upload Completion Handler
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
    setEditingRequisition((prev) => ({
      ...prev,
      requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths],
    }));
  };

  // Save Handler: Behind-the-scenes accounting and inventory sync
  const handleSaveAssetRequisition = async () => {
    if (!loggedInUser?.businessId) {
      toast({ title: "Authentication Error", description: "You must be logged in to perform this action.", variant: "destructive" });
      return;
    }

    const description = editingRequisition.description?.trim();
    const items = editingRequisition.items || [];
    const isFromStock = editingRequisition.requestAssociation === "FROM_STOCK";
    const isForStock = editingRequisition.requestAssociation === "FOR_STOCK" || Boolean(editingRequisition.isPurchaseForStock);

    const finalTotalCost = isFromStock
      ? 0
      : isDirectAmount
      ? Number(editingRequisition.totalCost) || 0
      : items.reduce((acc, it) => acc + it.price * it.quantity, 0);

    if (!description && items.length === 0) {
      toast({
        title: "Description Required",
        description: "Please enter a description or add at least one item.",
        variant: "destructive",
      });
      return;
    }

    if (!isFromStock && finalTotalCost <= 0) {
      toast({
        title: "Cost Required",
        description: "Please provide a valid total amount for this requisition.",
        variant: "destructive",
      });
      return;
    }

    const isAlreadyApproved = approvalMode === "ALREADY_APPROVED";
    const finalApprovedById = isAlreadyApproved ? approvedById || loggedInUser.id : null;
    const approverUser = finalApprovedById ? users.find((u) => u.id === finalApprovedById) : null;

    // 1. Behind the scenes: Resolve or auto-create Non-Current Asset Expense Category for Balance Sheet
    let assetExpenseCategory = expenseCategories.find((c) => c.type === "Non-Current Asset (for Balance Sheet)");
    if (!assetExpenseCategory) {
      const q = query(
        collection(db, "expense_categories"),
        where("businessId", "==", loggedInUser.businessId),
        where("type", "==", "Non-Current Asset (for Balance Sheet)")
      );
      const querySnapshot = await getDocs(q);
      if (querySnapshot.empty) {
        try {
          const newCatRef = await addExpenseCategory({
            name: "Non-Current Assets",
            type: "Non-Current Asset (for Balance Sheet)",
          });
          assetExpenseCategory = {
            id: newCatRef.id,
            name: "Non-Current Assets",
            type: "Non-Current Asset (for Balance Sheet)",
            businessId: loggedInUser.businessId,
          };
        } catch (e: any) {
          console.error("Application error:", e);
        }
      } else {
        assetExpenseCategory = { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } as any;
      }
    }

    if (!assetExpenseCategory) {
      assetExpenseCategory = {
        id: "NON_CURRENT_ASSET_DEFAULT",
        name: "Non-Current Assets",
        type: "Non-Current Asset (for Balance Sheet)",
        businessId: loggedInUser.businessId,
      };
    }

    // 2. Prepare Final Items Array
    let finalItems: RequestItem[] = [];
    if (isDirectAmount || items.length === 0) {
      finalItems = [
        {
          id: uid(),
          name: description || "Requisition Item",
          quantity: 1,
          price: finalTotalCost,
          inventoryItemId: null,
        },
      ];
    } else {
      finalItems = items;
    }

    const poNumber =
      editingRequisition.purchaseOrderNumber?.trim() ||
      generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });

    try {
      // 3. Behind the scenes: Automatically sync new asset to the Fixed Assets (Non-Current Assets) section of Inventory
      let isMoved = false;
      if (!isFromStock) {
        let nonCurrentInvCat = inventoryCategories.find(
          (c) =>
            c.name.trim().toLowerCase() === "non-current assets" ||
            c.name.trim().toLowerCase() === "fixed assets"
        );

        let inventoryCategoryIdToUse = nonCurrentInvCat?.id;

        if (!inventoryCategoryIdToUse) {
          const invCatQuery = query(
            collection(db, "inventory_categories"),
            where("businessId", "==", loggedInUser.businessId),
            where("name", "==", "Non-Current Assets")
          );
          const invCatSnap = await getDocs(invCatQuery);
          if (!invCatSnap.empty) {
            inventoryCategoryIdToUse = invCatSnap.docs[0].id;
          } else {
            const newInvCatRef = await addDoc(collection(db, "inventory_categories"), {
              name: "Non-Current Assets",
              businessId: loggedInUser.businessId,
            });
            inventoryCategoryIdToUse = newInvCatRef.id;
          }
        }

        // Add or increment each item in the inventory collection as a Non-Current Asset
        for (const it of finalItems) {
          const qtyToAdd = Math.max(1, it.quantity || 1);
          const existingInv = inventory.find(
            (inv) =>
              inv.name.trim().toLowerCase() === it.name.trim().toLowerCase() &&
              (inv.inventoryCategoryId === inventoryCategoryIdToUse || Boolean(inv.isNonCurrentAsset))
          );

          if (existingInv) {
            await updateDoc(doc(db, "inventory", existingInv.id), {
              quantity: (existingInv.quantity || 0) + qtyToAdd,
              price: it.price || existingInv.price,
              isNonCurrentAsset: true,
              inventoryCategoryId: inventoryCategoryIdToUse,
            });
          } else {
            await addDoc(collection(db, "inventory"), {
              name: it.name,
              quantity: qtyToAdd,
              price: it.price || 0,
              inventoryCategoryId: inventoryCategoryIdToUse,
              businessId: loggedInUser.businessId,
              createdAt: new Date().toISOString(),
              isNonCurrentAsset: true,
              imageUrl: null,
              invoicePath: editingRequisition.requestDocuments?.[0]
                ? typeof editingRequisition.requestDocuments[0] === "string"
                  ? editingRequisition.requestDocuments[0]
                  : editingRequisition.requestDocuments[0].path
                : null,
            });
          }
        }
        isMoved = true;
      }

      const effectiveAssoc = editingRequisition.requestAssociation || "NON_CURRENT_ASSET";
      const isBalanceSheetAsset = effectiveAssoc === "NON_CURRENT_ASSET" || effectiveAssoc === "FOR_STOCK";
      const requisitionData: Record<string, any> = {
        purchaseOrderNumber: poNumber,
        requestAssociation: effectiveAssoc,
        expenseCategoryId: assetExpenseCategory.id,
        expenseCategoryName: assetExpenseCategory.name,
        expenditureType: "CAPEX",
        description: description || finalItems[0]?.name || "Requisition Item",
        totalCost: isFromStock ? 0 : finalTotalCost,
        items: finalItems,
        date: editingRequisition.date || new Date().toISOString(),
        requestedById: (editingRequisition.requestedById && editingRequisition.requestedById !== "NONE") ? editingRequisition.requestedById : loggedInUser.id,
        createdBy: loggedInUser.id,
        assignedToIds: (editingRequisition.assignedToIds || []).filter((id) => id && id !== "NONE"),
        vendorName: isFromStock ? "—" : (editingRequisition.vendorName || ""),
        vendorId: isFromStock ? "" : (editingRequisition.vendorId || ""),
        vendorAddress: isFromStock ? "" : (editingRequisition.vendorAddress || ""),
        jobOrderId: isBalanceSheetAsset ? "" : (editingRequisition.jobOrderId || ""),
        paymentStatus: isFromStock ? ("—" as any) : (editingRequisition.paymentStatus || "Unpaid"),
        payments: isFromStock ? [] : (editingRequisition.payments || []),
        requestDocuments: editingRequisition.requestDocuments || [],
        status: isAlreadyApproved ? "Approved" : "Pending",
        approvedById: isAlreadyApproved ? finalApprovedById : null,
        approvals:
          isAlreadyApproved && finalApprovedById
            ? [
                {
                  userId: finalApprovedById,
                  userName: isFromStock ? `${approverUser?.name || "Admin"} (Stock Request Approval)` : `${approverUser?.name || "Admin"} (Verbal Request)`,
                  date: new Date().toISOString(),
                },
              ]
            : [],
        isPurchaseForStock: isForStock,
        isMovedToInventory: isMoved,
        isStockRequisition: isFromStock,
        businessId: loggedInUser.businessId,
        createdAt: new Date().toISOString(),
      };

      // Filter out undefined values
      const cleanRequisitionData: Record<string, any> = {};
      for (const [k, v] of Object.entries(requisitionData)) {
        if (v !== undefined) cleanRequisitionData[k] = v;
      }

      await addDoc(collection(db, "requests"), cleanRequisitionData);

      toast({
        title: "Requisition Created",
        description: `Requisition "${cleanRequisitionData.description}" (${poNumber}) successfully saved.`,
      });

      setIsAssetDialogOpen(false);
      setEditingRequisition(EMPTY_REQUISITION);
    } catch (error: any) {
      console.error("Error saving requisition:", error);
      toast({ title: "Error Saving Requisition", description: error.message, variant: "destructive" });
    }
  };

  // Situation Reports Actions
  const handleOpenReportDialog = () => {
    setSelectedAssetIds(activeAssetId ? [activeAssetId] : (assets.length > 0 ? [assets[0].id] : []));
    setAssignedToIds([]);
    setReportContent("");
    setIsReportDialogOpen(true);
  };

  const handleToggleAssetSelection = (assetId: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(assetId) ? prev.filter((id) => id !== assetId) : [...prev, assetId]
    );
  };

  const handleToggleAssigneeSelection = (userId: string) => {
    setAssignedToIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleReportAction = async (action: "submit" | "request") => {
    if (selectedAssetIds.length === 0 || !reportContent.trim() || !loggedInUser) {
      toast({ variant: "destructive", title: "Missing Information", description: "Please select an asset and provide report details." });
      return;
    }
    if (assignedToIds.length === 0) {
      toast({ variant: "destructive", title: "No Assignee", description: "Please select who to request a report from or submit the report to." });
      return;
    }

    const selectedAssets = assets.filter((a) => selectedAssetIds.includes(a.id));

    const reportData: Omit<AssetReport, "id" | "businessId"> = {
      assetIds: selectedAssetIds,
      assetNames: selectedAssets.map((a) => a.name),
      report: reportContent,
      requestDate: new Date().toISOString(),
      status: action === "submit" ? "Submitted" : "Pending",
      ...(action === "submit" && {
        reportedBy: loggedInUser.id,
        submissionDate: new Date().toISOString(),
        requestedBy: assignedToIds[0],
      }),
      ...(action === "request" && {
        requestedBy: loggedInUser.id,
        assignedToIds: assignedToIds,
      }),
    };

    try {
      const newReport = await addAssetReport(reportData);

      if (newReport) {
        const recipientIds = action === "request" ? assignedToIds : [assignedToIds[0]];
        const messageAction = action === "request" ? "requested" : "submitted";
        for (const assigneeId of recipientIds) {
          await addReminder({
            assignedTo: assigneeId,
            message: `Report ${messageAction} by ${loggedInUser.name} for: ${reportData.assetNames.join(", ")}.`,
            dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            status: "Pending",
            createdBy: loggedInUser.id,
            relatedRequestId: newReport.id,
            createdAt: new Date().toISOString(),
          });
        }
      }

      toast({ title: `Report ${action === "submit" ? "Submitted" : "Requested"}` });
      setIsReportDialogOpen(false);
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error", description: `Could not save report: ${error.message}`, variant: "destructive" });
    }
  };

  const handleDeleteAsset = async (assetId: string) => {
    try {
      if (deleteRequest) {
        await deleteRequest(assetId);
      } else {
        await deleteDoc(doc(db, "requests", assetId));
      }
      toast({ title: "Asset Deleted", description: "Asset removed from register.", variant: "destructive" });
    } catch (error: any) {
      console.error("Error deleting asset:", error);
      toast({ title: "Error Deleting Asset", description: error.message, variant: "destructive" });
    }
  };

  const handleToggleCaptureAsset = async (asset: AssetRow) => {
    try {
      const willExclude = !asset.isExcludedFromRequisitions;
      await updateDoc(doc(db, "requests", asset.id), {
        excludeFromRequisitions: willExclude,
      });
      toast({
        title: willExclude ? "Asset Removed from Requests / Requisition" : "Asset Added to Requests / Requisition",
        description: willExclude
          ? "Asset is now kept in Asset Register only and excluded from Requisitions."
          : "Asset is now captured and visible in Requests and Requisitions.",
      });
    } catch (error: any) {
      console.error("Error toggling asset requisition capture:", error);
      toast({ title: "Error Updating Asset", description: error.message, variant: "destructive" });
    }
  };

  const handleToggleReportAsRequest = async (report: ReportRow) => {
    try {
      const hasRequest = Boolean(report.requestId || report.isRequestCreated);
      if (hasRequest) {
        // Remove from Requests / Requisition
        if (report.requestId) {
          try {
            if (deleteRequest) {
              await deleteRequest(report.requestId);
            } else {
              await deleteDoc(doc(db, "requests", report.requestId));
            }
          } catch (delErr) {
            console.error("Error deleting associated request doc:", delErr);
          }
        }
        await updateDoc(doc(db, "asset_reports", report.id), {
          isRequestCreated: false,
          requestId: null,
          purchaseOrderNumber: null,
        });
        toast({
          title: "Removed from Request / Requisition",
          description: "The request created for this situation report has been removed.",
        });
      } else {
        // Turn report into a Request / Requisition
        const nextPoNumber = generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });
        const newReqRef = doc(collection(db, "requests"));
        const newRequestId = newReqRef.id;

        const assetTitles = report.assetNames && report.assetNames.length > 0 ? report.assetNames.join(", ") : "Asset";
        const newRequestData: Record<string, any> = {
          id: newRequestId,
          purchaseOrderNumber: nextPoNumber,
          requestAssociation: "GENERAL_EXPENSE",
          jobOrderId: "GENERAL_EXPENSE",
          requestedById: (report.requestedBy && report.requestedBy !== "NONE") ? report.requestedBy : loggedInUser?.id || "",
          requesterName: report.requestedByName || loggedInUser?.name || "System",
          createdBy: loggedInUser?.id || "System",
          assignedToIds: report.assignedToIds || [],
          vendorName: "—",
          vendorId: "",
          vendorAddress: "",
          date: new Date().toISOString(),
          status: "Pending",
          paymentStatus: "Unpaid",
          payments: [],
          totalCost: 0,
          description: `[Asset Situation Report] ${assetTitles}: ${report.report}`,
          items: [
            {
              id: uid(),
              name: `Action/Repair for ${assetTitles}: ${report.report}`,
              quantity: 1,
              price: 0,
              inventoryItemId: null,
            },
          ],
          businessId: loggedInUser?.businessId || "",
          situationReportId: report.id,
          assetIds: report.assetIds || [],
          assetNames: report.assetNames || [],
          createdAt: new Date().toISOString(),
          excludeFromRequisitions: false,
        };

        await setDoc(newReqRef, newRequestData);

        await updateDoc(doc(db, "asset_reports", report.id), {
          isRequestCreated: true,
          requestId: newRequestId,
          purchaseOrderNumber: nextPoNumber,
        });

        toast({
          title: "Request Created",
          description: `Situation report successfully turned into request (PO: ${nextPoNumber}).`,
        });
      }
    } catch (error: any) {
      console.error("Error converting report to request:", error);
      toast({ title: "Error Processing Report", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      const rep = assetReports.find((r) => r.id === reportId);
      if (rep && (rep as any).requestId) {
        try {
          if (deleteRequest) {
            await deleteRequest((rep as any).requestId);
          } else {
            await deleteDoc(doc(db, "requests", (rep as any).requestId));
          }
        } catch {}
      }
      await deleteAssetReport(reportId);
      toast({ title: "Report Deleted", variant: "destructive" });
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error Deleting Report", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDeleteReports = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach((id) => {
      const rep = assetReports.find((r) => r.id === id);
      if (rep && (rep as any).requestId) {
        batch.delete(doc(db, "requests", (rep as any).requestId));
      }
      batch.delete(doc(db, "asset_reports", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} report(s) deleted`, variant: "destructive" });
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ title: "Error deleting reports", description: error.message, variant: "destructive" });
    }
  };

  const assetColumns = useMemo(
    () => getAssetColumns(currency, handleDeleteAsset, handleToggleCaptureAsset),
    [currency, handleDeleteAsset, handleToggleCaptureAsset]
  );
  const reportColumns = useMemo(
    () => getReportColumns(handleDeleteReport, handleToggleReportAsRequest),
    [handleDeleteReport, handleToggleReportAsRequest]
  );

  const handleRowClick = (row: any) => {
    setActiveAssetId(row.original.id);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Asset Inspection & Reporting"
        description="Manage, inspect, and file situation reports on company non-current assets."
      >
        {assetInspectionNotificationCount > 0 && (
          <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Situation reports pending inspection or review">
            <ClipboardCheck className="h-3.5 w-3.5 text-amber-600 animate-pulse" />
            <span>{assetInspectionNotificationCount} Pending Reports</span>
          </Badge>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-8">
        <Card>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>Asset Register</CardTitle>
                <CardDescription>All non-current assets owned by the business.</CardDescription>
              </div>
              <Button onClick={handleOpenAssetDialog}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Asset
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <DataTable columns={assetColumns} data={assets} onRowClick={handleRowClick}>
              <DataTableToolbar filterColumn="name" />
            </DataTable>
            <p className="text-xs text-muted-foreground mt-2">Click on a row to select an asset and view its situation reports.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>Situation Reports</CardTitle>
                  {pendingReportsCount > 0 && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-semibold text-xs animate-pulse">
                      {pendingReportsCount} Pending
                    </Badge>
                  )}
                </div>
                <CardDescription className="mt-1">
                  {activeAssetId ? (
                    <span className="flex items-center gap-2 flex-wrap">
                      <span>Reports filtered for: <strong className="text-foreground">{assets.find((a) => a.id === activeAssetId)?.name || "Selected Asset"}</strong></span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-xs text-primary underline hover:no-underline"
                        onClick={() => setActiveAssetId(null)}
                      >
                        Show All Reports ({assetReports.length})
                      </Button>
                    </span>
                  ) : (
                    `All situation reports across registered assets (${assetReports.length} total). Click an asset row above to filter.`
                  )}
                </CardDescription>
              </div>
              <Button onClick={handleOpenReportDialog} className="shrink-0 gap-1.5 font-semibold">
                <PlusCircle className="mr-2 h-4 w-4" /> New Report
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <DataTable columns={reportColumns} data={displayedSituationReports}>
              <DataTableToolbar filterColumn="report" onDelete={canBulkDelete ? handleBulkDeleteReports : undefined} />
            </DataTable>
          </CardContent>
        </Card>
      </div>

      {/* Standard Requisition Form Dialog */}
      <Dialog open={isAssetDialogOpen} onOpenChange={setIsAssetDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col">
          <DialogHeader className="shrink-0">
            <DialogTitle>{editingRequisition?.id ? "Edit Requisition" : "Create New Requisition"}</DialogTitle>
            <DialogDescription>Create a requisition for items or services.</DialogDescription>
          </DialogHeader>

          {editingRequisition && (
            <div className="flex-1 overflow-y-auto pr-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
                {/* Left Column: Requisition Details */}
                <div className="space-y-4">
                  {/* Purchase No. */}
                  <div className="space-y-2">
                    <Label htmlFor="purchaseOrderNumber">Purchase No.</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="purchaseOrderNumber"
                        value={editingRequisition.purchaseOrderNumber || ""}
                        onChange={(e) => setEditingRequisition((prev) => ({ ...prev, purchaseOrderNumber: e.target.value }))}
                      />
                      <Button type="button" variant="outline" size="icon" onClick={handleGeneratePurchaseNumber} title="Regenerate PO Number">
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Date */}
                  <div className="space-y-2">
                    <Label htmlFor="asset-req-date">Date</Label>
                    <Input
                      id="asset-req-date"
                      type="date"
                      value={editingRequisition.date ? (() => {
                        try {
                          return format(new Date(editingRequisition.date), 'yyyy-MM-dd');
                        } catch {
                          return '';
                        }
                      })() : ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        const [y, m, d] = val.split('-').map(Number);
                        const existingDate = editingRequisition.date ? new Date(editingRequisition.date) : new Date();
                        existingDate.setFullYear(y, m - 1, d);
                        setEditingRequisition(prev => ({ ...prev, date: existingDate.toISOString() }));
                      }}
                    />
                  </div>

                  {/* Request Association */}
                  <div className="space-y-2">
                    <Label htmlFor="request-association">Request Association</Label>
                    <Select
                      value={
                        editingRequisition.requestAssociation ||
                        (editingRequisition.jobOrderId === "FROM_STOCK"
                          ? "FROM_STOCK"
                          : editingRequisition.jobOrderId === "FOR_STOCK"
                          ? "FOR_STOCK"
                          : "NON_CURRENT_ASSET")
                      }
                      onValueChange={(value) => {
                        const isBalanceSheetAsset = value === "NON_CURRENT_ASSET" || value === "FOR_STOCK";
                        setEditingRequisition((prev) => ({
                          ...prev,
                          requestAssociation: value,
                          jobOrderId: isBalanceSheetAsset ? "" : (prev.jobOrderId || ""),
                          isStockRequisition: value === "FROM_STOCK",
                          isPurchaseForStock: value === "FOR_STOCK",
                        }));
                        if (value === "FROM_STOCK") {
                          setIsDirectAmount(false);
                        }
                      }}
                    >
                      <SelectTrigger id="request-association">
                        <SelectValue placeholder="Select type..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NON_CURRENT_ASSET">Non-Current Asset (Fixed Asset / CAPEX)</SelectItem>
                        <SelectItem value="GENERAL_EXPENSE">General Expenses</SelectItem>
                        <SelectItem value="FOR_STOCK">For Stock (Restocking)</SelectItem>
                        <SelectItem value="FROM_STOCK">From Stock (Issue from Store)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Job Association (Optional) — Only visible for General Expenses & From Stock (IAS 1 / IAS 2 / IAS 16) */}
                  {(editingRequisition.requestAssociation === "GENERAL_EXPENSE" ||
                    editingRequisition.requestAssociation === "FROM_STOCK") && (
                    <div className="space-y-2">
                      <Label htmlFor="job-order">Job Association (Optional)</Label>
                      <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                        <PopoverTrigger asChild>
                          <Button variant="outline" role="combobox" aria-expanded={jobOrderPopover} className="w-full justify-between">
                            <span className="truncate">
                              {editingRequisition.jobOrderId &&
                              editingRequisition.jobOrderId !== "FROM_STOCK" &&
                              editingRequisition.jobOrderId !== "FOR_STOCK" &&
                              editingRequisition.jobOrderId !== "GENERAL_EXPENSE"
                                ? (() => {
                                    const jo = jobOrders.find((j) => j.id === editingRequisition.jobOrderId);
                                    return jo ? `#${jo.jobOrderNumber} - ${jo.customerName}` : "None (No Job Linked)";
                                  })()
                                : "None (No Job Linked)"}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command>
                            <CommandInput placeholder="Search job orders..." />
                            <CommandList>
                              <CommandEmpty>No job orders found.</CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  onSelect={() => {
                                    setEditingRequisition((prev) => ({ ...prev, jobOrderId: "" }));
                                    setJobOrderPopover(false);
                                  }}
                                >
                                  <Check className={cn("mr-2 h-4 w-4", !editingRequisition.jobOrderId ? "opacity-100" : "opacity-0")} />
                                  None (No Job Linked)
                                </CommandItem>
                                <Separator className="my-1" />
                                {jobOrders.map((jo) => (
                                  <CommandItem
                                    key={jo.id}
                                    value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                    onSelect={() => {
                                      setEditingRequisition((prev) => ({ ...prev, jobOrderId: jo.id }));
                                      setJobOrderPopover(false);
                                    }}
                                  >
                                    <Check className={cn("mr-2 h-4 w-4", editingRequisition.jobOrderId === jo.id ? "opacity-100" : "opacity-0")} />
                                    #{jo.jobOrderNumber} - {jo.customerName}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}

                  {/* Vendor Name & Address */}
                  {canViewFinancials &&
                    editingRequisition.requestAssociation !== "FROM_STOCK" &&
                    editingRequisition.jobOrderId !== "FROM_STOCK" && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="vendor-name">Vendor Name (Supplier)</Label>
                          <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                            <PopoverTrigger asChild>
                              <Button variant="outline" role="combobox" className="w-full justify-between">
                                <span className="truncate">{editingRequisition.vendorName || "Select or create a supplier..."}</span>
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                              <Command filter={(value, search) => (value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0)}>
                                <CommandInput placeholder="Search or type to create..." onValueChange={(search) => setNewVendorName(search)} />
                                <CommandList>
                                  <CommandEmpty>
                                    <Button variant="ghost" className="w-full" onClick={() => handleCreateNewVendor(newVendorName)}>
                                      Create "{newVendorName}"
                                    </Button>
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {suppliers.map((s) => {
                                      const isSelected = editingRequisition.vendorId === s.id || editingRequisition.vendorName === s.name;
                                      return (
                                        <CommandItem key={s.id} value={s.name} onSelect={() => handleSelectVendor(s.id)}>
                                          <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                          {s.name}
                                        </CommandItem>
                                      );
                                    })}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="vendor-address">Vendor Address</Label>
                          <Textarea
                            id="vendor-address"
                            value={editingRequisition.vendorAddress || ""}
                            onChange={(e) => setEditingRequisition((prev) => ({ ...prev, vendorAddress: e.target.value }))}
                            placeholder="Vendor physical address..."
                            rows={2}
                          />
                        </div>
                      </>
                    )}

                  {/* Assign To */}
                  <div className="space-y-2">
                    <Label htmlFor="assign-to">Assign To</Label>
                    <Popover open={assignToPopoverOpen} onOpenChange={setAssignToPopoverOpen}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" role="combobox" className="w-full justify-between">
                          <span className="truncate">
                            {editingRequisition.assignedToIds && editingRequisition.assignedToIds.length > 0
                              ? editingRequisition.assignedToIds
                                  .map((id) => users.find((u) => u.id === id)?.name)
                                  .filter(Boolean)
                                  .join(", ")
                              : "Nobody (Unassigned)"}
                          </span>
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                          <CommandInput placeholder="Search users..." />
                          <CommandList>
                            <CommandEmpty>No users found.</CommandEmpty>
                            <CommandGroup>
                              <CommandItem
                                onSelect={() => setEditingRequisition((p) => ({ ...p, assignedToIds: [] }))}
                                className="text-muted-foreground italic font-medium cursor-pointer"
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    !editingRequisition.assignedToIds || editingRequisition.assignedToIds.length === 0
                                      ? "opacity-100"
                                      : "opacity-0"
                                  )}
                                />
                                -- Nobody (Unassigned) --
                              </CommandItem>
                              {users.map((u) => {
                                const isSelected = editingRequisition.assignedToIds?.includes(u.id);
                                return (
                                  <CommandItem
                                    key={u.id}
                                    onSelect={() => {
                                      const newIds = isSelected
                                        ? editingRequisition.assignedToIds?.filter((id) => id !== u.id) || []
                                        : [...(editingRequisition.assignedToIds || []), u.id];
                                      setEditingRequisition((p) => ({ ...p, assignedToIds: newIds }));
                                    }}
                                  >
                                    <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                    {u.name} {u.department ? `(${u.department})` : ""}
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Requesting For */}
                  <div className="space-y-2">
                    <Label htmlFor="requesting-for">Requesting For</Label>
                    <Select
                      value={editingRequisition.requestedById || "NONE"}
                      onValueChange={(value) =>
                        setEditingRequisition((prev) => ({ ...prev, requestedById: value === "NONE" ? "" : value }))
                      }
                    >
                      <SelectTrigger id="requesting-for">
                        <SelectValue placeholder="Select requesting person..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="italic text-muted-foreground">
                          -- Nobody --
                        </SelectItem>
                        {loggedInUser && <SelectItem value={loggedInUser.id}>Myself ({loggedInUser.name})</SelectItem>}
                        {users
                          .filter((u) => u.id !== loggedInUser?.id)
                          .map((user) => (
                            <SelectItem key={user.id} value={user.id}>
                              {user.name} {user.department ? `(${user.department})` : ""}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      placeholder="Provide a brief description for this requisition..."
                      value={editingRequisition.description || ""}
                      onChange={(e) => setEditingRequisition((prev) => ({ ...prev, description: e.target.value }))}
                      required
                      rows={3}
                    />
                  </div>
                </div>

                {/* Right Column: Requested Items, Payments, Documents & Approvals */}
                <div className="space-y-4">
                  {/* Requested Items Header */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="font-semibold text-sm">Requested Items</Label>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          type="button"
                          onClick={() => setIsInventoryPosOpen(true)}
                          className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs"
                          title="Pick (POS)"
                        >
                          <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                          <span className="hidden lg:inline">Pick (POS)</span>
                        </Button>
                        {!isDirectAmount && (
                          <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)} title="Add Item">
                            <PlusCircle className="h-4 w-4 mr-0 lg:mr-1.5" />
                            <span className="hidden lg:inline">Add</span>
                          </Button>
                        )}
                        <div className="flex items-center space-x-2 ml-1">
                          <Switch id="direct-amount-mode" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                          <Label htmlFor="direct-amount-mode" className="text-xs text-muted-foreground">
                            Direct Amount
                          </Label>
                        </div>
                      </div>
                    </div>

                    {isDirectAmount ? (
                      <div className="space-y-2 pt-1">
                        <Label htmlFor="direct-amount">Amount ({currency})</Label>
                        <Input
                          id="direct-amount"
                          type="number"
                          step="0.01"
                          placeholder="Enter total amount"
                          value={editingRequisition.totalCost || ""}
                          onChange={(e) =>
                            setEditingRequisition((prev) => ({ ...prev, totalCost: parseFloat(e.target.value) || 0 }))
                          }
                        />
                      </div>
                    ) : (
                      <>
                        <div className="rounded-md border min-h-[140px] p-2 space-y-2">
                          {(editingRequisition.items || []).map((item) => (
                            <div key={item.id} className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md">
                              <div>
                                <p className="font-medium">{item.name}</p>
                                {canViewFinancials ? (
                                  <p className="text-xs text-muted-foreground">
                                    {item.quantity} x {currency}
                                    {item.price.toFixed(2)} = {currency}
                                    {(item.quantity * item.price).toFixed(2)}
                                  </p>
                                ) : (
                                  <p className="text-xs text-muted-foreground font-medium">Quantity: {item.quantity} units</p>
                                )}
                              </div>
                              <div className="flex items-center">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenItemDialog(item)}>
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive"
                                  onClick={() => handleDeleteItem(item.id)}
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                          {(!editingRequisition.items || editingRequisition.items.length === 0) && (
                            <div className="text-center p-6 text-muted-foreground text-xs">
                              No items added yet. Click "+ Add" to specify items or switch on Direct Amount.
                            </div>
                          )}
                        </div>
                        <div className="flex justify-end font-bold text-base pr-2">
                          {canViewFinancials ? (
                            <span>
                              Total: {currency}
                              {((editingRequisition.items || []).reduce((acc, it) => acc + it.price * it.quantity, 0)).toFixed(2)}
                            </span>
                          ) : (
                            <span>Total Items: {(editingRequisition.items || []).reduce((acc, it) => acc + it.quantity, 0)} units</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Payment Status & Payment History */}
                  {canViewFinancials &&
                    editingRequisition.requestAssociation !== "FROM_STOCK" &&
                    editingRequisition.jobOrderId !== "FROM_STOCK" && (
                      <>
                        <Separator />
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label>Payment Status</Label>
                            <Select
                              value={editingRequisition.paymentStatus || "Unpaid"}
                              onValueChange={(value) =>
                                setEditingRequisition((p) => ({ ...p, paymentStatus: value as PaymentStatus }))
                              }
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Unpaid">Unpaid</SelectItem>
                                <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                                <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-2">
                            <div className="flex justify-between items-center">
                              <Label>Payment History</Label>
                              <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                                <PlusCircle className="mr-1 h-3.5 w-3.5" />
                                Add Payment
                              </Button>
                            </div>
                            <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                              {(editingRequisition.payments || []).length > 0 ? (
                                (editingRequisition.payments || []).map((p) => (
                                  <div key={p.id} className="flex items-center gap-2">
                                    <Input
                                      type="date"
                                      value={p.date ? format(new Date(p.date), "yyyy-MM-dd") : ""}
                                      onChange={(e) => handlePaymentChange(p.id, "date", new Date(e.target.value).toISOString())}
                                      className="h-8"
                                    />
                                    <Input
                                      type="number"
                                      placeholder="Amount"
                                      value={p.amount || ""}
                                      onChange={(e) => handlePaymentChange(p.id, "amount", parseFloat(e.target.value) || 0)}
                                      className="h-8"
                                    />
                                    <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, "method", value)}>
                                      <SelectTrigger className="h-8">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {paymentTypes.map((pt) => (
                                          <SelectItem key={pt.id} value={pt.name}>
                                            {pt.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-destructive"
                                      onClick={() => handleRemovePayment(p.id)}
                                    >
                                      <XCircle className="h-4 w-4" />
                                    </Button>
                                  </div>
                                ))
                              ) : (
                                <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                  {/* Supporting Documents */}
                  <Separator />
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label>Supporting Documents</Label>
                      <Button size="sm" variant="outline" type="button" onClick={() => setIsUploadDialogOpen(true)}>
                        <UploadCloud className="mr-1 h-3.5 w-3.5" />
                        Upload
                      </Button>
                    </div>
                    <div className="space-y-1 rounded-md border p-2 min-h-[50px]">
                      {(editingRequisition.requestDocuments || []).length > 0 ? (
                        (editingRequisition.requestDocuments || []).map((doc) => {
                          const docPath = typeof doc === "string" ? doc : doc.path;
                          return (
                            <div key={docPath} className="flex items-center gap-2 text-xs p-1 bg-muted/40 rounded">
                              <Paperclip className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                              <span className="truncate flex-1 font-mono">{docPath.split("/").pop()}</span>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-center text-muted-foreground p-2">No documents attached.</p>
                      )}
                    </div>
                  </div>

                  {/* Approval Status Mode */}
                  <div className="space-y-3 p-3 bg-muted/40 border rounded-lg">
                    <Label className="text-xs font-semibold uppercase text-muted-foreground">
                      Approval Status Mode
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={approvalMode === "ALREADY_APPROVED" ? "default" : "outline"}
                        className={cn(
                          "text-xs font-semibold h-9",
                          approvalMode === "ALREADY_APPROVED" && "bg-emerald-600 hover:bg-emerald-700 text-white",
                          !canApproveRequisitions && "opacity-60 cursor-not-allowed"
                        )}
                        onClick={() => {
                          if (!canApproveRequisitions) {
                            toast({
                              title: "Permission Denied",
                              description: "Your role does not have permission to approve purchase orders & requisitions.",
                              variant: "destructive",
                            });
                            return;
                          }
                          setApprovalMode("ALREADY_APPROVED");
                        }}
                      >
                        <CheckCircle className="h-3.5 w-3.5 mr-1" />
                        Already Approved by Admin
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={approvalMode === "PENDING_APPROVAL" ? "default" : "outline"}
                        className={cn(
                          "text-xs font-semibold h-9",
                          approvalMode === "PENDING_APPROVAL" && "bg-amber-600 hover:bg-amber-700 text-white"
                        )}
                        onClick={() => setApprovalMode("PENDING_APPROVAL")}
                      >
                        <Clock className="h-3.5 w-3.5 mr-1" />
                        Pending Admin Approval
                      </Button>
                    </div>

                    {approvalMode === "ALREADY_APPROVED" ? (
                      <div className="space-y-2 pt-2 border-t">
                        <Label
                          htmlFor="req-modal-approved-by"
                          className="font-semibold text-xs flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"
                        >
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          Approved By (Admin / Authority Verbal Approval) *
                        </Label>
                        <Select
                          value={approvedById || "NONE"}
                          onValueChange={(val) => setApprovedById(val === "NONE" ? "" : val)}
                        >
                          <SelectTrigger id="req-modal-approved-by" className="bg-background h-9 text-xs">
                            <SelectValue placeholder="Select Manager / Authority..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE" className="italic text-muted-foreground text-xs">
                              -- Nobody --
                            </SelectItem>
                            {users.map((u) => (
                              <SelectItem key={u.id} value={u.id} className="text-xs">
                                {u.name} {u.department ? `(${u.department})` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Document will carry:{" "}
                          <strong>
                            Approved by: {users.find((u) => u.id === approvedById)?.name || "Nobody"} (Verbal Request)
                          </strong>
                        </p>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-amber-500/10 border border-amber-300 rounded text-xs text-amber-900 dark:text-amber-300">
                        <p className="font-semibold flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-amber-600" />
                          Will Save as Pending Admin Approval
                        </p>
                        <p className="text-[11px] mt-1 text-muted-foreground">
                          This requisition will be created as pending admin approval. You can inform the authority to review and approve it.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="shrink-0 pt-3 border-t flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsAssetDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveAssetRequisition}>
              Save Requisition
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add / Edit Requisition Item</DialogTitle>
            <DialogDescription>Specify item description, quantity, and unit cost.</DialogDescription>
          </DialogHeader>
          {editingItem && (
            <div className="space-y-4 py-4">
              <div className="flex items-center space-x-4">
                <label className="flex items-center space-x-2 cursor-pointer text-sm font-medium">
                  <input
                    type="radio"
                    name="item-source-asset"
                    checked={isManualItem}
                    onChange={() => handleSetManualItem(true)}
                    className="accent-primary"
                  />
                  <span>Add Manually</span>
                </label>
                <label className="flex items-center space-x-2 cursor-pointer text-sm font-medium">
                  <input
                    type="radio"
                    name="item-source-asset"
                    checked={!isManualItem}
                    onChange={() => handleSetManualItem(false)}
                    className="accent-primary"
                  />
                  <span>Select from Inventory (POS)</span>
                </label>
              </div>

              {!isManualItem ? (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label>Inventory Item</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={() => setIsInventoryPosOpen(true)}
                    >
                      <Store className="h-3.5 w-3.5" />
                      Open POS Picker
                    </Button>
                  </div>
                  <Popover open={inventoryPopover} onOpenChange={setInventoryPopover}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" role="combobox" className="w-full justify-between">
                        <span className="truncate">
                          {editingItem.inventoryItemId
                            ? inventory.find((i) => i.id === editingItem.inventoryItemId)?.name
                            : "Select an inventory item..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <Command>
                        <CommandInput placeholder="Search inventory..." />
                        <CommandList>
                          <CommandEmpty>No inventory items found.</CommandEmpty>
                          <CommandGroup>
                            {inventory.map((item) => (
                              <CommandItem
                                key={item.id}
                                value={item.name}
                                onSelect={() => {
                                  setEditingItem((prev) => ({
                                    ...prev!,
                                    name: item.name,
                                    price: item.price,
                                    inventoryItemId: item.id,
                                  }));
                                  setItemTotalPrice(item.price * (editingItem.quantity || 1));
                                  setInventoryPopover(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    editingItem.inventoryItemId === item.id ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                {item.name} ({currency}
                                {item.price.toFixed(2)})
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="item-name">Item Name</Label>
                  <Input
                    id="item-name"
                    placeholder="Enter item name..."
                    value={editingItem.name}
                    onChange={(e) => setEditingItem((prev) => ({ ...prev!, name: e.target.value }))}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="item-qty">Quantity</Label>
                  <Input id="item-qty" type="number" min="1" value={editingItem.quantity} onChange={handleQuantityChange} />
                </div>
                {canViewFinancials && (
                  <div className="space-y-2">
                    <Label htmlFor="item-price">Unit Price ({currency})</Label>
                    <Input
                      id="item-price"
                      type="number"
                      step="0.01"
                      min="0"
                      value={editingItem.price}
                      onChange={handleUnitPriceChange}
                    />
                  </div>
                )}
              </div>

              {canViewFinancials && (
                <div className="space-y-2">
                  <Label htmlFor="item-total">Total Price ({currency})</Label>
                  <Input
                    id="item-total"
                    type="number"
                    step="0.01"
                    min="0"
                    value={itemTotalPrice}
                    onChange={handleTotalPriceChange}
                  />
                </div>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveItem}>Save Item</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Supporting Documents Upload Dialog */}
      <DocumentUploadDialog
        isOpen={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        requisition={isUploadDialogOpen && editingRequisition ? (editingRequisition as Request) : null}
        onUploadComplete={handleUploadComplete}
      />

      {/* Situation Report Creation Dialog */}
      <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Situation Report</DialogTitle>
            <DialogDescription>Submit an inspection report or request one from another employee.</DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <div className="space-y-2">
              <Label>Asset(s)</Label>
              <Popover open={assetPopoverOpen} onOpenChange={setAssetPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between">
                    <span className="truncate">
                      {selectedAssetIds.length > 0
                        ? selectedAssetIds.length === 1
                          ? assets.find((a) => a.id === selectedAssetIds[0])?.name || "1 asset selected"
                          : `${selectedAssetIds.length} assets selected`
                        : "Select asset from asset register..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command>
                    <CommandInput placeholder="Search assets in register..." />
                    <CommandList>
                      <CommandEmpty>No assets found in register.</CommandEmpty>
                      <CommandGroup>
                        {assets.map((asset) => (
                          <CommandItem key={asset.id} onSelect={() => handleToggleAssetSelection(asset.id)}>
                            <Check className={cn("mr-2 h-4 w-4 shrink-0", selectedAssetIds.includes(asset.id) ? "opacity-100" : "opacity-0")} />
                            <div className="flex flex-col min-w-0">
                              <span className="font-medium text-xs truncate">{asset.name}</span>
                              <span className="text-[10px] text-muted-foreground">{asset.category}</span>
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Assign To / Submit To</Label>
              <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between">
                    <span className="truncate">
                      {assignedToIds.length > 0
                        ? `${assignedToIds.length} employee(s) selected`
                        : "Select employee(s)..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command>
                    <CommandInput placeholder="Search employees..." />
                    <CommandList>
                      <CommandEmpty>No users found.</CommandEmpty>
                      <CommandGroup>
                        {users.map((user) => (
                          <CommandItem key={user.id} onSelect={() => handleToggleAssigneeSelection(user.id)}>
                            <Check className={cn("mr-2 h-4 w-4", assignedToIds.includes(user.id) ? "opacity-100" : "opacity-0")} />
                            {user.name} {user.department ? `(${user.department})` : ""}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-xs text-muted-foreground">Select who to request a report from, or who to send a direct report to.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-content">Report / Request Details</Label>
              <Textarea
                id="report-content"
                value={reportContent}
                onChange={(e) => setReportContent(e.target.value)}
                placeholder="e.g., Diesel is at 25%, needs topping up. OR Generator serviced and operational."
                rows={5}
              />
            </div>
          </div>
          <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between">
            <Button variant="secondary" onClick={() => handleReportAction("request")}>
              Request Report
            </Button>
            <div className="flex gap-2 self-end">
              <Button variant="outline" onClick={() => setIsReportDialogOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => handleReportAction("submit")}>
                Submit Report
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <InventoryPosPickerModal
        isOpen={isInventoryPosOpen}
        onClose={() => setIsInventoryPosOpen(false)}
        onConfirm={handleConfirmPosPicks}
        title={
          editingRequisition?.requestAssociation === "FOR_STOCK" || Boolean(editingRequisition?.isPurchaseForStock)
            ? "Select Stock Items to Restock (POS)"
            : "Select Requisition Items from Stock (POS)"
        }
        description={
          editingRequisition?.requestAssociation === "FOR_STOCK" || Boolean(editingRequisition?.isPurchaseForStock)
            ? "Browse warehouse inventory, switch between Grid and List POS view, and pick items with prices to restock."
            : "Browse warehouse inventory, switch between Grid and List POS view, and pick items to issue from stock."
        }
        hidePrice={editingRequisition?.requestAssociation === "FROM_STOCK"}
        isRestock={editingRequisition?.requestAssociation === "FOR_STOCK" || Boolean(editingRequisition?.isPurchaseForStock)}
        initialItems={editingRequisition?.items || []}
      />
    </div>
  );
}
