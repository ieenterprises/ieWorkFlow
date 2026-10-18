"use client";

import React, { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { runTransaction, doc, collection } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Request } from "@/lib/types";
import { getUsageColumns, type UsageRow } from "./columns";
import {
  ClipboardCheck,
  RotateCcw,
  Package,
  Layers,
  ShieldCheck,
  AlertTriangle,
  X,
  Loader2,
} from "lucide-react";

export default function UsageInspectionPage() {
  const { requests, jobOrders, inventory, users, loggedInUser } = useSettings();
  const { toast } = useToast();

  // Dropdown Filter States
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UTILIZED" | "RETURNED" | "INSPECTED" | "DISCREPANCY">("ALL");

  // Inspect & Return Dialog State
  const [isInspectDialogOpen, setIsInspectDialogOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<UsageRow | null>(null);
  const [inspectedQuantity, setInspectedQuantity] = useState<number>(0);
  const [returnQuantityToStock, setReturnQuantityToStock] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset Usage & Return State
  const [rowToReset, setRowToReset] = useState<UsageRow | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Compile all usage rows: Strictly include FROM_STOCK requests, exclude FOR_STOCK requests
  const allUsageData = useMemo<UsageRow[]>(() => {
    const rows: UsageRow[] = [];

    (requests || []).forEach((req) => {
      // 1. Strictly exclude FOR_STOCK requests (e.g., restocking purchases for store)
      const isForStock =
        req.requestAssociation === "FOR_STOCK" ||
        req.jobOrderId === "FOR_STOCK" ||
        Boolean(req.isPurchaseForStock);

      if (isForStock) return;

      // 2. Strictly include ONLY FROM_STOCK requests (materials/tools issued from warehouse store)
      const isFromStock =
        req.requestAssociation === "FROM_STOCK" ||
        req.jobOrderId === "FROM_STOCK" ||
        Boolean(req.isStockRequisition) ||
        Boolean(req.isMovedFromStock) ||
        Boolean((req as any).isInitialStockIssue);

      if (!isFromStock) return;

      (req.items || []).forEach((item) => {
        const requestedQty = Number(item.quantity) || 0;
        const utilizedQty =
          typeof item.utilizedQuantity === "number"
            ? item.utilizedQuantity
            : req.status === "Completed"
            ? requestedQty
            : requestedQty;

        const inspectedQty = typeof item.inspectedQuantity === "number" ? item.inspectedQuantity : undefined;
        const returnedQty = Number(item.returnedQuantity) || (item.returned ? utilizedQty : 0);
        const isReturned = Boolean(item.returned || (returnedQty >= utilizedQty && utilizedQty > 0));

        // Variance: Utilized - (Inspected + Returned)
        const hasAudit = typeof item.inspectedQuantity === "number" || returnedQty > 0 || Boolean(item.returned);
        const totalAccounted = (typeof item.inspectedQuantity === "number" ? item.inspectedQuantity : 0) + returnedQty;
        const variance = hasAudit ? utilizedQty - totalAccounted : null;

        const recipient = users.find((u) => u.id === (req.receivedById || req.requestedById));
        const requester = users.find((u) => u.id === (req.requestedById || (req as any).requestedBy));
        const approver = users.find((u) => u.id === req.approvedById || (req.assignedToIds || []).includes(u.id));

        const employeeName =
          req.receivedByName ||
          recipient?.name ||
          requester?.name ||
          "Store Staff";

        const requesterName =
          req.requesterName ||
          requester?.name ||
          (req as any).requestedByName ||
          (req as any).requester ||
          "Staff Member";

        const approverName =
          req.issuedByName ||
          approver?.name ||
          (req.approvals && req.approvals[0]?.userName) ||
          "Store Officer";

        const joMatch = jobOrders.find((jo) => jo.id === req.jobOrderId);
        const referenceDisplay =
          joMatch?.jobOrderNumber ||
          req.purchaseOrderNumber ||
          (req.jobOrderId === "FROM_STOCK" ? "Store Issuance" : `#${req.id.substring(0, 7)}`);

        rows.push({
          id: `${req.id}-${item.id}`,
          requestId: req.id,
          itemId: item.id,
          inventoryItemId: item.inventoryItemId || null,
          date: req.receivedDate || req.date || new Date().toISOString(),
          jobOrderNumber: joMatch?.jobOrderNumber,
          purchaseOrderNumber: req.purchaseOrderNumber,
          referenceDisplay,
          itemName: item.name,
          requesterName,
          employeeName,
          approverName,
          requestedQty,
          utilizedQty,
          inspectedQty,
          returnedQty,
          isReturned,
          returnedAt: item.returnedAt,
          returnedBy: item.returnedBy,
          returnNotes: (item as any).returnNotes,
          variance,
          requestObj: req,
          itemObj: item,
        });
      });
    });

    // Sort newest first
    return rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, jobOrders, users]);

  // Distinct Filter Options for Dropdowns
  const distinctEmployees = useMemo(() => {
    const set = new Set<string>();
    allUsageData.forEach((r) => {
      if (r.employeeName) set.add(r.employeeName);
      if (r.requesterName && r.requesterName !== "Staff Member") set.add(r.requesterName);
    });
    return Array.from(set).sort();
  }, [allUsageData]);

  // Reset Filters
  const handleResetFilters = () => {
    setEmployeeFilter("ALL");
    setStatusFilter("ALL");
  };

  const hasActiveFilters = employeeFilter !== "ALL" || statusFilter !== "ALL";

  // Filtered Rows for Dropdowns
  const filteredUsageData = useMemo(() => {
    return allUsageData.filter((rec) => {
      if (employeeFilter !== "ALL" && rec.employeeName !== employeeFilter && rec.requesterName !== employeeFilter) return false;

      if (statusFilter === "UTILIZED" && rec.isReturned) return false;
      if (statusFilter === "RETURNED" && !rec.isReturned) return false;
      if (statusFilter === "INSPECTED" && typeof rec.inspectedQty !== "number") return false;
      if (statusFilter === "DISCREPANCY" && (rec.variance === null || rec.variance <= 0)) return false;

      return true;
    });
  }, [allUsageData, employeeFilter, statusFilter]);

  // Overall Statistics
  const stats = useMemo(() => {
    let totalItems = allUsageData.length;
    let inspectedCount = 0;
    let returnedCount = 0;
    let discrepancyCount = 0;

    allUsageData.forEach((r) => {
      if (typeof r.inspectedQty === "number") inspectedCount++;
      if (r.returnedQty > 0 || r.isReturned) returnedCount++;
      if (r.variance !== null && r.variance > 0) discrepancyCount++;
    });

    return { totalItems, inspectedCount, returnedCount, discrepancyCount };
  }, [allUsageData]);

  // Open Combined Inspect & Return Modal
  const handleOpenInspectAndReturn = (row: UsageRow) => {
    setEditingRow(row);
    const unreturnedQty = Math.max(0, row.utilizedQty - (row.returnedQty || 0));
    setInspectedQuantity(row.inspectedQty ?? unreturnedQty);
    setReturnQuantityToStock(0);
    setNotes(row.returnNotes || "");
    setIsInspectDialogOpen(true);
  };

  // Live modal variance computation
  const modalLiveVariance = useMemo(() => {
    if (!editingRow) return null;
    const accounted = (Number(inspectedQuantity) || 0) + (Number(returnQuantityToStock) || 0) + (editingRow.returnedQty || 0);
    return editingRow.utilizedQty - accounted;
  }, [editingRow, inspectedQuantity, returnQuantityToStock]);

  // Save Inspection & Return execution
  const handleSaveInspectAndReturn = async () => {
    if (!editingRow) return;

    if (inspectedQuantity < 0) {
      toast({
        title: "Invalid Inspected Quantity",
        description: "Inspected quantity cannot be negative.",
        variant: "destructive",
      });
      return;
    }

    if (returnQuantityToStock < 0) {
      toast({
        title: "Invalid Return Quantity",
        description: "Return quantity cannot be negative.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const requestRef = doc(db, "requests", editingRow.requestId);
        const requestDoc = await transaction.get(requestRef);

        if (!requestDoc.exists()) {
          throw new Error("Request document not found in database!");
        }

        let matchedInvRef = null;
        let matchedInvDoc = null;

        if (returnQuantityToStock > 0) {
          // 1. First attempt: check direct inventoryItemId if present
          if (editingRow.inventoryItemId) {
            const directRef = doc(db, "inventory", editingRow.inventoryItemId);
            const directDoc = await transaction.get(directRef);
            if (directDoc.exists()) {
              matchedInvRef = directRef;
              matchedInvDoc = directDoc;
            }
          }

          // 2. Second attempt: if direct ID not found, look up from loaded inventory list by normalized name
          if (!matchedInvDoc) {
            const normName = editingRow.itemName?.trim().toLowerCase();
            const foundInList = inventory.find(
              (inv) => inv.name?.trim().toLowerCase() === normName
            );
            if (foundInList?.id) {
              const nameRef = doc(db, "inventory", foundInList.id);
              const nameDoc = await transaction.get(nameRef);
              if (nameDoc.exists()) {
                matchedInvRef = nameRef;
                matchedInvDoc = nameDoc;
              }
            }
          }
        }

        // 2. ALL WRITES AFTER READS
        // Increase Inventory Stock if returning items to warehouse
        if (returnQuantityToStock > 0) {
          if (matchedInvRef && matchedInvDoc && matchedInvDoc.exists()) {
            const currentQty = Number(matchedInvDoc.data().quantity) || 0;
            transaction.update(matchedInvRef, { quantity: currentQty + returnQuantityToStock });
          } else if (loggedInUser?.businessId) {
            // Auto-create in inventory so the returned stock is safely deposited in warehouse!
            const newInvRef = doc(collection(db, "inventory"));
            transaction.set(newInvRef, {
              id: newInvRef.id,
              name: editingRow.itemName,
              quantity: returnQuantityToStock,
              price: editingRow.itemObj?.price || 0,
              inventoryCategoryId: inventory[0]?.inventoryCategoryId || "uncategorized",
              businessId: loggedInUser.businessId,
              createdAt: new Date().toISOString(),
            });
          }
        }

        // Update Request Item
        const currentReqData = requestDoc.data() as Request;
        const inspectorName = loggedInUser?.name || "Store / Quality Officer";
        const timestamp = new Date().toISOString();

        const updatedItems = (currentReqData.items || []).map((item) => {
          const isMatch = item.id === editingRow.itemId || (!item.id && item.name === editingRow.itemName);
          if (!isMatch) return item;

          const prevReturned = Number(item.returnedQuantity) || 0;
          const newReturnedQty = prevReturned + returnQuantityToStock;

          const itemUpdate: Record<string, any> = {
            ...item,
            inspectedQuantity: inspectedQuantity,
          };

          if (newReturnedQty > 0) {
            itemUpdate.returned = true;
            itemUpdate.returnedQuantity = newReturnedQty;
            itemUpdate.returnedAt = timestamp;
            itemUpdate.returnedBy = inspectorName;
          }

          if (notes && notes.trim()) {
            itemUpdate.returnNotes = notes.trim();
          } else {
            delete itemUpdate.returnNotes;
          }

          return itemUpdate;
        });

        // Strip undefined values recursively to ensure Firestore transaction safety
        const cleanUpdatedItems = JSON.parse(JSON.stringify(updatedItems));
        const allItemsReturned = cleanUpdatedItems.every((it: any) => Boolean(it.returned));

        const updatePayload: Record<string, any> = {
          items: cleanUpdatedItems,
        };

        if (allItemsReturned && returnQuantityToStock > 0) {
          updatePayload.isReturned = true;
          updatePayload.returnedAt = timestamp;
          updatePayload.returnedBy = inspectorName;
        }

        transaction.update(requestRef, updatePayload);
      });

      const returnNotice =
        returnQuantityToStock > 0
          ? ` and +${returnQuantityToStock} item(s) returned to inventory stock`
          : "";

      toast({
        title: "Inspection & Return Updated",
        description: `Inspected quantity (${inspectedQuantity})${returnNotice} recorded successfully.`,
      });

      setIsInspectDialogOpen(false);
      setEditingRow(null);
    } catch (error: any) {
      console.error("Error saving inspection and return:", error);
      toast({
        title: "Error Updating Inspection",
        description: error.message || "Failed to update record in database.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Reset Confirmation Dialog
  const handlePromptResetUsage = (row: UsageRow) => {
    setRowToReset(row);
    setIsResetConfirmOpen(true);
  };

  // Execute Reset of Inspection, Return Quantity, and Variance
  const handleConfirmResetUsage = async () => {
    if (!rowToReset) return;

    setIsResetting(true);
    try {
      await runTransaction(db, async (transaction) => {
        // 1. ALL READS FIRST
        const requestRef = doc(db, "requests", rowToReset.requestId);
        const requestDoc = await transaction.get(requestRef);

        if (!requestDoc.exists()) {
          throw new Error("Request document not found in database!");
        }

        const currentReqData = requestDoc.data() as Request;
        const matchingItem = (currentReqData.items || []).find(
          (it) => it.id === rowToReset.itemId || (!it.id && it.name === rowToReset.itemName)
        );

        const prevReturnedQty =
          Number(matchingItem?.returnedQuantity) ||
          (matchingItem?.returned ? Number(matchingItem.quantity) || 0 : 0) ||
          Number(rowToReset.returnedQty) ||
          0;

        let matchedInvRef = null;
        let matchedInvDoc = null;

        // If items were previously returned to inventory stock, read inventory doc to decrement
        if (prevReturnedQty > 0) {
          const directId = rowToReset.inventoryItemId || matchingItem?.inventoryItemId;
          if (directId) {
            const directRef = doc(db, "inventory", directId);
            const directDoc = await transaction.get(directRef);
            if (directDoc.exists()) {
              matchedInvRef = directRef;
              matchedInvDoc = directDoc;
            }
          }

          if (!matchedInvDoc) {
            const normName = rowToReset.itemName?.trim().toLowerCase();
            const foundInList = inventory.find(
              (inv) => inv.name?.trim().toLowerCase() === normName
            );
            if (foundInList?.id) {
              const nameRef = doc(db, "inventory", foundInList.id);
              const nameDoc = await transaction.get(nameRef);
              if (nameDoc.exists()) {
                matchedInvRef = nameRef;
                matchedInvDoc = nameDoc;
              }
            }
          }
        }

        // 2. ALL WRITES AFTER READS
        // Reverse inventory addition by decrementing the previously returned quantity
        if (matchedInvRef && matchedInvDoc && matchedInvDoc.exists() && prevReturnedQty > 0) {
          const currentInvQty = Number(matchedInvDoc.data().quantity) || 0;
          const newInvQty = Math.max(0, currentInvQty - prevReturnedQty);
          transaction.update(matchedInvRef, { quantity: newInvQty });
        }

        // Clear inspection, returned quantities, and variance from the matching request item
        const updatedItems = (currentReqData.items || []).map((item) => {
          const isMatch = item.id === rowToReset.itemId || (!item.id && item.name === rowToReset.itemName);
          if (!isMatch) return item;

          const cleanItem: Record<string, any> = { ...item };
          delete cleanItem.inspectedQuantity;
          delete cleanItem.returnedQuantity;
          cleanItem.returned = false;
          delete cleanItem.returnedAt;
          delete cleanItem.returnedBy;
          delete cleanItem.returnNotes;

          return cleanItem;
        });

        // Strip undefined fields
        const cleanUpdatedItems = JSON.parse(JSON.stringify(updatedItems));
        const anyItemsReturned = cleanUpdatedItems.some(
          (it: any) => Boolean(it.returned) || (Number(it.returnedQuantity) || 0) > 0
        );

        const updatePayload: Record<string, any> = {
          items: cleanUpdatedItems,
        };

        // If no items remain returned, clear top-level request return status
        if (!anyItemsReturned) {
          updatePayload.isReturned = false;
          updatePayload.returnedAt = null;
          updatePayload.returnedBy = null;
        }

        transaction.update(requestRef, updatePayload);
      });

      const invNotice =
        rowToReset.returnedQty > 0
          ? ` and reversed +${rowToReset.returnedQty} returned stock from warehouse inventory`
          : "";

      toast({
        title: "Usage & Return Reset",
        description: `Inspected quantity, returned quantity, and variance for "${rowToReset.itemName}" have been cleared${invNotice}. You can now record it cleanly.`,
      });

      setIsResetConfirmOpen(false);
      setRowToReset(null);
    } catch (error: any) {
      console.error("Error resetting usage and return record:", error);
      toast({
        title: "Error Resetting Record",
        description: error.message || "Failed to reset record in database.",
        variant: "destructive",
      });
    } finally {
      setIsResetting(false);
    }
  };

  const columns = useMemo(
    () => getUsageColumns(handleOpenInspectAndReturn, handlePromptResetUsage),
    [inventory, loggedInUser]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage Inspection & Return Register"
        description="Inspect and verify actual items utilized for jobs, and record unused tools or materials returned back to store inventory."
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-l-blue-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">From Stock Records</span>
            <Package className="h-4 w-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.totalItems}</p>
          <span className="text-[11px] text-muted-foreground">Issued store stock items</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-purple-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Inspected / Verified</span>
            <ShieldCheck className="h-4 w-4 text-purple-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.inspectedCount}</p>
          <span className="text-[11px] text-muted-foreground">Physically verified on job</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Returned to Store</span>
            <RotateCcw className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.returnedCount}</p>
          <span className="text-[11px] text-muted-foreground">Stock replenished in store</span>
        </Card>

        <Card className="p-4 border-l-4 border-l-rose-500 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Usage Discrepancies</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold mt-2 text-foreground">{stats.discrepancyCount}</p>
          <span className="text-[11px] text-muted-foreground">Unaccounted missing items</span>
        </Card>
      </div>

      <Card className="border-border shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-lg md:text-xl font-bold flex items-center gap-2">
                  <Layers className="h-5 w-5 text-primary" />
                  From Stock Usage & Return Log
                </CardTitle>
                <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-xs font-semibold">
                  {filteredUsageData.length} Record{filteredUsageData.length !== 1 ? "s" : ""}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Live register of items issued from stock with actual usage inspection, returns to warehouse stock, and variance calculations.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-2">
          <DataTable columns={columns} data={filteredUsageData}>
            <DataTableToolbar filterColumn="itemName">
              <div className="flex items-center gap-2 flex-wrap">
                {/* Status Filter */}
                <Select value={statusFilter} onValueChange={(val: any) => setStatusFilter(val)}>
                  <SelectTrigger className="h-8 text-xs w-[125px]">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Status</SelectItem>
                    <SelectItem value="UTILIZED">Utilized</SelectItem>
                    <SelectItem value="RETURNED">Returned to Store</SelectItem>
                    <SelectItem value="INSPECTED">Inspected</SelectItem>
                    <SelectItem value="DISCREPANCY">Discrepancy</SelectItem>
                  </SelectContent>
                </Select>

                {/* Employee Filter */}
                <Select value={employeeFilter} onValueChange={setEmployeeFilter}>
                  <SelectTrigger className="h-8 text-xs w-[135px]">
                    <SelectValue placeholder="All Employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Employees</SelectItem>
                    {distinctEmployees.map((emp) => (
                      <SelectItem key={emp} value={emp}>
                        {emp}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                    className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
                    title="Reset dropdown filters"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </Button>
                )}
              </div>
            </DataTableToolbar>
          </DataTable>
        </CardContent>
      </Card>

      {/* Combined Inspect & Return to Stock Dialog */}
      <Dialog open={isInspectDialogOpen} onOpenChange={setIsInspectDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground font-bold text-lg">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              Inspect Usage & Return to Store
            </DialogTitle>
            <DialogDescription>
              Verify physical quantity utilized on the job, and return any unused tools or parts back to inventory stock.
            </DialogDescription>
          </DialogHeader>

          {editingRow && (
            <div className="space-y-4 py-2 text-xs">
              {/* Item Info Summary */}
              <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground font-medium">Item Name:</span>
                  <span className="font-bold text-foreground text-sm flex items-center gap-1.5">
                    <Package className="h-4 w-4 text-primary opacity-80" />
                    {editingRow.itemName}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 border-t text-xs">
                  <div>
                    <span className="text-muted-foreground block">Requested Quantity:</span>
                    <span className="font-mono font-semibold text-foreground">{editingRow.requestedQty}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Utilized by Staff:</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                      {editingRow.utilizedQty}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Used By (Employee):</span>
                    <span className="font-medium text-foreground">{editingRow.employeeName}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Job Order / Reference:</span>
                    <span className="font-mono text-muted-foreground">{editingRow.referenceDisplay}</span>
                  </div>
                </div>
              </div>

              {/* Form Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Actual Inspected Quantity */}
                <div className="space-y-1.5">
                  <Label htmlFor="inspected-qty" className="text-xs font-semibold flex items-center gap-1 text-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-purple-600" />
                    Actual Inspected Quantity
                  </Label>
                  <Input
                    id="inspected-qty"
                    type="number"
                    min={0}
                    max={editingRow.utilizedQty}
                    value={inspectedQuantity}
                    onChange={(e) => setInspectedQuantity(Number(e.target.value) || 0)}
                    className="h-9 text-sm font-semibold"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Physically verified as consumed/used.
                  </p>
                </div>

                {/* 2. Quantity Returning to Stock */}
                <div className="space-y-1.5">
                  <Label htmlFor="return-qty" className="text-xs font-semibold flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <RotateCcw className="h-3.5 w-3.5 text-emerald-600" />
                    Quantity Returning to Stock
                  </Label>
                  <Input
                    id="return-qty"
                    type="number"
                    min={0}
                    max={editingRow.utilizedQty}
                    value={returnQuantityToStock}
                    onChange={(e) => setReturnQuantityToStock(Number(e.target.value) || 0)}
                    className="h-9 text-sm font-semibold text-emerald-700 dark:text-emerald-400 border-emerald-300"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Store inventory will increase by +{returnQuantityToStock}.
                  </p>
                </div>
              </div>

              {/* Live Accounting & Variance Breakdown Preview */}
              <div className="rounded-lg border p-3 bg-card space-y-2">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Live Accounting & Variance Breakdown
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span>Utilized by Staff:</span>
                  <span className="font-mono font-bold">{editingRow.utilizedQty}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Inspected Used ({inspectedQuantity}) +
                    {editingRow.returnedQty > 0 ? ` Already Ret (${editingRow.returnedQty}) +` : ""}
                    Returning ({returnQuantityToStock}):
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {inspectedQuantity + returnQuantityToStock + (editingRow.returnedQty || 0)} Accounted
                  </span>
                </div>
                <div className="pt-2 border-t flex items-center justify-between">
                  <span className="font-semibold text-xs">Calculated Variance:</span>
                  <div>
                    {modalLiveVariance === 0 ? (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 font-bold text-xs">
                        0 Balanced (All Accounted)
                      </Badge>
                    ) : (modalLiveVariance ?? 0) > 0 ? (
                      <Badge variant="destructive" className="font-bold text-xs flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        +{modalLiveVariance} Discrepancy (Missing)
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-bold text-xs">
                        {modalLiveVariance} Over Accounted
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-semibold text-muted-foreground">
                  Inspection & Return Notes (Optional)
                </Label>
                <Textarea
                  id="notes"
                  placeholder="e.g., Tool returned in good condition. 2 items consumed on job, 0 damaged."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="text-xs resize-none"
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t">
            {editingRow &&
            (typeof editingRow.inspectedQty === "number" ||
              editingRow.returnedQty > 0 ||
              Boolean(editingRow.isReturned)) ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const target = editingRow;
                  setIsInspectDialogOpen(false);
                  handlePromptResetUsage(target);
                }}
                disabled={isSubmitting}
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs gap-1 font-semibold mr-auto"
                title="Reset this record's inspection and return so it can be re-recorded from scratch"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Record
              </Button>
            ) : <div />}

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsInspectDialogOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSaveInspectAndReturn}
                disabled={isSubmitting}
                className="font-semibold gap-1.5"
              >
                <ClipboardCheck className="h-4 w-4" />
                {isSubmitting ? "Saving..." : "Save Inspection & Return"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Usage & Return Confirmation Alert Dialog */}
      <AlertDialog open={isResetConfirmOpen} onOpenChange={setIsResetConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <RotateCcw className="h-5 w-5" />
              Reset Usage & Return Record?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs space-y-2">
              <div>
                Are you sure you want to reset the recorded inspection and return for{" "}
                <strong>&quot;{rowToReset?.itemName}&quot;</strong>?
              </div>
              <div className="rounded-md border p-2.5 bg-muted/40 text-foreground space-y-1">
                <div className="font-semibold text-xs text-muted-foreground uppercase tracking-wider">
                  The following will be reset:
                </div>
                <div className="flex justify-between">
                  <span>Inspected Quantity:</span>
                  <span className="font-mono font-semibold text-purple-700 dark:text-purple-400">
                    {typeof rowToReset?.inspectedQty === "number" ? rowToReset.inspectedQty : "None"} → Pending
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Returned Quantity:</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    +{rowToReset?.returnedQty || 0} → 0
                  </span>
                </div>
                {rowToReset && rowToReset.returnedQty > 0 && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                    ⚠️ Warehouse inventory will be adjusted by -{rowToReset.returnedQty} to reverse the previous stock return.
                  </div>
                )}
                <div className="flex justify-between border-t pt-1">
                  <span>Variance:</span>
                  <span className="font-mono font-semibold">
                    {rowToReset?.variance !== null ? `${rowToReset?.variance}` : "—"} → Cleared
                  </span>
                </div>
              </div>
              <p className="text-muted-foreground">
                Once reset, you can re-inspect the physical quantity utilized and record the correct numbers cleanly.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isResetting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmResetUsage();
              }}
              disabled={isResetting}
              className="bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {isResetting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Resetting...
                </>
              ) : (
                "Yes, Reset Record"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
