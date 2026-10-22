"use client";

import React, { useState, useEffect, useMemo } from "react";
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
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  GitMerge,
  Upload,
  FileText,
  Trash2,
  Paperclip,
  CheckCircle2,
  Store,
  DollarSign,
  AlertCircle,
  Plus,
} from "lucide-react";
import { Request, RequestItem, DocumentReference, PaymentStatus } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { db } from "@/lib/firebase";
import { doc, writeBatch } from "firebase/firestore";
import { uploadFile } from "@/lib/firebase-storage";
import { isUserAdmin } from "@/lib/merge-utils";
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

interface MergeRequestsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedRequests: Request[];
  onSuccess?: (mergedRequest: Request) => void;
}

export function MergeRequestsDialog({
  open,
  onOpenChange,
  selectedRequests,
  onSuccess,
}: MergeRequestsDialogProps) {
  const { toast } = useToast();
  const { loggedInUser, currency = "₦", exchangeRates } = useSettings();

  const primaryReq = selectedRequests[0];
  const targetCurrency = primaryReq?.currency || currency || "NGN";
  const targetExchangeRate = primaryReq?.exchangeRate || (exchangeRates && exchangeRates[targetCurrency]) || 1;
  const isTargetForeign = targetCurrency !== currency;
  const targetSym = getCurrencySymbol(targetCurrency);
  const baseSym = getCurrencySymbol(currency);

  // Target request to absorb the others into
  const [targetRequestId, setTargetRequestId] = useState<string>("");
  const [targetPoNumber, setTargetPoNumber] = useState<string>("");
  const [vendorName, setVendorName] = useState<string>("");
  const [vendorAddress, setVendorAddress] = useState<string>("");
  const [requestDate, setRequestDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [description, setDescription] = useState<string>("");
  const [status, setStatus] = useState<Request["status"]>("Approved");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("Fully Paid");
  const [items, setItems] = useState<RequestItem[]>([]);
  const [newReceiptFiles, setNewReceiptFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Administrator authorization check
  const isAdmin = useMemo(() => isUserAdmin(loggedInUser), [loggedInUser]);

  // Initialize form when selectedRequests changes
  useEffect(() => {
    if (!open || selectedRequests.length === 0) return;

    const primary = selectedRequests[0];
    setTargetRequestId(primary.id);
    setTargetPoNumber(primary.purchaseOrderNumber || `PO-${primary.id.substring(0, 8)}`);

    // Detect vendor
    const detectedVendor =
      selectedRequests.find((r) => r.vendorName && r.vendorName.trim() && r.vendorName !== "Various")?.vendorName ||
      primary.vendorName ||
      "";
    setVendorName(detectedVendor);

    const detectedAddress =
      selectedRequests.find((r) => r.vendorAddress && r.vendorAddress.trim())?.vendorAddress ||
      primary.vendorAddress ||
      "";
    setVendorAddress(detectedAddress);

    setRequestDate(primary.date ? format(new Date(primary.date), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));

    // Flatten all items
    const combinedItems: RequestItem[] = selectedRequests.flatMap((r) => {
      if (r.items && r.items.length > 0) {
        return r.items.map((it) => ({
          ...it,
          id: it.id || uid(),
        }));
      }
      // If request has direct cost without detailed items
      return [
        {
          id: uid(),
          name: r.description?.replace(/\[(PENDING VERBAL APPROVAL|FAST REQUEST FULFILLED|VERBAL DISBURSAL)\]/g, "").trim() || "Item",
          quantity: 1,
          price: r.totalCost || 0,
          inventoryItemId: null,
        },
      ];
    });
    setItems(combinedItems);

    // Formulate clean combined description
    const poList = selectedRequests.map((r) => `#${r.purchaseOrderNumber || r.id.substring(0, 8)}`).join(", ");
    const cleanDescs = selectedRequests
      .map((r) =>
        r.description
          ?.replace(/\[(PENDING VERBAL APPROVAL|FAST REQUEST FULFILLED|VERBAL DISBURSAL)\]/g, "")
          ?.trim()
      )
      .filter(Boolean)
      .join("; ");
    setDescription(`[CONSOLIDATED REQUEST] Merged items from (${poList}): ${cleanDescs || "Combined vendor items"}`);

    // If any was completed or approved, default to Approved
    const hasApproved = selectedRequests.some((r) => r.status === "Approved" || r.status === "Completed");
    setStatus(hasApproved ? "Approved" : "Approved");
    setPaymentStatus(hasApproved ? "Fully Paid" : "Fully Paid");
    setNewReceiptFiles([]);
  }, [open, selectedRequests]);

  // Combined Total Cost
  const calculatedTotal = useMemo(() => {
    return items.reduce((acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
  }, [items]);

  // Existing documents from all merged requests
  const existingDocuments = useMemo(() => {
    return selectedRequests.flatMap((r) => r.requestDocuments || []);
  }, [selectedRequests]);

  const handleUpdateItem = (index: number, field: keyof RequestItem, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: uid(),
        name: "",
        quantity: 1,
        price: 0,
        inventoryItemId: null,
      },
    ]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const added = Array.from(e.target.files);
      setNewReceiptFiles((prev) => [...prev, ...added]);
    }
  };

  const handleRemoveNewFile = (idx: number) => {
    setNewReceiptFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Perform Merge Action
  const handleConfirmMerge = async () => {
    if (!isAdmin) {
      toast({
        title: "Access Restricted",
        description: "Only Administrators are permitted to merge requests.",
        variant: "destructive",
      });
      return;
    }

    if (selectedRequests.length < 2) {
      toast({
        title: "Selection Error",
        description: "Please select at least 2 requests to merge.",
        variant: "destructive",
      });
      return;
    }

    if (!vendorName.trim()) {
      toast({
        title: "Vendor Required",
        description: "Please specify the vendor/supplier where the consolidated items were purchased.",
        variant: "destructive",
      });
      return;
    }

    if (items.length === 0) {
      toast({
        title: "Items Required",
        description: "The merged request must contain at least one item.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Upload any new receipt files to Firebase Storage
      const uploadedDocs: DocumentReference[] = [];
      if (newReceiptFiles.length > 0 && loggedInUser?.businessId) {
        for (const file of newReceiptFiles) {
          const folder = "request_documents";
          await uploadFile(loggedInUser.businessId, folder, file, () => {});
          uploadedDocs.push({
            path: `${folder}/${file.name}`,
            isPrivate: false,
          });
        }
      }

      // Combine existing and new documents (remove duplicates by path)
      const allDocsMap = new Map<string, DocumentReference>();
      [...existingDocuments, ...uploadedDocs].forEach((doc) => {
        if (doc && doc.path) allDocsMap.set(doc.path, doc);
      });
      const finalDocuments = Array.from(allDocsMap.values());

      // Find the primary request
      const primaryReq = selectedRequests.find((r) => r.id === targetRequestId) || selectedRequests[0];

      // Retain desk status if any of the merged requests was on the desk
      const isDeskItem = selectedRequests.some((r) => Boolean(r.isDeskItem));
      const deskOrigin = primaryReq.deskOrigin || (selectedRequests.some((r) => r.deskOrigin === "ACCOUNTANT_DESK") ? "ACCOUNTANT_DESK" : "REGISTRY_IMPORT");

      // 2. Prepare merged data payload
      const mergedPayload: Partial<Request> & Record<string, any> = {
        purchaseOrderNumber: targetPoNumber.trim(),
        vendorName: vendorName.trim(),
        vendorAddress: vendorAddress.trim() || null,
        date: new Date(requestDate).toISOString(),
        description: description.trim(),
        items,
        totalCost: calculatedTotal,
        currency: targetCurrency,
        exchangeRate: targetExchangeRate,
        status,
        paymentStatus,
        requestDocuments: finalDocuments,
        isMerged: true,
        mergedFromRequests: selectedRequests.map((r) => ({
          ...r,
          items: r.items ? r.items.map((it) => ({ ...it })) : [],
          payments: r.payments ? r.payments.map((p) => ({ ...p })) : [],
          requestDocuments: r.requestDocuments ? [...r.requestDocuments] : [],
        })),
        isDeskItem,
        deskOrigin,
        isTreated: status === "Approved" || status === "Completed",
        treatedAt: status === "Approved" || status === "Completed" ? new Date().toISOString() : undefined,
      };

      // Strip any undefined keys before sending to Firestore
      const sanitizedPayload: Record<string, any> = {};
      for (const [key, val] of Object.entries(mergedPayload)) {
        if (val !== undefined) {
          sanitizedPayload[key] = val;
        }
      }

      // 3. Atomically update the target request and delete the absorbed requests
      const batch = writeBatch(db);

      // Update the target request doc
      batch.update(doc(db, "requests", targetRequestId), sanitizedPayload);

      // Delete the other absorbed requests
      for (const req of selectedRequests) {
        if (req.id !== targetRequestId) {
          batch.delete(doc(db, "requests", req.id));
        }
      }

      await batch.commit();

      const updatedRequest: Request = {
        ...primaryReq,
        ...mergedPayload,
        id: targetRequestId,
      } as Request;

      toast({
        title: "Requests Successfully Merged!",
        description: `Consolidated ${selectedRequests.length} requests into #${targetPoNumber} (${targetSym} ${calculatedTotal.toLocaleString()}) with ${finalDocuments.length} document(s).`,
      });

      onSuccess?.(updatedRequest);
      onOpenChange(false);
    } catch (err: any) {
      console.error("Error merging requests:", err);
      toast({
        title: "Merge Failed",
        description: err.message || "Failed to merge the selected requests.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open || selectedRequests.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-lg text-indigo-700 dark:text-indigo-400">
              <GitMerge className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Merge {selectedRequests.length} Requests into One
            </DialogTitle>
            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-300">
              Admin Consolidated Action
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            Combine multiple separate requests into a single unified request. All items will be consolidated so you can upload a single vendor receipt/invoice.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-3 -mr-3 max-h-[62vh] space-y-4">
          <div className="space-y-4 pt-1">
            {!isAdmin && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Administrator Access Required:</strong> Only Administrators are authorized to merge requests.
                </span>
              </div>
            )}
            {/* Source Requests Summary Card */}
            <div className="p-3 bg-muted/40 rounded-lg border space-y-2">
              <Label className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                <span>Requests Being Merged ({selectedRequests.length})</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                  Combined Total: {targetSym} {calculatedTotal.toLocaleString()}
                  {isTargetForeign && (
                    <span className="text-xs text-muted-foreground font-normal ml-1">
                      (≈ {baseSym} {convertToBaseCurrency(calculatedTotal, targetCurrency, currency, exchangeRates, targetExchangeRate).baseAmount.toLocaleString()})
                    </span>
                  )}
                </span>
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {selectedRequests.map((req) => {
                  const reqCurr = req.currency || currency || "NGN";
                  const reqRate = req.exchangeRate || (exchangeRates && exchangeRates[reqCurr]) || 1;
                  const isFor = reqCurr !== currency;
                  const sym = getCurrencySymbol(reqCurr);
                  const conv = convertToBaseCurrency(req.totalCost || 0, reqCurr, currency, exchangeRates, reqRate);
                  return (
                    <div
                      key={req.id}
                      className="p-2 bg-card rounded border text-xs space-y-1 relative"
                    >
                      <div className="flex justify-between font-semibold items-baseline gap-2">
                        <span className="text-foreground">#{req.purchaseOrderNumber || req.id.substring(0, 8)}</span>
                        <div className="text-right">
                          <span className="text-rose-600 font-bold">
                            {sym} {(req.totalCost || 0).toLocaleString()}
                          </span>
                          {isFor && (
                            <div className="text-[9px] text-muted-foreground font-normal">
                              ≈ {baseSym} {conv.baseAmount.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {req.vendorName || "Various Vendor"}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {req.description?.replace(/\[(PENDING VERBAL APPROVAL|FAST REQUEST FULFILLED|VERBAL DISBURSAL)\]/g, "").trim() || "Items"}
                      </div>
                      <div className="text-[10px] text-muted-foreground flex items-center justify-between pt-1 border-t">
                        <span>{req.date ? format(new Date(req.date), "dd MMM yyyy") : ""}</span>
                        <Badge variant="secondary" className="text-[9px] py-0 h-4">
                          {req.items?.length || 1} item(s)
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* General Consolidated Information */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Keep / Target PO #</Label>
                <Input
                  value={targetPoNumber}
                  onChange={(e) => setTargetPoNumber(e.target.value)}
                  placeholder="PO-2026-001"
                  className="h-8 text-xs font-mono font-semibold"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Vendor / Store Name *</Label>
                <div className="relative">
                  <Store className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g. Mega Tools Hardware"
                    className="h-8 text-xs pl-8 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Consolidated Date</Label>
                <Input
                  type="date"
                  value={requestDate}
                  onChange={(e) => setRequestDate(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Consolidated Purpose / Description */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Consolidated Description / Notes</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="text-xs resize-none"
                placeholder="Details of all merged items..."
              />
            </div>

            {/* Combined Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">
                  Consolidated Items List ({items.length} items)
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddItem}
                  className="h-7 text-xs gap-1 border-dashed"
                >
                  <Plus className="h-3 w-3" /> Add Item
                </Button>
              </div>

              <div className="border rounded-md overflow-x-auto bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="text-xs">
                      <TableHead className="min-w-[220px]">Item Description</TableHead>
                      <TableHead className="w-24 text-right">Qty</TableHead>
                      <TableHead className="w-32 text-right">Unit Price ({targetSym})</TableHead>
                      <TableHead className="w-32 text-right">Subtotal ({targetSym})</TableHead>
                      <TableHead className="w-12 text-center"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((it, idx) => {
                      const subtotal = (Number(it.price) || 0) * (Number(it.quantity) || 1);
                      return (
                        <TableRow key={it.id || idx}>
                          <TableCell className="p-2">
                            <Input
                              value={it.name || ""}
                              onChange={(e) => handleUpdateItem(idx, "name", e.target.value)}
                              placeholder="e.g. Cutting Stone"
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="p-2 text-right">
                            <Input
                              type="number"
                              min="1"
                              value={it.quantity ?? 1}
                              onChange={(e) => handleUpdateItem(idx, "quantity", Number(e.target.value))}
                              className="h-7 text-xs text-right w-20 ml-auto"
                            />
                          </TableCell>
                          <TableCell className="p-2 text-right">
                            <Input
                              type="number"
                              min="0"
                              value={it.price ?? 0}
                              onChange={(e) => handleUpdateItem(idx, "price", Number(e.target.value))}
                              className="h-7 text-xs text-right w-28 ml-auto"
                            />
                          </TableCell>
                          <TableCell className="p-2 text-right font-semibold text-xs whitespace-nowrap">
                            {targetSym} {subtotal.toLocaleString()}
                          </TableCell>
                          <TableCell className="p-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              onClick={() => handleRemoveItem(idx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* Single Receipt / Invoice Upload Section */}
            <div className="p-3 border rounded-lg bg-indigo-50/20 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/50 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5 text-indigo-600" />
                    Consolidated Receipt / Invoice Document
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Upload the single receipt or invoice given by the vendor covering all {items.length} items.
                  </p>
                </div>
                <label className="cursor-pointer">
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="flex items-center gap-1 text-xs bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-md font-medium shadow-sm transition-colors">
                    <Upload className="h-3.5 w-3.5" /> Browse Receipt
                  </div>
                </label>
              </div>

              {/* Uploaded File Chips */}
              {newReceiptFiles.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {newReceiptFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 px-2.5 py-1 bg-background border rounded-md text-xs font-medium"
                    >
                      <FileText className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="max-w-[160px] truncate">{file.name}</span>
                      <span className="text-[10px] text-muted-foreground">
                        ({(file.size / 1024).toFixed(0)} KB)
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveNewFile(idx)}
                        className="text-muted-foreground hover:text-destructive ml-1"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Already attached documents from merged requests */}
              {existingDocuments.length > 0 && (
                <div className="text-[11px] text-muted-foreground flex items-center gap-1 pt-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  <span>{existingDocuments.length} existing document(s) from selected requests will be preserved.</span>
                </div>
              )}
            </div>

            {/* Status & Fulfillment Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Approval Status</Label>
                <Select value={status} onValueChange={(val: any) => setStatus(val)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Approved">Approved (Fulfilled)</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Pending">Pending Approval</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Payment Status</Label>
                <Select value={paymentStatus} onValueChange={(val: any) => setPaymentStatus(val)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                    <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                    <SelectItem value="Unpaid">Unpaid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
            <span>
              The other {selectedRequests.length - 1} separate requests will be deleted and absorbed into <strong>#{targetPoNumber}</strong>.
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSubmitting || items.length === 0 || !isAdmin}
              onClick={handleConfirmMerge}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
            >
              <GitMerge className="h-4 w-4" />
              {isSubmitting ? "Merging..." : `Confirm Merge (${targetSym} ${calculatedTotal.toLocaleString()})`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
