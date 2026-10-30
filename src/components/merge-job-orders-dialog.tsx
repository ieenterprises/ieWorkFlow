"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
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
  DollarSign,
  Plus,
  Loader2,
  Building,
  User,
  Hash,
  Calendar,
  AlertCircle,
} from "lucide-react";
import { JobOrder, JobOrderItem, DocumentReference, PaymentStatus, Payment } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { db } from "@/lib/firebase";
import { doc, writeBatch } from "firebase/firestore";
import { uploadFile } from "@/lib/firebase-storage";
import { Switch } from "@/components/ui/switch";
import { isUserAdmin } from "@/lib/merge-utils";
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";
import { sanitizeFirestoreData } from "@/lib/utils";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

interface MergeJobOrdersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedJobOrders: JobOrder[];
  onSuccess?: (mergedJobOrder: JobOrder) => void;
}

export function MergeJobOrdersDialog({
  open,
  onOpenChange,
  selectedJobOrders,
  onSuccess,
}: MergeJobOrdersDialogProps) {
  const { toast } = useToast();
  const { loggedInUser, currency = "NGN", exchangeRates, setJobOrders } = useSettings();

  // Target job to absorb the others into
  const [targetJobId, setTargetJobId] = useState<string>("");
  const [targetJobOrderNumber, setTargetJobOrderNumber] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerId, setCustomerId] = useState<string>("");
  const [customerAddress, setCustomerAddress] = useState<string>("");
  const [contactPerson, setContactPerson] = useState<string>("");
  const [poNumber, setPoNumber] = useState<string>("");
  const [jobType, setJobType] = useState<JobOrder["type"]>("Order");
  const [status, setStatus] = useState<JobOrder["status"]>("In Progress");
  const [jobDate, setJobDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [deadline, setDeadline] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return format(d, "yyyy-MM-dd");
  });
  const [description, setDescription] = useState<string>("");
  const [generalRemark, setGeneralRemark] = useState<string>("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("Unpaid");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [items, setItems] = useState<JobOrderItem[]>([]);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  const [directAmount, setDirectAmount] = useState<number>(0);
  const [existingDocs, setExistingDocs] = useState<DocumentReference[]>([]);
  const [newUploadedFiles, setNewUploadedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize form when selectedJobOrders changes
  useEffect(() => {
    if (!open || selectedJobOrders.length === 0) return;

    const primary = selectedJobOrders[0];
    setTargetJobId(primary.id);
    setTargetJobOrderNumber(primary.jobOrderNumber || `JO-${primary.id.substring(0, 8)}`);

    // Detect Customer info (pick from jobs that have customerName)
    const detectedCustomerName =
      selectedJobOrders.find((j) => j.customerName && j.customerName.trim())?.customerName ||
      primary.customerName ||
      "";
    setCustomerName(detectedCustomerName);
    setCustomerId(primary.customerId || "");

    const detectedAddress =
      selectedJobOrders.find((j) => j.customerAddress && j.customerAddress.trim())?.customerAddress ||
      primary.customerAddress ||
      "";
    setCustomerAddress(detectedAddress);

    // Combine contact persons
    const detectedContacts = Array.from(
      new Set(
        selectedJobOrders
          .map((j) => j.contactPerson?.trim())
          .filter(Boolean) as string[]
      )
    ).join(", ");
    setContactPerson(detectedContacts || primary.contactPerson || "");

    // Combine PO Numbers
    const combinedPOs = Array.from(
      new Set(
        selectedJobOrders
          .map((j) => j.poNumber?.trim())
          .filter(Boolean) as string[]
      )
    ).join(", ");
    setPoNumber(combinedPOs || primary.poNumber || "");

    setJobType(primary.type || "Order");
    setJobDate(primary.date ? format(new Date(primary.date), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
    setDeadline(primary.deadline ? format(new Date(primary.deadline), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));

    // Combine all items with fresh sequential serial numbers
    let serialCounter = 1;
    const combinedItems: JobOrderItem[] = selectedJobOrders.flatMap((j) => {
      if (j.items && j.items.length > 0) {
        return j.items.map((it) => ({
          ...it,
          id: it.id || uid(),
          serialNumber: String(serialCounter++),
          description: it.description || "Job Item",
          quantity: Number(it.quantity) || 1,
          price: Number(it.price) || 0,
          remark: it.remark || "In Fabrication / Workshop",
          inventoryItemId: it.inventoryItemId || null,
        }));
      }
      return [
        {
          id: uid(),
          serialNumber: String(serialCounter++),
          description: j.description || `Service for Job #${j.jobOrderNumber}`,
          quantity: 1,
          price: Number(j.finalCost) || 0,
          remark: "In Fabrication / Workshop",
          inventoryItemId: null,
        },
      ];
    });
    setItems(combinedItems);

    // Combine description
    const jobNumbersList = selectedJobOrders.map((j) => `#${j.jobOrderNumber || j.id.substring(0, 6)}`).join(", ");
    const cleanDescs = selectedJobOrders
      .map((j) => j.description?.trim())
      .filter(Boolean)
      .join("; ");
    setDescription(`[CONSOLIDATED JOB ORDER] Merged items from (${jobNumbersList}): ${cleanDescs || "Consolidated client scope"}`);
    setGeneralRemark(`Consolidated from: ${jobNumbersList}`);

    // Combine Payments
    const combinedPaymentsMap = new Map<string, Payment>();
    selectedJobOrders.forEach((j) => {
      (j.payments || []).forEach((p) => {
        if (p && p.amount) {
          const uniqueKey = p.id || `${p.date}_${p.amount}_${p.method}`;
          combinedPaymentsMap.set(uniqueKey, p);
        }
      });
    });
    const allPayments = Array.from(combinedPaymentsMap.values());
    setPayments(allPayments);

    // Determine Status & Payment Status
    const totalPaymentsReceived = allPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const itemsTotal = combinedItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);

    if (totalPaymentsReceived >= itemsTotal && itemsTotal > 0) {
      setPaymentStatus("Fully Paid");
    } else if (totalPaymentsReceived > 0) {
      setPaymentStatus("Partially Paid");
    } else {
      setPaymentStatus("Unpaid");
    }

    const allNotStarted = selectedJobOrders.every((j) => j.status === "Not Started");
    const allCompleted = selectedJobOrders.every((j) => j.status === "Completed");
    const initialStatus: JobOrder["status"] = allNotStarted
      ? "Not Started"
      : allCompleted
      ? "Completed"
      : (primary.status || "In Progress");
    setStatus(initialStatus);

    // Existing documents
    const docMap = new Map<string, DocumentReference>();
    selectedJobOrders.forEach((j) => {
      (j.requestDocuments || []).forEach((d) => {
        if (typeof d === "string") {
          docMap.set(d, { path: d, isPrivate: false });
        } else if (d && d.path) {
          docMap.set(d.path, d);
        }
      });
    });
    setExistingDocs(Array.from(docMap.values()));
    setNewUploadedFiles([]);
    setIsDirectAmount(false);
    setDirectAmount(itemsTotal);
  }, [open, selectedJobOrders]);

  // Combined Total Cost
  const calculatedTotal = useMemo(() => {
    if (isDirectAmount) return Number(directAmount) || 0;
    return items.reduce((acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
  }, [items, isDirectAmount, directAmount]);

  // Total Payments Logged
  const totalPaid = useMemo(() => {
    return payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  }, [payments]);

  // Authorization check
  const isAdmin = useMemo(() => isUserAdmin(loggedInUser), [loggedInUser]);

  const primaryJob = useMemo(
    () => selectedJobOrders.find((j) => j.id === targetJobId) || selectedJobOrders[0],
    [selectedJobOrders, targetJobId]
  );
  const targetCurrency = primaryJob?.currency || currency || "NGN";
  const targetExchangeRate = primaryJob?.exchangeRate || (exchangeRates && targetCurrency ? exchangeRates[targetCurrency] : 1) || 1;
  const targetSym = getCurrencySymbol(targetCurrency);
  const baseSym = getCurrencySymbol(currency);
  const isTargetForeign = targetCurrency.toUpperCase() !== currency.toUpperCase();
  const targetConv = useMemo(
    () => convertToBaseCurrency(calculatedTotal, targetCurrency, currency, exchangeRates, targetExchangeRate),
    [calculatedTotal, targetCurrency, currency, exchangeRates, targetExchangeRate]
  );

  const handleUpdateItem = (index: number, field: keyof JobOrderItem, value: any) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      // Re-index serial numbers
      return updated.map((item, idx) => ({ ...item, serialNumber: String(idx + 1) }));
    });
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: uid(),
        serialNumber: String(prev.length + 1),
        description: "",
        quantity: 1,
        price: 0,
        remark: "In Fabrication / Workshop",
        inventoryItemId: null,
      },
    ]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const added = Array.from(e.target.files);
      setNewUploadedFiles((prev) => [...prev, ...added]);
    }
  };

  const handleRemoveNewFile = (idx: number) => {
    setNewUploadedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRemoveExistingDoc = (idx: number) => {
    setExistingDocs((prev) => prev.filter((_, i) => i !== idx));
  };

  // Perform Merge Action
  const handleConfirmMerge = async () => {
    if (!isAdmin) {
      toast({
        title: "Access Restricted",
        description: "Only Administrators are permitted to merge job orders.",
        variant: "destructive",
      });
      return;
    }

    if (selectedJobOrders.length < 2) {
      toast({
        title: "Selection Error",
        description: "Please select at least 2 job orders to merge.",
        variant: "destructive",
      });
      return;
    }

    if (!customerName.trim()) {
      toast({
        title: "Customer Name Required",
        description: "Please specify the customer name for the consolidated job order.",
        variant: "destructive",
      });
      return;
    }

    if (items.length === 0) {
      toast({
        title: "Items Required",
        description: "The merged job order must contain at least one item.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Upload any new files to Firebase Storage
      const uploadedDocs: DocumentReference[] = [];
      if (newUploadedFiles.length > 0 && loggedInUser?.businessId) {
        const folder = `job_orders/${targetJobOrderNumber || "drafts"}`;
        for (const file of newUploadedFiles) {
          await uploadFile(loggedInUser.businessId, folder, file, () => {});
          uploadedDocs.push({
            path: `${folder}/${file.name}`,
            isPrivate: false,
          });
        }
      }

      // Combine existing + newly uploaded documents (deduplicate)
      const allDocsMap = new Map<string, DocumentReference>();
      [...existingDocs, ...uploadedDocs].forEach((doc) => {
        if (doc && doc.path) allDocsMap.set(doc.path, doc);
      });
      const finalDocuments = Array.from(allDocsMap.values());

      // Primary job
      const primaryJob = selectedJobOrders.find((j) => j.id === targetJobId) || selectedJobOrders[0];

      // Clean items
      const cleanItems: JobOrderItem[] = items.map((it, idx) => ({
        id: it.id || uid(),
        serialNumber: String(idx + 1),
        description: it.description?.trim() || "Consolidated Item",
        quantity: Number(it.quantity) || 1,
        price: Number(it.price) || 0,
        remark: it.remark || "In Fabrication / Workshop",
        inventoryItemId: it.inventoryItemId || null,
      }));

      // Retain desk status if any of the merged jobs was on the desk
      const isDeskItem = selectedJobOrders.some((j) => Boolean(j.isDeskItem));
      const deskOrigin =
        primaryJob.deskOrigin ||
        (selectedJobOrders.some((j) => j.deskOrigin === "ACCOUNTANT_DESK") ? "ACCOUNTANT_DESK" : "REGISTRY_IMPORT");

      // 2. Prepare merged payload
      const mergedPayload: Partial<JobOrder> & Record<string, any> = {
        jobOrderNumber: targetJobOrderNumber.trim(),
        customerId: customerId || primaryJob.customerId || "",
        customerName: customerName.trim(),
        customerAddress: customerAddress.trim() || null,
        contactPerson: contactPerson.trim() || undefined,
        poNumber: poNumber.trim() || undefined,
        type: jobType,
        status,
        date: new Date(jobDate).toISOString(),
        deadline: new Date(deadline).toISOString(),
        description: description.trim(),
        generalRemark: generalRemark.trim(),
        items: cleanItems,
        finalCost: calculatedTotal,
        currency: targetCurrency,
        exchangeRate: targetExchangeRate,
        paymentStatus,
        payments,
        requestDocuments: finalDocuments,
        isMerged: true,
        mergedFromJobOrders: selectedJobOrders.map((j) => ({
          ...j,
          items: j.items ? j.items.map((it) => ({ ...it })) : [],
          payments: j.payments ? j.payments.map((p) => ({ ...p })) : [],
          requestDocuments: j.requestDocuments ? [...j.requestDocuments] : [],
        })),
        isDeskItem,
        deskOrigin,
        isTreated: status === "Completed" || paymentStatus === "Fully Paid",
        treatedAt: status === "Completed" || paymentStatus === "Fully Paid" ? new Date().toISOString() : undefined,
      };

      // Strip any undefined keys
      const sanitizedPayload: Record<string, any> = {};
      for (const [key, val] of Object.entries(mergedPayload)) {
        if (val !== undefined) {
          sanitizedPayload[key] = val;
        }
      }

      // 3. Atomically update the target job order and delete the absorbed ones
      const batch = writeBatch(db);

      // Update target job doc
      const safePayload = sanitizeFirestoreData(sanitizedPayload);
      batch.update(doc(db, "job_orders", targetJobId), safePayload);

      // Delete the other absorbed jobs
      for (const job of selectedJobOrders) {
        if (job.id !== targetJobId) {
          batch.delete(doc(db, "job_orders", job.id));
        }
      }

      await batch.commit();

      const updatedJobOrder: JobOrder = {
        ...primaryJob,
        ...mergedPayload,
        id: targetJobId,
      } as JobOrder;

      // Update global settings context
      setJobOrders((prev) => [
        ...prev.filter((j) => !selectedJobOrders.some((sj) => sj.id === j.id)),
        updatedJobOrder,
      ]);

      toast({
        title: "Job Orders Successfully Merged!",
        description: `Consolidated ${selectedJobOrders.length} job orders into #${targetJobOrderNumber} (${targetSym} ${calculatedTotal.toLocaleString()}) with ${cleanItems.length} items. You can now generate an all-in-one Invoice, Waybill, or Quote!`,
      });

      onSuccess?.(updatedJobOrder);
      onOpenChange(false);
    } catch (err: any) {
      console.error("Error merging job orders:", err);
      toast({
        title: "Merge Failed",
        description: err.message || "Failed to merge the selected job orders.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open || selectedJobOrders.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-6">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-lg text-indigo-700 dark:text-indigo-400">
              <GitMerge className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Merge {selectedJobOrders.length} Job Orders into One All-in-One Document
            </DialogTitle>
            <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-300">
              Consolidated Invoice / Waybill / Quote
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            Combine multiple separate job orders into a single consolidated job order. All items, payments, and attached documents are merged so you can issue a single all-in-one Invoice, Waybill, or Quote for your client.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0 pr-3 -mr-3 max-h-[72vh] overflow-y-auto space-y-4">
          <div className="space-y-4 pt-1">
            {!isAdmin && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Administrator Access Required:</strong> Only Administrators are authorized to merge job orders.
                </span>
              </div>
            )}
            {/* Source Job Orders Summary Card */}
            <div className="p-3 bg-muted/40 rounded-lg border space-y-2">
              <Label className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                <span>Job Orders Being Merged ({selectedJobOrders.length})</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                  Combined Total: {targetSym} {calculatedTotal.toLocaleString()}
                  {isTargetForeign && targetConv.isConverted && (
                    <span className="text-[11px] font-normal text-muted-foreground ml-1">
                      (≈ {baseSym} {targetConv.baseAmount.toLocaleString()})
                    </span>
                  )}
                </span>
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {selectedJobOrders.map((job) => {
                  const jCurr = job.currency || currency || "NGN";
                  const jRate = job.exchangeRate || (exchangeRates && jCurr ? exchangeRates[jCurr] : 1) || 1;
                  const jSym = getCurrencySymbol(jCurr);
                  const isJForeign = jCurr.toUpperCase() !== currency.toUpperCase();
                  const jConv = convertToBaseCurrency(job.finalCost || 0, jCurr, currency, exchangeRates, jRate);
                  return (
                    <div
                      key={job.id}
                      className="p-2.5 bg-card rounded border text-xs space-y-1 relative shadow-sm"
                    >
                      <div className="flex justify-between font-semibold">
                        <span className="text-foreground font-mono">#{job.jobOrderNumber || job.id.substring(0, 8)}</span>
                        <span className="text-emerald-600 font-bold text-right">
                          <span>{jSym} {(job.finalCost || 0).toLocaleString()}</span>
                          {isJForeign && jConv.isConverted && (
                            <span className="text-[10px] font-normal text-muted-foreground block">
                              ≈ {baseSym} {jConv.baseAmount.toLocaleString()}
                            </span>
                          )}
                        </span>
                      </div>
                    <div className="text-[11px] font-medium text-foreground truncate">
                      {job.customerName || "Customer"}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {job.description || "Job Scope"}
                    </div>
                    <div className="text-[10px] text-muted-foreground flex items-center justify-between pt-1 border-t">
                      <span>{job.date ? format(new Date(job.date), "dd MMM yyyy") : ""}</span>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className="text-[9px] py-0 h-4">
                          {job.type || "Order"}
                        </Badge>
                        <Badge variant="secondary" className="text-[9px] py-0 h-4">
                          {job.items?.length || 1} item(s)
                        </Badge>
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>

            {/* General Consolidated Information */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Keep / Target Job #</Label>
                <div className="relative">
                  <Hash className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={targetJobOrderNumber}
                    onChange={(e) => setTargetJobOrderNumber(e.target.value)}
                    placeholder="JO-2026-001"
                    className="h-8 text-xs pl-8 font-mono font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Customer / Company *</Label>
                <div className="relative">
                  <Building className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Chevron Nigeria Ltd"
                    className="h-8 text-xs pl-8 font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Customer Address</Label>
                <Input
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Street / Office Address"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Contact Person</Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="e.g. Engr. Johnson"
                    className="h-8 text-xs pl-8"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Client PO No.</Label>
                <Input
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  placeholder="e.g. PO-7890"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Consolidated Type</Label>
                <Select value={jobType} onValueChange={(val: JobOrder["type"]) => setJobType(val)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Order">Non-Rental Order</SelectItem>
                    <SelectItem value="Rental">Rental Order</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Consolidated Status</Label>
                <Select value={status} onValueChange={(val: JobOrder["status"]) => setStatus(val)}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Not Started">Not Started</SelectItem>
                    <SelectItem value="In Progress">In Progress</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Billed">Billed</SelectItem>
                    <SelectItem value="Rented Out">Rented Out</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Consolidated Date</Label>
                <div className="relative">
                  <Calendar className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="date"
                    value={jobDate}
                    onChange={(e) => setJobDate(e.target.value)}
                    className="h-8 text-xs pl-8"
                  />
                </div>
              </div>
            </div>

            {/* Consolidated Purpose / Scope */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Consolidated Scope / Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="text-xs resize-none"
                placeholder="Details of all merged equipment and services..."
              />
            </div>

            {/* Combined Items Table */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Label className="text-xs font-semibold">
                    Consolidated Items List ({items.length} total items)
                  </Label>
                  <Badge variant="secondary" className="text-[10px] py-0 h-4 bg-muted text-muted-foreground">
                    Scrollable
                  </Badge>
                </div>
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
              <p className="text-[11px] text-muted-foreground">
                All items from the selected job orders have been combined below. Scroll within the table to review or edit all items.
              </p>

              <div className="border rounded-md overflow-x-auto overflow-y-auto max-h-[340px] bg-card relative shadow-inner">
                <Table>
                  <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 shadow-sm">
                    <TableRow className="bg-muted/40 text-xs">
                      <TableHead className="w-[50px]">#</TableHead>
                      <TableHead className="min-w-[240px]">Description</TableHead>
                      <TableHead className="w-[80px]">Qty</TableHead>
                      <TableHead className="w-[120px]">Unit Price ({targetSym})</TableHead>
                      <TableHead className="w-[120px] text-right">Subtotal ({targetSym})</TableHead>
                      <TableHead className="min-w-[150px]">Remark / Stage</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item, idx) => (
                      <TableRow key={item.id} className="text-xs">
                        <TableCell className="font-mono text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell>
                          <Input
                            value={item.description}
                            onChange={(e) => handleUpdateItem(idx, "description", e.target.value)}
                            placeholder="Equipment / Fabrication description"
                            className="h-7 text-xs"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(idx, "quantity", parseFloat(e.target.value) || 1)}
                            className="h-7 text-xs"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            step="any"
                            value={item.price ?? 0}
                            onChange={(e) => handleUpdateItem(idx, "price", parseFloat(e.target.value) || 0)}
                            className="h-7 text-xs"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium">
                          {targetSym} {((Number(item.quantity) || 1) * (Number(item.price) || 0)).toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <Input
                            value={item.remark || ""}
                            onChange={(e) => handleUpdateItem(idx, "remark", e.target.value)}
                            placeholder="In Fabrication / Workshop"
                            className="h-7 text-xs"
                          />
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => handleRemoveItem(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Direct Amount Toggle & Calculated Grand Total */}
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-3 bg-muted/30 rounded-md border gap-2">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="merge-direct-amount"
                    checked={isDirectAmount}
                    onCheckedChange={setIsDirectAmount}
                  />
                  <Label htmlFor="merge-direct-amount" className="text-xs cursor-pointer">
                    Override with Direct Lump-Sum Amount
                  </Label>
                  {isDirectAmount && (
                    <Input
                      type="number"
                      value={directAmount}
                      onChange={(e) => setDirectAmount(parseFloat(e.target.value) || 0)}
                      className="h-7 w-32 text-xs ml-2 font-mono font-semibold"
                    />
                  )}
                </div>

                <div className="text-right">
                  <span className="text-xs text-muted-foreground mr-2">Grand Total:</span>
                  <span className="text-base font-bold text-foreground">
                    {targetSym} {calculatedTotal.toLocaleString()}
                  </span>
                  {isTargetForeign && targetConv.isConverted && (
                    <div className="text-[11px] text-muted-foreground">
                      ≈ {baseSym} {targetConv.baseAmount.toLocaleString()}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Summary & Status */}
            <div className="p-3 bg-card rounded-md border space-y-3">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                <div>
                  <Label className="text-xs font-semibold">Payment Status & Combined History</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Logged payments from all merged job orders have been combined ({payments.length} payment records).
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs">
                    <span className="text-muted-foreground">Paid: </span>
                    <span className="font-bold text-emerald-600">{targetSym} {totalPaid.toLocaleString()}</span>
                  </div>
                  <div className="text-xs">
                    <span className="text-muted-foreground">Balance: </span>
                    <span className="font-bold text-rose-600">{targetSym} {Math.max(0, calculatedTotal - totalPaid).toLocaleString()}</span>
                  </div>
                  <Select value={paymentStatus} onValueChange={(val: PaymentStatus) => {
                    setPaymentStatus(val);
                    if (val === 'Fully Paid') {
                      setPayments([{ id: uid(), date: new Date().toISOString(), amount: calculatedTotal, method: 'Bank Transfer' }]);
                    } else if (val === 'Unpaid') {
                      setPayments([]);
                    }
                  }}>
                    <SelectTrigger className="h-7 text-xs w-[130px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Unpaid">Unpaid</SelectItem>
                      <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                      <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {payments.length > 0 && (
                <div className="space-y-1 max-h-[100px] overflow-y-auto">
                  {payments.map((p, idx) => (
                    <div key={p.id || idx} className="flex justify-between items-center text-xs p-1.5 bg-muted/20 rounded border">
                      <span className="text-muted-foreground">{p.date ? format(new Date(p.date), "dd MMM yyyy") : "Date N/A"} • {p.method}</span>
                      <span className="font-mono font-semibold text-emerald-600">{targetSym} {(Number(p.amount) || 0).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Attached Documents / Files */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4 text-primary" />
                  Combined Documents & Files ({existingDocs.length + newUploadedFiles.length})
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-7 text-xs gap-1"
                >
                  <Upload className="h-3 w-3" /> Attach File(s)
                </Button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  multiple
                  className="hidden"
                />
              </div>

              <div className="space-y-1.5 rounded-md border p-2 min-h-[50px] max-h-[120px] overflow-y-auto bg-muted/20">
                {existingDocs.length === 0 && newUploadedFiles.length === 0 ? (
                  <p className="text-[11px] text-center text-muted-foreground p-2">
                    No documents attached yet. You can attach delivery notes, customer PO, drawings, or photos.
                  </p>
                ) : (
                  <>
                    {existingDocs.map((doc, idx) => (
                      <div
                        key={`existing_${idx}`}
                        className="flex items-center justify-between text-xs p-1.5 bg-background rounded border"
                      >
                        <span className="truncate max-w-[320px] font-mono text-[11px]">
                          {(typeof doc === "string" ? (doc as string) : doc?.path || "").split("/").pop()}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-[9px] py-0 h-4">Existing</Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-destructive hover:bg-destructive/10"
                            onClick={() => handleRemoveExistingDoc(idx)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    {newUploadedFiles.map((file, idx) => (
                      <div
                        key={`new_${idx}`}
                        className="flex items-center justify-between text-xs p-1.5 bg-blue-50/50 dark:bg-blue-950/20 rounded border border-blue-200"
                      >
                        <span className="truncate max-w-[320px] font-mono text-[11px] text-blue-700 dark:text-blue-300">
                          {file.name}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="text-[9px] py-0 h-4 bg-blue-100 text-blue-800">New</Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 text-destructive hover:bg-destructive/10"
                            onClick={() => handleRemoveNewFile(idx)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="pt-3 border-t flex flex-col sm:flex-row justify-between items-center gap-2">
          <div className="text-xs text-muted-foreground">
            {selectedJobOrders.length} job orders will be combined into 1 single record.
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmMerge}
              disabled={isSubmitting || !isAdmin}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Merging Job Orders...
                </>
              ) : (
                <>
                  <GitMerge className="h-4 w-4" />
                  Merge & Create All-in-One Job Order ({targetSym} {calculatedTotal.toLocaleString()})
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
