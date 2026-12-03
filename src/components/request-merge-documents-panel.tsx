"use client";

import React, { useEffect, useRef, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { deleteItem, getPublicUrl, uploadFile } from "@/lib/firebase-storage";
import { sanitizeFirestoreData } from "@/lib/utils";
import {
  DocumentReference,
  Request,
  RequestMergeOptions,
  getRequestSupportingDocuments,
} from "@/lib/types";
import { inferDocumentMimeType } from "@/lib/pdf-merge-utils";
import { PreviewableDocItem } from "@/components/multi-document-preview-modal";
import { SmartDocumentPreviewContent } from "@/components/smart-document-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
  AlertCircle,
  Banknote,
  CheckCircle,
  ChevronsUpDown,
  ExternalLink,
  Eye,
  FileCheck,
  Loader2,
  Receipt,
  Save,
  Trash2,
  Upload,
} from "lucide-react";

export function getOrderedRequestMergeEntries(
  req?: Partial<Request> | null,
  options?: RequestMergeOptions | null
): { docRef: DocumentReference; category: string }[] {
  if (!req || !options) return [];
  const { paymentDocs, supplierDocs } = getRequestSupportingDocuments(req);
  const ordered: { docRef: DocumentReference; category: string }[] = [];

  if (options.paymentMade) {
    paymentDocs.forEach((docRef, idx) => {
      ordered.push({
        docRef: {
          ...docRef,
          name: docRef.name || docRef.path.split("/").pop() || `Payment Made ${idx + 1}`,
        },
        category: "Payment Made to Supplier",
      });
    });
  }

  if (options.supplierReceipt) {
    supplierDocs.forEach((docRef, idx) => {
      ordered.push({
        docRef: {
          ...docRef,
          name: docRef.name || docRef.path.split("/").pop() || `Supplier Receipt / Invoice ${idx + 1}`,
        },
        category: "Receipt / Invoice from Supplier",
      });
    });
  }

  return ordered;
}

export async function uploadRequestCategoryFiles(params: {
  request: Request;
  businessId: string;
  files: FileList;
  category: "paymentMade" | "supplierReceipt";
  uploadedByName?: string;
}): Promise<Request> {
  const { request, businessId, files, category, uploadedByName = "Staff" } = params;
  const folder =
    category === "paymentMade"
      ? `request_payments/${request.id}`
      : `request_supplier_receipts/${request.id}`;
  const nowIso = new Date().toISOString();
  const uploaded: DocumentReference[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const safeName = `${Date.now()}_${i + 1}-${file.name}`;
    const renamed = new File([file], safeName, { type: file.type });
    await uploadFile(businessId, folder, renamed, () => {});
    uploaded.push({
      path: `${folder}/${safeName}`,
      name: file.name,
      isPrivate: false,
      source: "upload",
      uploadedAt: nowIso,
      uploadedBy: uploadedByName,
    });
  }

  const fieldName =
    category === "paymentMade" ? "paymentMadeDocuments" : "supplierReceiptDocuments";
  const existing = (request[fieldName] || []) as DocumentReference[];
  const updatedList = [...existing, ...uploaded];

  const payload: Record<string, any> = {
    [fieldName]: updatedList,
  };
  if (category === "supplierReceipt" && !request.invoicePath && uploaded[0]?.path) {
    payload.invoicePath = uploaded[0].path;
  }

  await updateDoc(doc(db, "requests", request.id), sanitizeFirestoreData(payload));

  return {
    ...request,
    [fieldName]: updatedList,
    ...(payload.invoicePath ? { invoicePath: payload.invoicePath } : {}),
  };
}

export async function removeRequestCategoryFile(params: {
  request: Request;
  businessId: string;
  docPath: string;
  category: "paymentMade" | "supplierReceipt";
}): Promise<Request> {
  const { request, businessId, docPath, category } = params;
  try {
    await deleteItem(
      businessId,
      { name: docPath, type: "file", metadata: { size: 0, updated: "", timeCreated: "" } },
      ""
    );
  } catch (err) {
    console.warn("Storage delete warning:", err);
  }

  if (category === "paymentMade") {
    const updated = (request.paymentMadeDocuments || []).filter(
      (d) => (typeof d === "string" ? d : d.path) !== docPath
    );
    await updateDoc(doc(db, "requests", request.id), sanitizeFirestoreData({ paymentMadeDocuments: updated }));
    return { ...request, paymentMadeDocuments: updated };
  }

  const updatedSupplier = (request.supplierReceiptDocuments || []).filter(
    (d) => (typeof d === "string" ? d : d.path) !== docPath
  );
  const updatedReqDocs = (request.requestDocuments || []).filter(
    (d) => (typeof d === "string" ? d : d.path) !== docPath
  );
  const clearInvoicePath = request.invoicePath === docPath;
  const payload: Record<string, any> = {
    supplierReceiptDocuments: updatedSupplier,
    requestDocuments: updatedReqDocs,
    ...(clearInvoicePath ? { invoicePath: null } : {}),
  };
  await updateDoc(doc(db, "requests", request.id), sanitizeFirestoreData(payload));
  return {
    ...request,
    supplierReceiptDocuments: updatedSupplier,
    requestDocuments: updatedReqDocs,
    ...(clearInvoicePath ? { invoicePath: undefined } : {}),
  };
}

interface RequestMergeDocumentsControlsProps {
  documentLabel?: string;
  request: Request;
  mergeOptions: RequestMergeOptions;
  onMergeOptionsChange: (next: RequestMergeOptions) => void;
  poNumber: string;
  onPoNumberChange: (val: string, saveToRequest: boolean) => Promise<void> | void;
  isSavingPo?: boolean;
  isUploadingPayment?: boolean;
  isUploadingSupplier?: boolean;
  onUploadPaymentFiles: (files: FileList) => Promise<void>;
  onUploadSupplierFiles: (files: FileList) => Promise<void>;
}

export function RequestMergeDocumentsControls({
  documentLabel = "Requisition",
  request,
  mergeOptions,
  onMergeOptionsChange,
  poNumber,
  onPoNumberChange,
  isSavingPo = false,
  isUploadingPayment = false,
  isUploadingSupplier = false,
  onUploadPaymentFiles,
  onUploadSupplierFiles,
}: RequestMergeDocumentsControlsProps) {
  const paymentInputRef = useRef<HTMLInputElement>(null);
  const supplierInputRef = useRef<HTMLInputElement>(null);

  const { paymentDocs, supplierDocs } = getRequestSupportingDocuments(request);
  const paymentCount = paymentDocs.length;
  const supplierCount = supplierDocs.length;
  const isNoneSelected = !mergeOptions.paymentMade && !mergeOptions.supplierReceipt;
  const isPoSavedToReq = (poNumber || "").trim() === (request.purchaseOrderNumber || "").trim();

  const activeOrderLabels = [
    documentLabel,
    ...(mergeOptions.paymentMade ? [`Payment Made${paymentCount > 0 ? ` (${paymentCount})` : ""}`] : []),
    ...(mergeOptions.supplierReceipt ? [`Supplier Receipt / Invoice${supplierCount > 0 ? ` (${supplierCount})` : ""}`] : []),
  ];

  return (
    <div className="p-2.5 rounded-lg border bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900 space-y-2.5">
      <input
        ref={paymentInputRef}
        type="file"
        multiple
        accept=".pdf,image/*,.doc,.docx"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files && e.target.files.length > 0) {
            await onUploadPaymentFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={supplierInputRef}
        type="file"
        multiple
        accept=".pdf,image/*,.doc,.docx"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files && e.target.files.length > 0) {
            await onUploadSupplierFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-indigo-100 text-indigo-900 border-indigo-300 font-bold text-xs dark:bg-indigo-900/60 dark:text-indigo-200">
            Merge Documents
          </Badge>
          <div className="flex flex-col">
            <Label className="font-semibold text-xs whitespace-nowrap">
              Attach Supporting Documents (Print / PDF / Save):
            </Label>
            <span className="text-[11px] text-muted-foreground">
              Order: {activeOrderLabels.join(" → ")}
            </span>
          </div>
        </div>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-2 bg-background min-w-[230px] justify-between border-indigo-300 dark:border-indigo-700"
            >
              <span className="truncate font-medium">
                {isNoneSelected ? `None (Only ${documentLabel})` : activeOrderLabels.join(" + ")}
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-3 space-y-2.5" align="end">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold">Include with {documentLabel} Packet</p>
              <p className="text-[11px] text-muted-foreground">
                Tick or upload documents to merge behind the {documentLabel} across Print, PDF &amp; Save.
              </p>
            </div>
            <Separator />
            <div
              onClick={() => onMergeOptionsChange({ paymentMade: false, supplierReceipt: false })}
              className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/60 cursor-pointer"
            >
              <Checkbox
                id="req-merge-opt-none"
                checked={isNoneSelected}
                onCheckedChange={() => onMergeOptionsChange({ paymentMade: false, supplierReceipt: false })}
              />
              <Label htmlFor="req-merge-opt-none" className="text-xs font-medium cursor-pointer flex-1">
                None ({documentLabel} Only)
              </Label>
            </div>
            <Separator />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-muted/60">
                <div className="flex items-center space-x-2 min-w-0">
                  <Checkbox
                    id="req-merge-opt-payment"
                    checked={mergeOptions.paymentMade}
                    onCheckedChange={(checked) =>
                      onMergeOptionsChange({ ...mergeOptions, paymentMade: Boolean(checked) })
                    }
                  />
                  <Label htmlFor="req-merge-opt-payment" className="text-xs cursor-pointer truncate">
                    1. Payment Made to Supplier
                  </Label>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Badge variant="outline" className={`text-[10px] ${paymentCount > 0 ? "bg-emerald-50 text-emerald-700 border-emerald-300" : "text-muted-foreground"}`}>
                    {paymentCount}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isUploadingPayment}
                    className="h-6 px-1.5 text-[10px] text-emerald-700 hover:bg-emerald-50"
                    onClick={() => paymentInputRef.current?.click()}
                    title="Upload Payment Made to Supplier"
                  >
                    {isUploadingPayment ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 mr-0.5" />} Upload
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-muted/60">
                <div className="flex items-center space-x-2 min-w-0">
                  <Checkbox
                    id="req-merge-opt-supplier"
                    checked={mergeOptions.supplierReceipt}
                    onCheckedChange={(checked) =>
                      onMergeOptionsChange({ ...mergeOptions, supplierReceipt: Boolean(checked) })
                    }
                  />
                  <Label htmlFor="req-merge-opt-supplier" className="text-xs cursor-pointer truncate">
                    2. Receipt / Invoice from Supplier
                  </Label>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Badge variant="outline" className={`text-[10px] ${supplierCount > 0 ? "bg-sky-50 text-sky-700 border-sky-300" : "text-muted-foreground"}`}>
                    {supplierCount}
                  </Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isUploadingSupplier}
                    className="h-6 px-1.5 text-[10px] text-sky-700 hover:bg-sky-50"
                    onClick={() => supplierInputRef.current?.click()}
                    title="Upload Receipt / Invoice from Supplier"
                  >
                    {isUploadingSupplier ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 mr-0.5" />} Upload
                  </Button>
                </div>
              </div>
            </div>
            <Separator />
            <p className="text-[10px] text-muted-foreground leading-snug">
              Merge order: <strong className="text-foreground">{documentLabel} → Payment Made → Supplier Receipt / Invoice</strong>
            </p>
          </PopoverContent>
        </Popover>
      </div>

      {/* PO # Input + Direct Upload Bar */}
      <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Label htmlFor="req-print-preview-po" className="text-[11px] font-semibold whitespace-nowrap">
            PO #:
          </Label>
          <Input
            id="req-print-preview-po"
            value={poNumber}
            onChange={(e) => onPoNumberChange(e.target.value, false)}
            placeholder={request.purchaseOrderNumber || "Enter PO Number..."}
            className="h-7 text-xs font-mono w-40 sm:w-48 bg-background"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSavingPo || !poNumber.trim() || isPoSavedToReq}
            className="h-7 px-2 text-[11px] gap-1 bg-background border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
            onClick={() => onPoNumberChange(poNumber, true)}
            title="Save PO Number directly to this Request/Requisition"
          >
            {isSavingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-sky-600" />}
            <span>{isPoSavedToReq && poNumber.trim() ? "PO # Saved" : "Save PO #"}</span>
          </Button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isUploadingPayment}
            className="h-7 px-2 text-[11px] gap-1 bg-background border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
            onClick={() => paymentInputRef.current?.click()}
          >
            {isUploadingPayment ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-emerald-600" />}
            <span>Upload Payment Proof ({paymentCount})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isUploadingSupplier}
            className="h-7 px-2 text-[11px] gap-1 bg-background border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
            onClick={() => supplierInputRef.current?.click()}
          >
            {isUploadingSupplier ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-sky-600" />}
            <span>Upload Supplier Receipt ({supplierCount})</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

interface RequestMergedPreviewSheetsProps {
  isOpen: boolean;
  request: Request | null;
  mergeOptions: RequestMergeOptions;
  businessId?: string;
  documentUrls?: Record<string, string>;
  documentLabel?: string;
}

const EMPTY_DOC_URLS: Record<string, string> = {};

export function RequestMergedPreviewSheets({
  isOpen,
  request,
  mergeOptions,
  businessId,
  documentUrls = EMPTY_DOC_URLS,
  documentLabel = "Requisition",
}: RequestMergedPreviewSheetsProps) {
  const [sheets, setSheets] = useState<(PreviewableDocItem & { category: string })[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const hasMerge = Boolean(mergeOptions.paymentMade || mergeOptions.supplierReceipt);

  useEffect(() => {
    let cancelled = false;
    if (!isOpen || !request || !hasMerge) {
      setSheets([]);
      setIsLoading(false);
      return;
    }

    const entries = getOrderedRequestMergeEntries(request, mergeOptions);
    if (entries.length === 0) {
      setSheets([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    (async () => {
      try {
        const resolved = await Promise.all(
          entries.map(async (entry) => {
            const pathStr = entry.docRef.path;
            const nameStr = entry.docRef.name || pathStr.split("/").pop() || "Document";
            let url =
              entry.docRef.url && entry.docRef.url.startsWith("http")
                ? entry.docRef.url
                : documentUrls[pathStr] || "";
            if (!url && pathStr && businessId) {
              url = await getPublicUrl(businessId, pathStr);
            }
            const knownType = (entry.docRef as any).type || (entry.docRef as any).contentType;
            return {
              url,
              name: nameStr,
              type: inferDocumentMimeType(nameStr || pathStr || url, knownType),
              category: entry.category,
            };
          })
        );
        if (!cancelled) {
          setSheets(resolved.filter((r) => Boolean(r.url)));
        }
      } catch (err) {
        console.warn("Could not resolve request merged preview attachments:", err);
        if (!cancelled) setSheets([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, request, mergeOptions, hasMerge, businessId, documentUrls]);

  if (!hasMerge) return null;

  return (
    <div className="w-full max-w-[210mm] space-y-5 pb-4">
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/50 dark:border-indigo-800 text-xs">
        <span className="font-semibold text-indigo-900 dark:text-indigo-200">
          Merged Supporting Documents Below {documentLabel} ({isLoading ? "..." : sheets.length})
        </span>
        <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
          Scroll up/down to inspect all merged pages
        </span>
      </div>

      {isLoading ? (
        <div className="p-8 rounded-md border bg-background flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading merged supporting documents...</span>
        </div>
      ) : sheets.length > 0 ? (
        sheets.map((sheet, idx) => (
          <div
            key={`${sheet.url}-${idx}`}
            className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 shadow-sm rounded-sm overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Badge variant="outline" className="text-[10px] font-bold bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-200 shrink-0">
                  Attachment #{idx + 1} • {sheet.category}
                </Badge>
                <span className="font-medium truncate text-slate-800 dark:text-slate-200" title={sheet.name}>
                  {sheet.name}
                </span>
              </div>
              <a
                href={sheet.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-primary hover:underline flex items-center gap-1 shrink-0"
              >
                <ExternalLink className="h-3 w-3" /> Open
              </a>
            </div>
            <div className="p-3 flex items-center justify-center bg-white dark:bg-slate-950 min-h-[420px]">
              <SmartDocumentPreviewContent key={sheet.url} doc={sheet} />
            </div>
          </div>
        ))
      ) : (
        <div className="p-4 rounded-md border border-dashed bg-background text-center text-xs text-muted-foreground">
          No uploaded files found yet for the selected categories.
        </div>
      )}
    </div>
  );
}

interface RequestSupportingDocsSectionProps {
  request: Request;
  isUploadingPayment?: boolean;
  isUploadingSupplier?: boolean;
  onUploadPaymentFiles: (files: FileList) => Promise<void>;
  onUploadSupplierFiles: (files: FileList) => Promise<void>;
  onPreviewDocs: (docs: (DocumentReference | string)[], initialIndex?: number) => void;
  onDeleteDoc: (docPath: string, category: "paymentMade" | "supplierReceipt") => Promise<void>;
}

export function RequestSupportingDocsSection({
  request,
  isUploadingPayment = false,
  isUploadingSupplier = false,
  onUploadPaymentFiles,
  onUploadSupplierFiles,
  onPreviewDocs,
  onDeleteDoc,
}: RequestSupportingDocsSectionProps) {
  const paymentRef = useRef<HTMLInputElement>(null);
  const supplierRef = useRef<HTMLInputElement>(null);

  const { paymentDocs, supplierDocs } = getRequestSupportingDocuments(request);

  return (
    <div className="border rounded-lg p-3.5 bg-muted/20">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 divide-y md:divide-y-0 md:divide-x divide-border">
        {/* Payment Made to Supplier */}
        <div className="space-y-2.5 pr-0 md:pr-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-emerald-600" />
              <div>
                <h4 className="text-sm font-semibold">Payment Made to Supplier</h4>
                <p className="text-[11px] text-muted-foreground">Bank transfer slip, voucher or disbursement proof</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                ref={paymentRef}
                type="file"
                multiple
                accept=".pdf,image/*,.doc,.docx"
                className="hidden"
                onChange={async (e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    await onUploadPaymentFiles(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isUploadingPayment}
                className="h-7 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                onClick={() => paymentRef.current?.click()}
              >
                {isUploadingPayment ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-emerald-600" />}
                <span>{isUploadingPayment ? "Uploading..." : "Upload Payment Proof"}</span>
              </Button>
              {paymentDocs.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => onPreviewDocs(paymentDocs, 0)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview All ({paymentDocs.length})</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {paymentDocs.length > 0 ? (
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px] gap-1">
                <CheckCircle className="h-3 w-3 text-emerald-600" />
                {paymentDocs.length} Payment Proof{paymentDocs.length === 1 ? "" : "s"} on File
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-300 text-[11px] gap-1 font-normal">
                <AlertCircle className="h-3 w-3" />
                No Payment Proof Uploaded
              </Badge>
            )}
          </div>

          {paymentDocs.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {paymentDocs.map((docItem, idx) => {
                const name = docItem.name || docItem.path.split("/").pop() || `Payment ${idx + 1}`;
                return (
                  <div key={docItem.path} className="flex items-center justify-between p-2 rounded border bg-background text-xs gap-2">
                    <span className="truncate font-medium flex-1" title={name}>{name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1" onClick={() => onPreviewDocs(paymentDocs, idx)}>
                        <Eye className="h-3 w-3" /> Preview
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:bg-destructive/10" onClick={() => onDeleteDoc(docItem.path, "paymentMade")}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Receipt / Invoice from Supplier */}
        <div className="space-y-2.5 pt-4 md:pt-0 pl-0 md:pl-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-sky-600" />
              <div>
                <h4 className="text-sm font-semibold">Receipt / Invoice from Supplier</h4>
                <p className="text-[11px] text-muted-foreground">Official supplier invoice, receipt, or waybill</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                ref={supplierRef}
                type="file"
                multiple
                accept=".pdf,image/*,.doc,.docx"
                className="hidden"
                onChange={async (e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    await onUploadSupplierFiles(e.target.files);
                  }
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isUploadingSupplier}
                className="h-7 text-xs gap-1 border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300"
                onClick={() => supplierRef.current?.click()}
              >
                {isUploadingSupplier ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-sky-600" />}
                <span>{isUploadingSupplier ? "Uploading..." : "Upload Supplier Receipt"}</span>
              </Button>
              {supplierDocs.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => onPreviewDocs(supplierDocs, 0)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview All ({supplierDocs.length})</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {supplierDocs.length > 0 ? (
              <Badge variant="outline" className="bg-sky-50 text-sky-700 border-sky-300 text-[11px] gap-1">
                <FileCheck className="h-3 w-3 text-sky-600" />
                {supplierDocs.length} Supplier Document{supplierDocs.length === 1 ? "" : "s"} on File
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-300 text-[11px] gap-1 font-normal">
                <AlertCircle className="h-3 w-3" />
                No Supplier Receipt Uploaded
              </Badge>
            )}
          </div>

          {supplierDocs.length > 0 && (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {supplierDocs.map((docItem, idx) => {
                const name = docItem.name || docItem.path.split("/").pop() || `Receipt ${idx + 1}`;
                return (
                  <div key={docItem.path} className="flex items-center justify-between p-2 rounded border bg-background text-xs gap-2">
                    <span className="truncate font-medium flex-1" title={name}>{name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1" onClick={() => onPreviewDocs(supplierDocs, idx)}>
                        <Eye className="h-3 w-3" /> Preview
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:bg-destructive/10" onClick={() => onDeleteDoc(docItem.path, "supplierReceipt")}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
