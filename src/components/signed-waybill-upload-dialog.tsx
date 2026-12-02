"use client";

import React, { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { doc, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile } from "@/lib/firebase-storage";
import { sanitizeFirestoreData } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  DocumentReference,
  GeneratedDocumentRecord,
  JobMovement,
  JobOrder,
  JobOrderItem,
  getClientDeliveryWaybills,
  getSignedCustomerWaybills,
  getEffectiveItemCustomerDeliveredQty,
  resolveCompletedItemRemark,
} from "@/lib/types";
import { inferDocumentMimeType } from "@/lib/pdf-merge-utils";
import { MultiDocumentPreviewModal, PreviewableDocItem } from "@/components/multi-document-preview-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle, Eye, FileCheck, Loader2, PlusCircle, Truck, Upload, X } from "lucide-react";

const uid = () => `wb_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

export interface SignedWaybillUploadDialogProps {
  isOpen: boolean;
  onClose: () => void;
  jobOrder: JobOrder | null;
  initialTargetWaybill?: GeneratedDocumentRecord | null;
  businessId?: string;
  loggedInUserName?: string;
  onJobOrderUpdated: (updatedJob: JobOrder) => void;
  onPreviewDocument?: (docRef: DocumentReference | string) => void;
  onPreviewDocuments?: (docRefs: (DocumentReference | string)[], initialIndex?: number) => void;
}

export function SignedWaybillUploadDialog({
  isOpen,
  onClose,
  jobOrder,
  initialTargetWaybill = null,
  businessId,
  loggedInUserName = "Staff",
  onJobOrderUpdated,
  onPreviewDocument,
  onPreviewDocuments,
}: SignedWaybillUploadDialogProps) {
  const { toast } = useToast();

  const clientWaybills = useMemo(() => getClientDeliveryWaybills(jobOrder), [jobOrder]);
  const hasExistingWaybills = clientWaybills.length > 0;

  // 'attach' appends signed copy to an existing customer waybill tranche;
  // 'create' creates a brand-new customer waybill tranche from selected items & quantities and attaches the signed copy.
  const [mode, setMode] = useState<"attach" | "create">("create");
  const [selectedWaybillId, setSelectedWaybillId] = useState<string>("");
  const [selectedItems, setSelectedItems] = useState<Record<string, boolean>>({});
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [waybillNumberInput, setWaybillNumberInput] = useState<string>("");
  const [remarkInput, setRemarkInput] = useState<string>("Delivered to customer (Signed Waybill uploaded).");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isLocalPreviewOpen, setIsLocalPreviewOpen] = useState<boolean>(false);
  const [localPreviewIndex, setLocalPreviewIndex] = useState<number>(0);
  const [localPreviewItems, setLocalPreviewItems] = useState<PreviewableDocItem[]>([]);

  useEffect(() => {
    const items: PreviewableDocItem[] = selectedFiles.map((file) => ({
      url: URL.createObjectURL(file),
      name: file.name,
      type: inferDocumentMimeType(file.name, file.type),
    }));
    setLocalPreviewItems(items);
    return () => {
      items.forEach((it) => URL.revokeObjectURL(it.url));
    };
  }, [selectedFiles]);

  const undeliveredItems = useMemo(() => {
    if (!jobOrder) return [];
    return (jobOrder.items || [])
      .map((item) => {
        const delivered = getEffectiveItemCustomerDeliveredQty(jobOrder, item);
        const totalQty = item.quantity || 1;
        const remaining = Math.max(0, totalQty - delivered);
        return { item, delivered, totalQty, remaining };
      })
      .filter((entry) => entry.remaining > 0);
  }, [jobOrder]);

  useEffect(() => {
    if (!isOpen || !jobOrder) return;

    setSelectedFiles([]);
    setUploadProgress(0);

    const existingWbs = getClientDeliveryWaybills(jobOrder);
    const firstUnsigned = existingWbs.find((w) => !w.signedWaybillDocument);
    const hasUndelivered = (jobOrder.items || []).some(
      (it) => (it.quantity || 1) - getEffectiveItemCustomerDeliveredQty(jobOrder, it) > 0
    );

    if (initialTargetWaybill) {
      setMode("attach");
      setSelectedWaybillId(initialTargetWaybill.id);
    } else if (firstUnsigned || (existingWbs.length > 0 && !hasUndelivered)) {
      setMode("attach");
      setSelectedWaybillId((firstUnsigned || existingWbs[existingWbs.length - 1]).id);
    } else {
      setMode("create");
      setSelectedWaybillId("");
    }

    // Initialize item checklist & remaining undelivered quantities ONLY for undelivered items
    const initSelected: Record<string, boolean> = {};
    const initQtys: Record<string, number> = {};

    (jobOrder.items || []).forEach((it) => {
      const delivered = getEffectiveItemCustomerDeliveredQty(jobOrder, it);
      const remaining = Math.max(0, (it.quantity || 1) - delivered);
      if (remaining > 0) {
        initSelected[it.id] = false;
        initQtys[it.id] = remaining;
      } else {
        initSelected[it.id] = false;
        initQtys[it.id] = 0;
      }
    });

    setSelectedItems(initSelected);
    setItemQuantities(initQtys);
    setWaybillNumberInput(`WB-${jobOrder.jobOrderNumber}-${existingWbs.length + 1}`);
    setRemarkInput("Delivered to customer (Signed Waybill uploaded).");
  }, [isOpen, jobOrder, initialTargetWaybill]);

  const activeTargetWaybill = useMemo(
    () => clientWaybills.find((w) => w.id === selectedWaybillId) || null,
    [clientWaybills, selectedWaybillId]
  );

  const selectedItemsList = useMemo(() => {
    if (!jobOrder) return [];
    return undeliveredItems
      .filter(({ item }) => selectedItems[item.id])
      .map(({ item, remaining }) => ({
        ...item,
        quantity: Math.max(1, Math.min(remaining, itemQuantities[item.id] || remaining)),
      }));
  }, [jobOrder, undeliveredItems, selectedItems, itemQuantities]);

  const handleToggleItem = (itemId: string) => {
    setSelectedItems((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  const handleQtyChange = (itemId: string, maxQty: number, valStr: string) => {
    const parsed = parseInt(valStr, 10);
    const clamped = isNaN(parsed) ? 1 : Math.max(1, Math.min(maxQty, parsed));
    setItemQuantities((prev) => ({ ...prev, [itemId]: clamped }));
  };

  const handleConfirmUpload = async () => {
    if (!jobOrder || !businessId) return;
    if (selectedFiles.length === 0) {
      toast({
        title: "Signed Waybill File Required",
        description: "Please select one or more scanned or photographed signed waybill documents.",
        variant: "destructive",
      });
      return;
    }

    if (mode === "attach" && !activeTargetWaybill) {
      toast({
        title: "Select Waybill Tranche",
        description: "Please select which generated customer waybill this signed copy belongs to.",
        variant: "destructive",
      });
      return;
    }

    if (mode === "create" && selectedItemsList.length === 0) {
      toast({
        title: "Select Items & Quantities",
        description: "Please select at least one undelivered item and quantity shown on the signed waybill.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);

    try {
      const folder = `signed_waybills/${jobOrder.jobOrderNumber}`;
      const nowIso = new Date().toISOString();
      const targetId =
        mode === "attach" && activeTargetWaybill
          ? activeTargetWaybill.id
          : `gen_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      const trancheIndex = clientWaybills.length + 1;
      const docNumber =
        mode === "attach" && activeTargetWaybill
          ? activeTargetWaybill.documentNumber || undefined
          : waybillNumberInput.trim() || `WB-${jobOrder.jobOrderNumber}-${trancheIndex}`;

      const uploadedDocs: DocumentReference[] = [];
      for (let idx = 0; idx < selectedFiles.length; idx++) {
        const file = selectedFiles[idx];
        const safeFileName = `${Date.now()}_${idx + 1}-${file.name}`;
        const renamedFile = new File([file], safeFileName, { type: file.type });
        const filePath = `${folder}/${safeFileName}`;

        await uploadFile(businessId, folder, renamedFile, (pct) => {
          const overall = Math.round(((idx + pct / 100) / selectedFiles.length) * 100);
          setUploadProgress(overall);
        });

        uploadedDocs.push({
          path: filePath,
          name: file.name,
          isPrivate: false,
          source: "upload",
          waybillId: targetId,
          waybillNumber: docNumber,
          uploadedAt: nowIso,
          uploadedBy: loggedInUserName,
        });
      }

      const primaryDocRef = uploadedDocs[0];

      if (mode === "attach" && activeTargetWaybill) {
        const updatedHistory = (jobOrder.generatedHistory || []).map((rec) =>
          rec.id === activeTargetWaybill.id
            ? { ...rec, signedWaybillDocument: primaryDocRef }
            : rec
        );

        const prevSignedList = (jobOrder.signedWaybillDocuments || []).filter(
          (d) => d.waybillId !== activeTargetWaybill.id && d.path !== activeTargetWaybill.signedWaybillDocument?.path
        );
        const updatedSignedDocs = [...prevSignedList, ...uploadedDocs];

        const updatePayload = sanitizeFirestoreData({
          generatedHistory: updatedHistory,
          signedWaybillDocuments: updatedSignedDocs,
        });

        await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);
        onJobOrderUpdated({ ...jobOrder, ...updatePayload });

        toast({
          title: "Signed Waybill Uploaded",
          description: `${uploadedDocs.length} signed file(s) attached to Waybill #${activeTargetWaybill.documentNumber || activeTargetWaybill.id}.`,
        });
      } else {
        // Auto-create customer delivery waybill record + movement + update delivered & completed quantities
        const newWaybillId = targetId;
        const resolvedDocNumber = docNumber || `WB-${jobOrder.jobOrderNumber}-${trancheIndex}`;
        const trancheSuffix = `WB${trancheIndex}`;

        const stockDeductions: { inventoryItemId: string; deductQty: number }[] = [];

        const updatedItems: JobOrderItem[] = (jobOrder.items || []).map((jobItem) => {
          const line = selectedItemsList.find((s) => s.id === jobItem.id);
          if (!line) return jobItem;

          const prevDelivered = jobItem.waybilledQuantity ?? (jobItem.waybilled ? jobItem.quantity : 0);
          const newDelivered = Math.min(jobItem.quantity, prevDelivered + line.quantity);
          const isFullyDelivered = newDelivered >= jobItem.quantity;

          const prevCompleted = jobItem.completedQuantity ?? (jobItem.isCompleted ? jobItem.quantity : 0);
          const nextCompleted = Math.min(jobItem.quantity, Math.max(prevCompleted, newDelivered));
          const isItemCompleted = nextCompleted >= jobItem.quantity;

          let nextStockDeducted =
            jobItem.stockDeductedQuantity ?? (jobOrder.status === "Rented Out" ? jobItem.quantity : 0);
          if (jobOrder.type === "Rental" && jobItem.inventoryItemId) {
            const newlyDeducted = Math.max(0, newDelivered - nextStockDeducted);
            if (newlyDeducted > 0) {
              stockDeductions.push({ inventoryItemId: jobItem.inventoryItemId, deductQty: newlyDeducted });
              nextStockDeducted += newlyDeducted;
            }
          }

          return {
            ...jobItem,
            waybilledQuantity: newDelivered,
            waybilled: isFullyDelivered,
            completedQuantity: nextCompleted,
            isCompleted: isItemCompleted,
            remark: isItemCompleted ? resolveCompletedItemRemark(jobItem.remark) : jobItem.remark,
            ...(jobOrder.type === "Rental" && isItemCompleted ? { preRentalInspected: true } : {}),
            ...(jobOrder.type === "Rental" ? { stockDeductedQuantity: nextStockDeducted } : {}),
          };
        });

        const snapshotItems = selectedItemsList.map((it) => {
          const clean: Record<string, any> = { ...it };
          for (const [k, v] of Object.entries(clean)) {
            if (v === undefined) clean[k] = null;
          }
          return clean as JobOrderItem;
        });

        const newWaybillRecord: GeneratedDocumentRecord = {
          id: newWaybillId,
          type: "Waybill",
          date: nowIso,
          generatedById: null,
          generatedByName: loggedInUserName,
          documentNumber: resolvedDocNumber,
          items: snapshotItems,
          totalItemsInJob: (jobOrder.items || []).length,
          recipientType: "Customer",
          recipientName: jobOrder.customerName,
          recipientAddress: jobOrder.customerAddress || null,
          remark: remarkInput.trim() || "Signed Waybill uploaded directly",
          action: "Saved",
          waybillTrancheSuffix: trancheSuffix,
          signedWaybillDocument: primaryDocRef,
          jobOrderSnapshot: {
            id: jobOrder.id,
            jobOrderNumber: jobOrder.jobOrderNumber,
            type: jobOrder.type,
            customerName: jobOrder.customerName,
            customerAddress: jobOrder.customerAddress || undefined,
            contactPerson: jobOrder.contactPerson || undefined,
            items: snapshotItems,
          },
        };

        const movement: JobMovement = {
          id: uid(),
          waybillId: newWaybillId,
          date: nowIso,
          type: "Customer",
          recipientName: jobOrder.customerName,
          recipientAddress: jobOrder.customerAddress || "N/A",
          details: remarkInput.trim() || `Delivered to customer (Signed Waybill uploaded: ${selectedFiles.map((f) => f.name).join(", ")}).`,
          items: selectedItemsList.map((i) => `${i.description} (Qty: ${i.quantity})`),
          itemDetails: selectedItemsList.map((i) => ({ id: i.id, quantity: i.quantity || 1 })),
        };

        const allItemsDelivered = updatedItems.every(
          (i) => (i.waybilledQuantity ?? (i.waybilled ? i.quantity : 0)) >= i.quantity
        );
        const nextStatus: JobOrder["status"] = allItemsDelivered
          ? jobOrder.type === "Rental"
            ? "Rented Out"
            : "Completed"
          : jobOrder.status;

        const updatedHistory = [...(jobOrder.generatedHistory || []), newWaybillRecord];
        const updatedMovements = [...(jobOrder.movements || []), movement];
        const updatedSignedDocs = [...(jobOrder.signedWaybillDocuments || []), ...uploadedDocs];

        const updatePayload = sanitizeFirestoreData({
          items: updatedItems,
          generatedHistory: updatedHistory,
          movements: updatedMovements,
          signedWaybillDocuments: updatedSignedDocs,
          status: nextStatus,
        });

        await updateDoc(doc(db, "job_orders", jobOrder.id), updatePayload);

        if (stockDeductions.length > 0) {
          try {
            await runTransaction(db, async (tx) => {
              const reads = await Promise.all(
                stockDeductions.map(async (sd) => {
                  const invRef = doc(db, "inventory", sd.inventoryItemId);
                  const snap = await tx.get(invRef);
                  return { invRef, snap, deductQty: sd.deductQty };
                })
              );
              reads.forEach(({ invRef, snap, deductQty }) => {
                if (snap.exists()) {
                  const curr = Number(snap.data().quantity) || 0;
                  tx.update(invRef, { quantity: curr - deductQty });
                }
              });
            });
          } catch (invErr) {
            console.error("Failed to deduct rental stock on signed waybill upload:", invErr);
          }
        }

        onJobOrderUpdated({ ...jobOrder, ...updatePayload });

        toast({
          title: "Waybill Recorded & Signed Copy Uploaded",
          description: `Generated Customer Waybill #${resolvedDocNumber} for ${selectedItemsList.length} item(s) with ${uploadedDocs.length} signed file(s).`,
        });
      }

      onClose();
    } catch (err: any) {
      console.error("Signed waybill upload error:", err);
      toast({
        title: "Signed Waybill Upload Failed",
        description: err?.message || "Could not upload signed waybill.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
      setUploadProgress(0);
    }
  };

  if (!jobOrder) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[96vw] sm:w-[92vw] md:max-w-2xl max-h-[90vh] overflow-hidden flex flex-col z-[80]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-emerald-600" />
            <span>Upload Signed Customer Waybill</span>
          </DialogTitle>
          <DialogDescription>
            Upload the sender &amp; receiver signed delivery waybill for{" "}
            <strong className="text-foreground">#{jobOrder.jobOrderNumber}</strong> ({jobOrder.customerName}).
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto py-3 pr-1 space-y-4 text-sm">
          {/* Mode selector when existing customer waybills exist */}
          {!initialTargetWaybill && hasExistingWaybills && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("attach")}
                className={`p-2.5 rounded-md border text-left transition-colors text-xs ${
                  mode === "attach"
                    ? "border-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/30 ring-1 ring-emerald-600"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <FileCheck className="h-3.5 w-3.5" />
                  <span>Attach to Existing Waybill ({clientWaybills.length})</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Select a generated waybill tranche to attach its signed proof of delivery.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode("create")}
                className={`p-2.5 rounded-md border text-left transition-colors text-xs ${
                  mode === "create"
                    ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/30 ring-1 ring-blue-600"
                    : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="font-semibold flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>New Tranche / Unlisted Waybill</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Select items &amp; quantities manually and generate a new waybill record.
                </p>
              </button>
            </div>
          )}

          {mode === "attach" && hasExistingWaybills ? (
            <div className="space-y-2.5">
              <Label className="text-xs font-semibold">Select Customer Waybill Tranche:</Label>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {clientWaybills.map((wb, idx) => {
                  const isSelected = wb.id === selectedWaybillId;
                  const trancheSignedDocs = getSignedCustomerWaybills(jobOrder, wb.id).docs;
                  const alreadySigned = trancheSignedDocs.length > 0;
                  return (
                    <div
                      key={wb.id}
                      onClick={() => !initialTargetWaybill && setSelectedWaybillId(wb.id)}
                      className={`p-3 rounded-lg border transition-colors ${
                        !initialTargetWaybill ? "cursor-pointer" : ""
                      } ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30"
                          : "bg-card hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px] font-bold bg-blue-50 text-blue-800 border-blue-300">
                            Tranche #{idx + 1}
                          </Badge>
                          <span className="font-mono font-semibold text-xs">
                            {wb.documentNumber || `WB-${jobOrder.jobOrderNumber}-${idx + 1}`}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {format(new Date(wb.date), "MMM d, yyyy")}
                          </span>
                        </div>
                        {alreadySigned ? (
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px] bg-emerald-100 text-emerald-800 border-emerald-300 gap-1">
                              <CheckCircle className="h-3 w-3" />
                              {trancheSignedDocs.length > 1
                                ? `${trancheSignedDocs.length} Signed Copies Attached`
                                : "Signed Copy Attached"}
                            </Badge>
                            {(onPreviewDocuments || onPreviewDocument) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px]"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onPreviewDocuments) {
                                    onPreviewDocuments(trancheSignedDocs, 0);
                                  } else {
                                    onPreviewDocument?.(trancheSignedDocs[0]);
                                  }
                                }}
                              >
                                <Eye className="h-3 w-3 mr-1" />
                                {trancheSignedDocs.length > 1 ? `View (${trancheSignedDocs.length})` : "View"}
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Badge variant="outline" className="text-[10px] border-amber-300 text-amber-800 bg-amber-50">
                            Awaiting Signed Copy
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {(wb.items || []).map((it, itemIdx) => (
                          <Badge key={`${it.id}-${itemIdx}`} variant="secondary" className="text-[10px] font-normal">
                            {it.description} (Qty: {it.quantity})
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              {activeTargetWaybill?.signedWaybillDocument && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Note: Uploading a new file will replace the existing signed copy on this tranche.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {!hasExistingWaybills && (
                <div className="p-2.5 rounded-md border border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200">
                  No Customer Waybill has been generated yet. Select the exact items and quantities shown on the signed physical waybill—uploading will automatically generate the Waybill record and attach this signed copy as proof of delivery.
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="signed-wb-number" className="text-xs font-semibold">
                  Waybill Reference Number
                </Label>
                <Input
                  id="signed-wb-number"
                  value={waybillNumberInput}
                  onChange={(e) => setWaybillNumberInput(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  Select Undelivered Items &amp; Quantities Delivered on This Waybill *
                </Label>
                {undeliveredItems.length > 0 ? (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {undeliveredItems.map(({ item, delivered, totalQty, remaining }, idx) => {
                      const isChecked = Boolean(selectedItems[item.id]);
                      const qtyVal = itemQuantities[item.id] ?? remaining;

                      return (
                        <div
                          key={item.id}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-md border ${
                            isChecked ? "border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20" : "bg-card"
                          }`}
                        >
                          <div className="flex items-start sm:items-center gap-2.5 flex-1 min-w-0">
                            <span className="inline-flex items-center justify-center h-5 min-w-5 px-1.5 rounded bg-muted text-[11px] font-mono font-bold text-foreground shrink-0">
                              {idx + 1}
                            </span>
                            <Checkbox
                              id={`swb-item-${item.id}`}
                              checked={isChecked}
                              onCheckedChange={() => handleToggleItem(item.id)}
                            />
                            <label htmlFor={`swb-item-${item.id}`} className="text-xs font-medium cursor-pointer flex-1 min-w-0">
                              <span className="block truncate">{item.description}</span>
                              <span className="text-[11px] text-muted-foreground font-normal">
                                Ordered: {totalQty} • Already Delivered: {delivered} • Remaining: <strong className="text-foreground">{remaining}</strong>
                              </span>
                            </label>
                          </div>
                          {isChecked && (
                            <div className="flex items-center gap-1.5 pl-6 sm:pl-0 shrink-0">
                              <Label htmlFor={`swb-qty-${item.id}`} className="text-[11px] text-muted-foreground">
                                Qty on Waybill:
                              </Label>
                              <Input
                                id={`swb-qty-${item.id}`}
                                type="number"
                                min={1}
                                max={remaining}
                                value={qtyVal}
                                onChange={(e) => handleQtyChange(item.id, remaining, e.target.value)}
                                className="h-7 w-16 text-xs font-mono text-center"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 rounded-md border border-dashed bg-muted/30 text-center text-xs text-muted-foreground">
                    All items and quantities on this Job Order have already been delivered to the customer.
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="signed-wb-remark" className="text-xs font-semibold">
                  Delivery / Waybill Remark
                </Label>
                <Textarea
                  id="signed-wb-remark"
                  value={remarkInput}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  rows={2}
                  className="text-xs"
                />
              </div>
            </div>
          )}

          {/* Signed file upload input */}
          <div className="space-y-2 pt-2 border-t">
            <Label htmlFor="signed-waybill-file" className="text-xs font-semibold">
              Signed Waybill Scans / Photos (PDF or Images — Multiple Files Allowed) *
            </Label>
            <Input
              id="signed-waybill-file"
              type="file"
              multiple
              accept=".pdf,image/*"
              onChange={(e) => {
                const picked = Array.from(e.target.files || []);
                if (picked.length > 0) {
                  setSelectedFiles((prev) => {
                    const existingKeys = new Set(prev.map((f) => `${f.name}_${f.size}`));
                    const fresh = picked.filter((f) => !existingKeys.has(`${f.name}_${f.size}`));
                    return [...prev, ...fresh];
                  });
                }
                e.target.value = "";
              }}
            />
            {selectedFiles.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {selectedFiles.length} file{selectedFiles.length === 1 ? "" : "s"} ready to upload
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px] gap-1"
                    onClick={() => {
                      setLocalPreviewIndex(0);
                      setIsLocalPreviewOpen(true);
                    }}
                  >
                    <Eye className="h-3 w-3" />
                    <span>{selectedFiles.length > 1 ? `Preview All (${selectedFiles.length})` : "Preview File"}</span>
                  </Button>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {selectedFiles.map((file, fIdx) => (
                    <div key={`${file.name}-${file.size}-${fIdx}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border bg-muted/30 text-xs">
                      <span className="truncate font-medium">
                        {fIdx + 1}. {file.name} <span className="text-[10px] text-muted-foreground font-normal">({(file.size / 1024).toFixed(1)} KB)</span>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setLocalPreviewIndex(fIdx);
                            setIsLocalPreviewOpen(true);
                          }}
                          className="text-muted-foreground hover:text-primary"
                          title={`Preview ${file.name}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== fIdx))}
                          className="text-muted-foreground hover:text-destructive"
                          title="Remove file"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {isSubmitting && uploadProgress > 0 && <Progress value={uploadProgress} />}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirmUpload}
            disabled={isSubmitting || selectedFiles.length === 0 || (mode === "create" && selectedItemsList.length === 0)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>
              {mode === "attach"
                ? `Upload & Attach Signed Waybill${selectedFiles.length > 1 ? ` (${selectedFiles.length})` : ""}`
                : `Generate Waybill & Upload Signed Copy${selectedFiles.length > 1 ? ` (${selectedFiles.length})` : ""}`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>

      <MultiDocumentPreviewModal
        isOpen={isLocalPreviewOpen}
        onOpenChange={setIsLocalPreviewOpen}
        files={localPreviewItems}
        initialIndex={localPreviewIndex}
        title="Selected Signed Waybill Preview"
        zIndexClassName="z-[95]"
      />
    </Dialog>
  );
}
