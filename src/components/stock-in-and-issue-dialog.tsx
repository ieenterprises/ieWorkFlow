"use client";

import { useState, useMemo } from "react";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { InventoryItem, RequestItem, Request } from "@/lib/types";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { getCurrencySymbol } from "@/lib/currency";
import { db } from "@/lib/firebase";
import { collection, doc, runTransaction } from "firebase/firestore";
import {
  Warehouse,
  ArrowRight,
  Package,
  User,
  ShieldCheck,
  Briefcase,
  Loader2,
  Check,
  AlertTriangle,
  PlusCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface StockInAndIssueDialogProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedItem?: InventoryItem | null;
  onSuccess?: () => void;
}

export function StockInAndIssueDialog({
  isOpen,
  onClose,
  preselectedItem,
  onSuccess,
}: StockInAndIssueDialogProps) {
  const { toast } = useToast();
  const {
    inventory,
    inventoryCategories,
    users,
    jobOrders,
    requests,
    loggedInUser,
    currency,
  } = useSettings();

  const [mode, setMode] = useState<"new" | "existing">(
    preselectedItem ? "existing" : "new"
  );
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState<string>(
    preselectedItem?.id || ""
  );

  // New item fields
  const [newItemName, setNewItemName] = useState("");
  const [newItemCategoryId, setNewItemCategoryId] = useState("");
  const [unitPrice, setUnitPrice] = useState<number>(0);

  // Quantity fields
  const [initialStockQty, setInitialStockQty] = useState<number>(10);
  const [issueQty, setIssueQty] = useState<number>(1);

  // Issuance metadata
  const [recipientId, setRecipientId] = useState<string>("");
  const [authorizerId, setAuthorizerId] = useState<string>("");
  const [jobOrderId, setJobOrderId] = useState<string>("GENERAL_EXPENSE");
  const [issueDate, setIssueDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [notes, setNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync preselected item if opened with one
  useMemo(() => {
    if (preselectedItem) {
      setMode("existing");
      setSelectedInventoryItemId(preselectedItem.id);
      setUnitPrice(preselectedItem.price || 0);
    }
  }, [preselectedItem]);

  const activeExistingItem = useMemo(() => {
    return inventory.find((i) => i.id === selectedInventoryItemId) || null;
  }, [inventory, selectedInventoryItemId]);

  // Calculations
  const currentStoreQty = mode === "existing" ? activeExistingItem?.quantity || 0 : 0;
  // If new item: final stock = initialStockQty - issueQty
  // If existing item: final stock = currentStoreQty + initialStockQty - issueQty
  const finalWarehouseBalance =
    mode === "new"
      ? initialStockQty - issueQty
      : currentStoreQty + initialStockQty - issueQty;

  const totalIssueValue = issueQty * (mode === "existing" ? activeExistingItem?.price || 0 : unitPrice || 0);

  const resetForm = () => {
    setNewItemName("");
    setNewItemCategoryId(inventoryCategories[0]?.id || "");
    setUnitPrice(0);
    setInitialStockQty(10);
    setIssueQty(1);
    setRecipientId("");
    setAuthorizerId("");
    setJobOrderId("GENERAL_EXPENSE");
    setNotes("");
    setIsSubmitting(false);
  };

  const handleSubmit = async () => {
    if (!loggedInUser?.businessId) {
      toast({
        title: "Session Error",
        description: "User or business context not loaded.",
        variant: "destructive",
      });
      return;
    }

    const effectiveItemName =
      mode === "new" ? newItemName.trim() : activeExistingItem?.name || "";
    if (!effectiveItemName) {
      toast({
        title: "Item Name Required",
        description: "Please specify or select an item name.",
        variant: "destructive",
      });
      return;
    }

    if (!recipientId) {
      toast({
        title: "Recipient Required",
        description: "Please select which employee/staff is receiving the material.",
        variant: "destructive",
      });
      return;
    }

    if (issueQty <= 0) {
      toast({
        title: "Invalid Issue Quantity",
        description: "Issued quantity must be at least 1 unit.",
        variant: "destructive",
      });
      return;
    }

    if (initialStockQty < 0) {
      toast({
        title: "Invalid Stock Quantity",
        description: "Initial physical stock cannot be negative.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const recipientUser = users.find((u) => u.id === recipientId);
      const authorizerUser = users.find((u) => u.id === authorizerId) || loggedInUser;
      const effectivePrice =
        mode === "existing" ? activeExistingItem?.price || 0 : Number(unitPrice) || 0;

      const nextPoNumber = generatePurchaseOrderNumber({
        date: new Date(issueDate),
        existingRequests: requests,
      });

      const effectiveJobOrderId = jobOrderId || "GENERAL_EXPENSE";
      const matchedJob = jobOrders.find((j) => j.id === effectiveJobOrderId);
      const jobLabel =
        effectiveJobOrderId === "GENERAL_EXPENSE"
          ? "General / Operational"
          : `#${matchedJob?.jobOrderNumber || effectiveJobOrderId}`;

      await runTransaction(db, async (transaction) => {
        let targetInventoryId = "";

        if (mode === "new") {
          // 1. Create new inventory document
          const newInvRef = doc(collection(db, "inventory"));
          targetInventoryId = newInvRef.id;

          const newInventoryData = {
            id: targetInventoryId,
            name: effectiveItemName,
            quantity: finalWarehouseBalance,
            price: effectivePrice,
            inventoryCategoryId:
              newItemCategoryId || inventoryCategories[0]?.id || "uncategorized",
            businessId: loggedInUser.businessId,
            initialStockIn: initialStockQty,
            totalIssued: issueQty,
            createdAt: new Date().toISOString(),
          };
          transaction.set(newInvRef, newInventoryData);
        } else {
          // 2. Read existing item and update
          targetInventoryId = selectedInventoryItemId;
          const existingInvRef = doc(db, "inventory", targetInventoryId);
          const invSnap = await transaction.get(existingInvRef);

          if (!invSnap.exists()) {
            throw new Error(`Inventory item "${effectiveItemName}" was not found.`);
          }

          const existingData = invSnap.data() as InventoryItem;
          const currentQty = existingData.quantity || 0;
          const updatedQty = currentQty + initialStockQty - issueQty;
          const currentTotalIssued = (existingData as any).totalIssued || 0;

          transaction.update(existingInvRef, {
            quantity: updatedQty,
            totalIssued: currentTotalIssued + issueQty,
            price: effectivePrice > 0 ? effectivePrice : existingData.price,
          });
        }

        // 3. Create completed Store Issuance Request (for Employee Audit & Tracking)
        const reqRef = doc(collection(db, "requests"));
        const requestItem: RequestItem = {
          id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          name: effectiveItemName,
          quantity: issueQty,
          utilizedQuantity: issueQty,
          price: effectivePrice,
          inventoryItemId: targetInventoryId,
        };

        const issuanceRequestData: Omit<Request, "id"> & {
          isInitialStockIssue?: boolean;
          initialBatchQuantity?: number;
          netStockBalance?: number;
        } = {
          purchaseOrderNumber: nextPoNumber,
          requestAssociation: "FROM_STOCK",
          isStockRequisition: true,
          isMovedFromStock: true,
          isPurchaseForStock: false,
          isInitialStockIssue: true,
          initialBatchQuantity: initialStockQty,
          netStockBalance: finalWarehouseBalance,
          jobOrderId: effectiveJobOrderId,
          requestedById: recipientId,
          createdBy: loggedInUser.id,
          approvedById: authorizerId || loggedInUser.id,
          status: "Completed",
          paymentStatus: "Fully Paid",
          payments: [],
          date: new Date(issueDate).toISOString(),
          description: `Initial Stock-In (${initialStockQty} units) & Immediate Issuance (${issueQty} units) to ${recipientUser?.name || "Staff"} for ${jobLabel}. ${notes ? `Notes: ${notes}` : ""}`.trim(),
          items: [requestItem],
          totalCost: 0, // From Stock has 0 financial request cost
          businessId: loggedInUser.businessId,
          approvals: [
            {
              userId: authorizerId || loggedInUser.id,
              userName: authorizerUser.name,
              date: new Date().toISOString(),
              note: `Direct Stock-In (${initialStockQty}) and immediate store release (${issueQty}) recorded by ${loggedInUser.name}`,
            },
          ],
        };

        transaction.set(reqRef, issuanceRequestData);
      });

      toast({
        title: "Stock-In & Issuance Recorded Successfully",
        description: `Logged initial batch of ${initialStockQty} units. Issued ${issueQty} unit(s) to ${recipientUser?.name}. Current warehouse balance: ${finalWarehouseBalance} units.`,
      });

      resetForm();
      onClose();
      if (onSuccess) onSuccess();
    } catch (error: any) {
      console.error("Stock-in & issue error:", error);
      toast({
        title: "Operation Failed",
        description: error.message || "Could not record stock-in and issuance.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="p-6 pb-4 border-b bg-muted/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <Warehouse className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold">
                Direct Stock-In & Simultaneous Issuance
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Record unrecorded warehouse items and issue them immediately to staff
                with full monthly employee audit tracking.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Mode Selector */}
          <div className="flex items-center gap-2 p-1 bg-muted/60 rounded-xl border">
            <button
              type="button"
              onClick={() => setMode("new")}
              className={cn(
                "flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                mode === "new"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New Unrecorded Item
            </button>
            <button
              type="button"
              onClick={() => setMode("existing")}
              className={cn(
                "flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                mode === "existing"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Package className="w-3.5 h-3.5" />
              Existing Warehouse Item
            </button>
          </div>

          {/* Section 1: Item Information */}
          <div className="space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-primary" />
              1. Material Information
            </h4>

            {mode === "new" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">
                    Material / Item Name <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    placeholder="e.g. Grinding Discs 4.5 inch, Safety Goggles, Engine Oil"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Category</Label>
                  <Select
                    value={newItemCategoryId}
                    onValueChange={setNewItemCategoryId}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select Category" />
                    </SelectTrigger>
                    <SelectContent>
                      {inventoryCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Unit Cost / Price ({getCurrencySymbol(currency)})</Label>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={unitPrice || ""}
                    onChange={(e) => setUnitPrice(parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">
                    Select Existing Stock Item <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={selectedInventoryItemId}
                    onValueChange={(val) => {
                      setSelectedInventoryItemId(val);
                      const it = inventory.find((i) => i.id === val);
                      if (it) setUnitPrice(it.price || 0);
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Search or pick an item..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-56">
                      {inventory.map((item) => (
                        <SelectItem key={item.id} value={item.id} className="text-xs">
                          {item.name} (Stock: {item.quantity})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {activeExistingItem && (
                  <div className="sm:col-span-2 flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border text-xs">
                    <span className="text-muted-foreground">Current Stock in Warehouse:</span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "font-mono font-bold text-xs",
                        activeExistingItem.quantity < 0
                          ? "border-rose-400 text-rose-600 bg-rose-50"
                          : activeExistingItem.quantity === 0
                          ? "border-amber-400 text-amber-600 bg-amber-50"
                          : "border-emerald-400 text-emerald-600 bg-emerald-50"
                      )}
                    >
                      {activeExistingItem.quantity < 0
                        ? `Deficit: ${activeExistingItem.quantity}`
                        : `${activeExistingItem.quantity} units`}
                    </Badge>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Quantities & Stock Calculations */}
          <div className="space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Warehouse className="w-3.5 h-3.5 text-primary" />
              2. Stock-In Count & Issue Quantities
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Physical Stock Found / Received (Stock-In)
                </Label>
                <Input
                  type="number"
                  min={0}
                  value={initialStockQty}
                  onChange={(e) =>
                    setInitialStockQty(parseInt(e.target.value, 10) || 0)
                  }
                  className="h-9 text-xs font-semibold"
                />
                <span className="text-[10px] text-muted-foreground">
                  Total physical units discovered or stocked in.
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">
                  Quantity Issued Immediately (Stock-Out)
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={issueQty}
                  onChange={(e) => setIssueQty(parseInt(e.target.value, 10) || 0)}
                  className="h-9 text-xs font-semibold text-rose-600"
                />
                <span className="text-[10px] text-muted-foreground">
                  Units handed to the employee right now.
                </span>
              </div>
            </div>

            {/* Live Calculation Cards */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <Card className="border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 shadow-none">
                <CardContent className="p-3 text-center">
                  <div className="text-[10px] uppercase font-bold text-blue-600">
                    Stocked In
                  </div>
                  <div className="text-base font-black text-blue-700 mt-0.5">
                    +{initialStockQty}
                  </div>
                </CardContent>
              </Card>

              <Card className="border bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 shadow-none">
                <CardContent className="p-3 text-center">
                  <div className="text-[10px] uppercase font-bold text-rose-600">
                    Issued Out
                  </div>
                  <div className="text-base font-black text-rose-700 mt-0.5">
                    -{issueQty}
                  </div>
                </CardContent>
              </Card>

              <Card
                className={cn(
                  "border shadow-none",
                  finalWarehouseBalance < 0
                    ? "bg-rose-100/60 border-rose-300 dark:bg-rose-950/40"
                    : "bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20"
                )}
              >
                <CardContent className="p-3 text-center">
                  <div
                    className={cn(
                      "text-[10px] uppercase font-bold",
                      finalWarehouseBalance < 0
                        ? "text-rose-700"
                        : "text-emerald-600"
                    )}
                  >
                    Remaining Left
                  </div>
                  <div
                    className={cn(
                      "text-base font-black mt-0.5",
                      finalWarehouseBalance < 0
                        ? "text-rose-700 font-mono"
                        : "text-emerald-700"
                    )}
                  >
                    {finalWarehouseBalance} units
                  </div>
                </CardContent>
              </Card>
            </div>

            {finalWarehouseBalance < 0 && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>
                  Notice: Quantity issued exceeds current stock. Item will record a warehouse
                  deficit of {finalWarehouseBalance} units.
                </span>
              </div>
            )}
          </div>

          {/* Section 3: Employee Issuance & Audit Details */}
          <div className="space-y-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-primary" />
              3. Employee & Audit Information (Monthly Tracking)
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label className="text-xs">
                  Issued To (Employee / Staff) <span className="text-rose-500">*</span>
                </Label>
                <Select value={recipientId} onValueChange={setRecipientId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select Employee..." />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        {u.name} ({u.department})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Authorized By (Verbal / Management)</Label>
                <Select value={authorizerId} onValueChange={setAuthorizerId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Who authorized this?" />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        {u.name} ({u.department})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Job / Purpose Association</Label>
                <Select value={jobOrderId} onValueChange={setJobOrderId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-56">
                    <SelectItem value="GENERAL_EXPENSE" className="text-xs">
                      General / Operational Use
                    </SelectItem>
                    {jobOrders.map((j) => (
                      <SelectItem key={j.id} value={j.id} className="text-xs">
                        #{j.jobOrderNumber} - {j.customerName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Issue Date</Label>
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">Description / Notes</Label>
                <Textarea
                  placeholder="e.g. Discovered 10 units in Store Rack B; issued 2 units to John for welding machine repair."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="text-xs resize-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <DialogFooter className="p-4 border-t bg-muted/20 flex flex-row items-center justify-between">
          <div className="text-xs text-muted-foreground hidden sm:block">
            Creates Inventory record & Completed store release.
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
              className="text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="text-xs h-9 gap-1.5 font-bold"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Recording...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Record Stock-In & Issue
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
