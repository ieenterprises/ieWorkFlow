"use client";

import React, { useEffect, useState } from "react";
import { collection, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { getCurrencySymbol, SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { Request, RequestItem } from "@/lib/types";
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
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, PlusCircle, Trash2 } from "lucide-react";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

interface DashboardNewRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (createdRequest: Request) => void;
}

export function DashboardNewRequestModal({
  isOpen,
  onClose,
  onCreated,
}: DashboardNewRequestModalProps) {
  const {
    loggedInUser,
    users,
    requests,
    jobOrders,
    suppliers,
    currency,
    exchangeRates,
  } = useSettings();
  const { toast } = useToast();

  const [requestAssociation, setRequestAssociation] = useState<string>("GENERAL_EXPENSE");
  const [jobOrderId, setJobOrderId] = useState<string>("");
  const [vendorId, setVendorId] = useState<string>("");
  const [requestedById, setRequestedById] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [selectedCurrency, setSelectedCurrency] = useState<string>(currency || "NGN");
  const [isDirectAmount, setIsDirectAmount] = useState<boolean>(false);
  const [directAmount, setDirectAmount] = useState<string>("0");
  const [items, setItems] = useState<RequestItem[]>([
    { id: uid(), name: "", quantity: 1, uom: "EA", price: 0, inventoryItemId: null },
  ]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRequestAssociation("GENERAL_EXPENSE");
    setJobOrderId("");
    setVendorId("");
    setRequestedById(loggedInUser?.id || "");
    setDescription("");
    setSelectedCurrency(currency || "NGN");
    setIsDirectAmount(false);
    setDirectAmount("0");
    setItems([{ id: uid(), name: "", quantity: 1, uom: "EA", price: 0, inventoryItemId: null }]);
  }, [isOpen, loggedInUser?.id, currency]);

  const isFromStock = requestAssociation === "FROM_STOCK";
  const isForStock = requestAssociation === "FOR_STOCK";
  const isNonCurrentAsset = requestAssociation === "NON_CURRENT_ASSET";

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { id: uid(), name: "", quantity: 1, uom: "EA", price: 0, inventoryItemId: null },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev));
  };

  const handleItemChange = (id: string, field: keyof RequestItem, value: string | number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  const itemsTotal = items.reduce(
    (sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 1),
    0
  );
  const sym = getCurrencySymbol(selectedCurrency);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInUser?.businessId) {
      toast({ title: "Error", description: "User or business not identified.", variant: "destructive" });
      return;
    }
    if (!description.trim()) {
      toast({ title: "Description Required", description: "Please enter a brief description.", variant: "destructive" });
      return;
    }

    let finalItems: RequestItem[] = [];
    let finalTotalCost = 0;

    if (isDirectAmount) {
      finalTotalCost = isFromStock ? 0 : Math.max(0, Number(directAmount) || 0);
      finalItems = [
        {
          id: uid(),
          name: description.trim(),
          quantity: 1,
          uom: "EA",
          price: finalTotalCost,
          inventoryItemId: null,
        },
      ];
    } else {
      finalItems = items
        .map((it) => ({
          ...it,
          name: (it.name || "").trim(),
          quantity: Math.max(1, Number(it.quantity) || 1),
          price: isFromStock ? 0 : Math.max(0, Number(it.price) || 0),
          uom: (it.uom || "EA").trim() || "EA",
        }))
        .filter((it) => it.name.length > 0);

      if (finalItems.length === 0) {
        toast({ title: "Items Required", description: "Please enter at least one item.", variant: "destructive" });
        return;
      }
      finalTotalCost = isFromStock
        ? 0
        : finalItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
    }

    const matchedSupplier = vendorId ? suppliers.find((s) => s.id === vendorId) : null;
    const reqDate = new Date().toISOString();
    const poNumber = generatePurchaseOrderNumber({
      date: reqDate,
      existingRequests: requests,
    });

    const newRequestPayload: Omit<Request, "id"> = {
      purchaseOrderNumber: poNumber,
      requestAssociation,
      jobOrderId:
        isNonCurrentAsset || isForStock
          ? isNonCurrentAsset
            ? "NON_CURRENT_ASSET"
            : "FOR_STOCK"
          : isFromStock
          ? jobOrderId || "FROM_STOCK"
          : jobOrderId || "GENERAL_EXPENSE",
      requestedById: requestedById || loggedInUser.id,
      createdBy: loggedInUser.id,
      assignedToIds: [],
      vendorId: isFromStock ? "" : matchedSupplier?.id || "",
      vendorName: isFromStock ? "—" : matchedSupplier?.name || "",
      vendorAddress: isFromStock ? "" : matchedSupplier?.address || "",
      vendorContactPerson: isFromStock ? null : matchedSupplier?.contactPerson || null,
      vendorEmail: isFromStock ? null : matchedSupplier?.email || null,
      vendorPhone: isFromStock ? null : matchedSupplier?.phone || null,
      vendorCode: isFromStock ? null : matchedSupplier?.vendorCode || null,
      date: reqDate,
      status: "Pending",
      workflowStage: "request",
      paymentStatus: isFromStock ? ("—" as any) : "Unpaid",
      payments: [],
      currency: selectedCurrency,
      exchangeRate: exchangeRates?.[selectedCurrency] || 1,
      rateDate: reqDate,
      isRateLocked: true,
      items: finalItems,
      totalCost: finalTotalCost,
      description: description.trim(),
      isStockRequisition: isFromStock,
      isPurchaseForStock: isForStock,
      isMovedFromStock: false,
      isMovedToInventory: isNonCurrentAsset,
      businessId: loggedInUser.businessId,
      requestDocuments: [],
      approvals: [],
    };

    setIsSaving(true);
    try {
      const docRef = await addDoc(collection(db, "requests"), newRequestPayload);
      const created: Request = { id: docRef.id, ...newRequestPayload };
      toast({
        title: "Request Created",
        description: `Request #${poNumber} added to My Request. Click "Move for Review" when ready to send it for review.`,
      });
      onClose();
      onCreated?.(created);
    } catch (err: any) {
      toast({
        title: "Error Creating Request",
        description: err.message || "Could not create request.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !isSaving) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSave}>
          <DialogHeader>
            <DialogTitle>New Request / Requisition</DialogTitle>
            <DialogDescription>
              Create a new request. Once saved, click <strong>Move for Review</strong> in the My Request table to route it to a reviewer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Request Type</Label>
                <Select value={requestAssociation} onValueChange={setRequestAssociation}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GENERAL_EXPENSE">General Expense / Purchase</SelectItem>
                    <SelectItem value="FOR_STOCK">For Stock (Restocking)</SelectItem>
                    <SelectItem value="FROM_STOCK">From Stock (Store Issue)</SelectItem>
                    <SelectItem value="NON_CURRENT_ASSET">Non-Current Asset (CAPEX)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Requesting For</Label>
                <Select value={requestedById || loggedInUser?.id || ""} onValueChange={setRequestedById}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select requester..." />
                  </SelectTrigger>
                  <SelectContent>
                    {loggedInUser && (
                      <SelectItem value={loggedInUser.id}>Myself ({loggedInUser.name})</SelectItem>
                    )}
                    {users
                      .filter((u) => u.id !== loggedInUser?.id)
                      .map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name} {u.department ? `(${u.department})` : ""}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!isForStock && !isNonCurrentAsset && (
              <div className="space-y-1.5">
                <Label>Linked Job Order (Optional)</Label>
                <Select value={jobOrderId || "NONE"} onValueChange={(v) => setJobOrderId(v === "NONE" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="None (No Job Linked)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">None (No Job Linked)</SelectItem>
                    {jobOrders.map((jo) => (
                      <SelectItem key={jo.id} value={jo.id}>
                        #{jo.jobOrderNumber} — {jo.customerName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!isFromStock && (
                <div className="space-y-1.5">
                  <Label>Supplier / Vendor (Optional)</Label>
                  <Select value={vendorId || "NONE"} onValueChange={(v) => setVendorId(v === "NONE" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select supplier..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">— Unassigned / Select Later —</SelectItem>
                      {suppliers.map((sup) => (
                        <SelectItem key={sup.id} value={sup.id}>
                          {sup.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select value={selectedCurrency} onValueChange={setSelectedCurrency}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dash-req-description">Description *</Label>
              <Textarea
                id="dash-req-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly describe what is being requested..."
                required
              />
            </div>

            {!isFromStock && (
              <div className="flex items-center justify-between rounded-md border p-2.5 bg-muted/30">
                <div>
                  <Label htmlFor="dash-direct-amt" className="text-xs font-semibold cursor-pointer">
                    Direct Lump-Sum Amount
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Toggle on if entering a single total without itemizing rows.
                  </p>
                </div>
                <Switch
                  id="dash-direct-amt"
                  checked={isDirectAmount}
                  onCheckedChange={setIsDirectAmount}
                />
              </div>
            )}

            {isDirectAmount && !isFromStock ? (
              <div className="space-y-1.5">
                <Label htmlFor="dash-req-total">Total Amount ({sym})</Label>
                <Input
                  id="dash-req-total"
                  type="number"
                  min={0}
                  step="any"
                  value={directAmount}
                  onChange={(e) => setDirectAmount(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Requested Items *</Label>
                  <Button type="button" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={handleAddItem}>
                    <PlusCircle className="h-3.5 w-3.5" /> Add Item
                  </Button>
                </div>
                <div className="space-y-2">
                  {items.map((it) => (
                    <div key={it.id} className="grid grid-cols-12 gap-2 items-center">
                      <Input
                        className="col-span-5 h-8 text-xs"
                        placeholder="Item description..."
                        value={it.name}
                        onChange={(e) => handleItemChange(it.id, "name", e.target.value)}
                      />
                      <Input
                        className="col-span-2 h-8 text-xs"
                        type="number"
                        min={1}
                        placeholder="Qty"
                        value={it.quantity}
                        onChange={(e) => handleItemChange(it.id, "quantity", Number(e.target.value))}
                      />
                      <Input
                        className="col-span-2 h-8 text-xs"
                        placeholder="UoM"
                        value={it.uom || "EA"}
                        onChange={(e) => handleItemChange(it.id, "uom", e.target.value)}
                      />
                      {!isFromStock && (
                        <Input
                          className="col-span-2 h-8 text-xs"
                          type="number"
                          min={0}
                          step="any"
                          placeholder="Price"
                          value={it.price}
                          onChange={(e) => handleItemChange(it.id, "price", Number(e.target.value))}
                        />
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="col-span-1 h-8 w-8 text-destructive"
                        onClick={() => handleRemoveItem(it.id)}
                        disabled={items.length <= 1}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
                {!isFromStock && (
                  <div className="text-right text-xs font-semibold pt-1">
                    Estimated Total: {sym}
                    {itemsTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
