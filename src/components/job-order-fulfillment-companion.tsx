"use client";

import React, { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Sparkles, 
  Check, 
  X, 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle2, 
  AlertTriangle, 
  Mail, 
  FileText, 
  FileSignature, 
  FileCheck, 
  Wrench, 
  Truck, 
  Receipt, 
  CreditCard, 
  UploadCloud, 
  FolderOpen, 
  ShieldAlert, 
  ShieldCheck, 
  Clock,
  Printer,
  ChevronRight,
  ExternalLink,
  Pencil
} from "lucide-react";
import type { JobOrder, User } from "@/lib/types";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export interface JobOrderFulfillmentCompanionProps {
  isOpen: boolean;
  onClose: () => void;
  jobOrder: JobOrder;
  loggedInUser: User | null;
  isAdmin: boolean;
  onOpenUploadDialog: (category?: 'request' | 'po' | 'general') => void;
  onOpenPrintDialog: (type: 'Quote' | 'Proforma Invoice' | 'Invoice' | 'Full Report') => void;
  onOpenWaybillDialog: () => void;
  onMoveToWorkshop: () => Promise<void> | void;
  onOpenPoBypassDialog?: () => void;
  onNavigateToJobFolder?: () => void;
  onUpdateJobOrder?: (updates: Partial<JobOrder>) => Promise<void> | void;
}

interface FulfillmentMilestone {
  id: string;
  title: string;
  shortLabel: string;
  icon: React.ElementType;
  isDone: boolean;
  optional?: boolean;
}

export function JobOrderFulfillmentCompanion({
  isOpen,
  onClose,
  jobOrder,
  loggedInUser,
  isAdmin,
  onOpenUploadDialog,
  onOpenPrintDialog,
  onOpenWaybillDialog,
  onMoveToWorkshop,
  onOpenPoBypassDialog,
  onNavigateToJobFolder,
  onUpdateJobOrder,
}: JobOrderFulfillmentCompanionProps) {
  // Analyze current state of this job order
  const analysis = useMemo(() => {
    // 1. Client Mail / Request Documents
    const requestDocs = (jobOrder.customerRequestDocuments && jobOrder.customerRequestDocuments.length > 0)
      ? jobOrder.customerRequestDocuments
      : (jobOrder.requestDocuments || []);
    const hasMailRequest = requestDocs.length > 0;

    // 2. Quote
    const quoteRecord = jobOrder.generatedHistory?.find(h => h.type === 'Quote');
    const hasQuote = Boolean(
      jobOrder.type === 'Quote' ||
      quoteRecord ||
      (jobOrder as any).quoteGeneratedAt
    );

    // 3. Proforma Invoice
    const proformaRecord = jobOrder.generatedHistory?.find(h => h.type === 'Proforma Invoice');
    const hasProforma = Boolean(
      proformaRecord ||
      (jobOrder as any).proformaInvoiceNumber ||
      (jobOrder as any).proformaGeneratedAt
    );

    // 4. Client Purchase Order (PO)
    const isPoBypassed = Boolean(jobOrder.poBypass?.bypassed);
    const hasPo = Boolean(
      (jobOrder.poNumber && jobOrder.poNumber.trim().length > 0) ||
      (jobOrder.poDocuments && jobOrder.poDocuments.length > 0) ||
      isPoBypassed
    );
    const poDocsCount = jobOrder.poDocuments?.length || 0;

    // 5. Workshop Reception
    const reachedWorkshop = Boolean(
      jobOrder.status === 'In Progress' ||
      jobOrder.status === 'Completed' ||
      jobOrder.status === 'Billed' ||
      jobOrder.status === 'Rented Out' ||
      jobOrder.isTreated ||
      jobOrder.treatedAt ||
      (jobOrder.items &&
        jobOrder.items.some(
          item => (item.completedStages && item.completedStages.length > 0) || item.isCompleted || (item.completedQuantity !== undefined && item.completedQuantity > 0)
        ))
    );

    // 6. Customer Delivery Waybill
    const customerMovements = (jobOrder.movements || []).filter(
      m => m.type === 'Customer' || (!m.type && Boolean(m.recipientName))
    );
    const hasCustomerWaybill = Boolean(
      customerMovements.length > 0 ||
      (jobOrder.items && jobOrder.items.some(item => item.waybilled || (item.waybilledQuantity !== undefined && item.waybilledQuantity > 0))) ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(
          h => h.type === 'Waybill' && (h.recipientType === 'Customer' || !h.recipientType)
        ))
    );

    // 7. Final Commercial Invoice
    const invoiceRecord = jobOrder.generatedHistory?.find(h => h.type === 'Invoice');
    const hasFinalInvoice = Boolean(
      jobOrder.status === 'Billed' ||
      invoiceRecord ||
      (jobOrder as any).invoiceNumber
    );

    // 8. Payment
    const isPaid = jobOrder.paymentStatus === 'Fully Paid';
    const isPartiallyPaid = jobOrder.paymentStatus === 'Partially Paid';

    const milestones: FulfillmentMilestone[] = [
      {
        id: 'mail-request',
        title: '1. Client Mail / Work Request (RFQ)',
        shortLabel: 'Request',
        icon: Mail,
        isDone: hasMailRequest,
      },
      {
        id: 'quote',
        title: '2. Price Quotation (Quote)',
        shortLabel: 'Quote',
        icon: FileText,
        isDone: hasQuote,
      },
      {
        id: 'proforma',
        title: '3. Proforma Invoice',
        shortLabel: 'Proforma',
        icon: FileSignature,
        isDone: hasProforma,
        optional: true,
      },
      {
        id: 'po',
        title: '4. Client Purchase Order (PO)',
        shortLabel: 'Client PO',
        icon: FileCheck,
        isDone: hasPo,
      },
      {
        id: 'workshop',
        title: '5. Workshop Reception & Progression',
        shortLabel: 'Workshop',
        icon: Wrench,
        isDone: reachedWorkshop,
      },
      {
        id: 'customer-waybill',
        title: '6. Customer Delivery Waybill',
        shortLabel: 'Waybill',
        icon: Truck,
        isDone: hasCustomerWaybill,
      },
      {
        id: 'invoice',
        title: '7. Final Commercial Invoice',
        shortLabel: 'Invoice',
        icon: Receipt,
        isDone: hasFinalInvoice,
      },
      {
        id: 'payment',
        title: '8. Payment Settlement',
        shortLabel: 'Payment',
        icon: CreditCard,
        isDone: isPaid,
      },
      {
        id: 'summary',
        title: 'Fulfillment Summary & Completion',
        shortLabel: 'Overview',
        icon: Sparkles,
        isDone: false,
      },
    ];

    const completedCount = milestones.filter(m => m.id !== 'summary' && m.isDone).length;
    const totalCount = milestones.filter(m => m.id !== 'summary').length;
    const progressPercent = Math.round((completedCount / totalCount) * 100);

    return {
      requestDocs,
      hasMailRequest,
      hasQuote,
      quoteRecord,
      hasProforma,
      proformaRecord,
      hasPo,
      poDocsCount,
      isPoBypassed,
      reachedWorkshop,
      hasCustomerWaybill,
      hasFinalInvoice,
      invoiceRecord,
      isPaid,
      isPartiallyPaid,
      milestones,
      completedCount,
      totalCount,
      progressPercent,
    };
  }, [jobOrder]);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  // Quick inline edits within Fulfillment Companion
  const [editingJobOrderNumber, setEditingJobOrderNumber] = useState(false);
  const [tempJobOrderNumber, setTempJobOrderNumber] = useState(jobOrder.jobOrderNumber);

  const [editingContactPerson, setEditingContactPerson] = useState(false);
  const [tempContactPerson, setTempContactPerson] = useState(jobOrder.contactPerson || '');

  const [editingPoNumber, setEditingPoNumber] = useState(false);
  const [tempPoNumber, setTempPoNumber] = useState(jobOrder.poNumber || '');

  const [isUpdatingField, setIsUpdatingField] = useState(false);

  React.useEffect(() => {
    setTempJobOrderNumber(jobOrder.jobOrderNumber);
    setTempContactPerson(jobOrder.contactPerson || '');
    setTempPoNumber(jobOrder.poNumber || '');
  }, [jobOrder]);

  const handleSaveJobOrderNumber = async () => {
    if (!tempJobOrderNumber.trim()) return;
    setIsUpdatingField(true);
    try {
      if (onUpdateJobOrder) {
        await onUpdateJobOrder({
          jobOrderNumber: tempJobOrderNumber.trim(),
        });
      }
      setEditingJobOrderNumber(false);
    } finally {
      setIsUpdatingField(false);
    }
  };

  const handleSaveContactPerson = async () => {
    setIsUpdatingField(true);
    try {
      if (onUpdateJobOrder) {
        await onUpdateJobOrder({
          contactPerson: tempContactPerson.trim(),
        });
      }
      setEditingContactPerson(false);
    } finally {
      setIsUpdatingField(false);
    }
  };

  const handleSavePoNumber = async () => {
    setIsUpdatingField(true);
    try {
      if (onUpdateJobOrder) {
        await onUpdateJobOrder({
          poNumber: tempPoNumber.trim(),
        });
      }
      setEditingPoNumber(false);
    } finally {
      setIsUpdatingField(false);
    }
  };

  const handleUpdatePaymentStatus = async (newStatus: 'Unpaid' | 'Partially Paid' | 'Fully Paid') => {
    setIsUpdatingField(true);
    try {
      if (onUpdateJobOrder) {
        await onUpdateJobOrder({
          paymentStatus: newStatus,
        });
      }
    } finally {
      setIsUpdatingField(false);
    }
  };

  if (!isOpen) return null;

  const currentMilestone = analysis.milestones[currentStepIndex] || analysis.milestones[0];

  const handleNext = () => {
    if (currentStepIndex < analysis.milestones.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="w-[96vw] sm:w-[92vw] md:max-w-3xl lg:max-w-4xl xl:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden rounded-2xl border-2 border-indigo-500/30 shadow-2xl bg-card">
        {/* Header Banner */}
        <div className="shrink-0 p-4 sm:p-5 bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-700 text-white flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-white/15 backdrop-blur-md flex items-center justify-center text-white border border-white/20 shadow-inner shrink-0">
                <Sparkles className="h-5 w-5 text-amber-300 animate-pulse" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <span>Job Order Fulfillment Companion</span>
                </DialogTitle>
                <div className="text-xs text-indigo-100 flex items-center gap-2 mt-0.5 truncate">
                  {editingJobOrderNumber ? (
                    <div className="flex items-center gap-1.5 my-0.5">
                      <Input
                        value={tempJobOrderNumber}
                        onChange={(e) => setTempJobOrderNumber(e.target.value)}
                        className="h-6 w-40 text-[11px] font-mono text-slate-900 bg-white border-0 shadow-xs px-2"
                        placeholder="Quote / Job #"
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2 text-[10px] bg-emerald-500 hover:bg-emerald-600 text-white font-bold"
                        onClick={handleSaveJobOrderNumber}
                        disabled={isUpdatingField}
                      >
                        Save
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[10px] text-white hover:bg-white/20"
                        onClick={() => setEditingJobOrderNumber(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-mono font-semibold">#{jobOrder.jobOrderNumber}</span>
                      {onUpdateJobOrder && (
                        <button
                          type="button"
                          onClick={() => setEditingJobOrderNumber(true)}
                          className="text-[10.5px] text-indigo-200 hover:text-white underline hover:no-underline flex items-center gap-0.5 ml-0.5"
                          title="Click to edit Quote / Job Order Number"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                          <span>edit</span>
                        </button>
                      )}
                      <span>•</span>
                      <span className="truncate max-w-[200px] sm:max-w-[360px] md:max-w-[480px] font-medium">{jobOrder.customerName}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs font-bold text-white bg-white/20 px-2.5 py-1 rounded-full border border-white/30 backdrop-blur-xs whitespace-nowrap">
                {analysis.progressPercent}% Fulfilled
              </span>
              <p className="text-[10px] text-indigo-200 mt-1 whitespace-nowrap">
                {analysis.completedCount} of {analysis.totalCount} completed
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <Progress value={analysis.progressPercent} className="h-1.5 bg-white/20 text-emerald-400" />

          {/* Quick Step Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto py-1 px-0.5 no-scrollbar touch-pan-x">
            {analysis.milestones.map((m, idx) => {
              const isCurrent = idx === currentStepIndex;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCurrentStepIndex(idx)}
                  className={`text-[11px] px-2.5 py-1 rounded-full whitespace-nowrap transition-all flex items-center gap-1 font-medium shrink-0 ${
                    isCurrent
                      ? 'bg-white text-indigo-950 font-bold shadow-md ring-2 ring-white/50'
                      : m.isDone
                      ? 'bg-emerald-500/30 text-emerald-100 hover:bg-emerald-500/40 border border-emerald-400/40'
                      : 'bg-white/10 text-indigo-100 hover:bg-white/20'
                  }`}
                >
                  {m.isDone && <Check className="h-3 w-3 text-emerald-300" />}
                  <span>{m.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Milestone Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-h-[60vh] sm:max-h-[64vh]">
          {/* 1. CLIENT MAIL / WORK REQUEST */}
          {currentMilestone.id === 'mail-request' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Mail className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Client Mail / Work Request (RFQ & Drawings)
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Verifies whether the client&apos;s initial request, RFQ email, specification, or work drawing is attached to this Job Order.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasMailRequest ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasMailRequest
                      ? "bg-emerald-600 text-white"
                      : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                  )}
                >
                  {analysis.hasMailRequest ? "✓ Uploaded" : "Pending Upload"}
                </Badge>
              </div>

              {analysis.hasMailRequest ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Client request document is on file ({analysis.requestDocs.length} document(s)).</span>
                  </div>
                  <div className="pl-6 space-y-1 text-xs text-muted-foreground">
                    {analysis.requestDocs.map((doc, i) => (
                      <p key={i} className="truncate font-mono text-[11.5px]">• {doc.name || `Request File ${i + 1}`}</p>
                    ))}
                  </div>
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept the uploaded request document?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          onOpenUploadDialog('request');
                        }}
                      >
                        <UploadCloud className="h-3.5 w-3.5" /> Upload Additional Document
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-amber-300 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>No client request or RFQ document uploaded for this Job Order yet.</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Attaching the client&apos;s email or drawing ensures traceability from start to finish.
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={() => {
                        onOpenUploadDialog('request');
                      }}
                    >
                      <UploadCloud className="h-3.5 w-3.5" /> Upload Client Request Document
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip For Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Contact Person Direct Update */}
              <div className="p-3 sm:p-3.5 rounded-xl border bg-muted/20 flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold block">Client Contact Person</span>
                  <p className="text-xs sm:text-sm font-semibold text-foreground">
                    {jobOrder.contactPerson || 'Not Set (Empty)'}
                  </p>
                </div>
                {editingContactPerson ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Input
                      value={tempContactPerson}
                      onChange={(e) => setTempContactPerson(e.target.value)}
                      placeholder="Enter contact person name"
                      className="h-8 text-xs w-48 bg-background"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                      onClick={handleSaveContactPerson}
                      disabled={isUpdatingField}
                    >
                      Save to Job Order
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setEditingContactPerson(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  onUpdateJobOrder && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1 text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                      onClick={() => setEditingContactPerson(true)}
                    >
                      <Pencil className="h-3 w-3" /> Edit Contact Person
                    </Button>
                  )
                )}
              </div>
            </div>
          )}

          {/* 2. PRICE QUOTATION (QUOTE) */}
          {currentMilestone.id === 'quote' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Price Quotation (Quote)
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Official quote generated for the client with agreed pricing, contact person, and signatories.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasQuote ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasQuote
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {analysis.hasQuote ? "✓ Quote Generated" : "Not Generated"}
                </Badge>
              </div>

              {analysis.hasQuote ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Quote is generated and on file.</span>
                  </div>
                  {analysis.quoteRecord && (
                    <p className="text-xs text-muted-foreground">
                      Reference: <strong className="font-mono text-foreground">{analysis.quoteRecord.documentNumber || `QUOTE-${jobOrder.jobOrderNumber}`}</strong> • Generated on {format(new Date(analysis.quoteRecord.date), "PPP")}
                    </p>
                  )}
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept this quote or want to re-generate / edit it?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                        onClick={() => {
                          onClose();
                          onOpenPrintDialog('Quote');
                        }}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Edit / Re-generate Quote
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-muted/20 space-y-2.5">
                  <p className="text-xs text-muted-foreground">
                    A quote has not yet been generated for this Job Order. You can generate a quote using the Document Companion (to review currency, quote #, contact person, and signatories).
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={() => {
                        onClose();
                        onOpenPrintDialog('Quote');
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" /> Generate Quote with Companion
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip (Direct / Internal Order) <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Quote Number / Job Order Number Direct Update */}
              <div className="p-3 sm:p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/50 dark:bg-indigo-950/20 dark:border-indigo-900/60 flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-[11px] uppercase tracking-wider text-indigo-900 dark:text-indigo-300 font-semibold block">
                    Quote Number (Job Order Number)
                  </span>
                  <p className="text-xs sm:text-sm font-mono font-bold text-indigo-950 dark:text-indigo-200">
                    #{jobOrder.jobOrderNumber}
                  </p>
                </div>
                {editingJobOrderNumber ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Input
                      value={tempJobOrderNumber}
                      onChange={(e) => setTempJobOrderNumber(e.target.value)}
                      placeholder="e.g. QUOTE-2026-001"
                      className="h-8 text-xs font-mono w-52 bg-background"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                      onClick={handleSaveJobOrderNumber}
                      disabled={isUpdatingField}
                    >
                      Update Job Order
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setEditingJobOrderNumber(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  onUpdateJobOrder && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1 border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                      onClick={() => setEditingJobOrderNumber(true)}
                    >
                      <Pencil className="h-3 w-3" /> Edit Quote No (Job Order #)
                    </Button>
                  )
                )}
              </div>
            </div>
          )}

          {/* 3. PROFORMA INVOICE */}
          {currentMilestone.id === 'proforma' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <FileSignature className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Proforma Invoice
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Preliminary bill of sale sent in advance of goods delivery, specifying bank accounts and payment terms.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasProforma ? "default" : "outline"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasProforma
                      ? "bg-emerald-600 text-white"
                      : "text-muted-foreground"
                  )}
                >
                  {analysis.hasProforma ? "✓ Proforma Issued" : "Optional / Pending"}
                </Badge>
              </div>

              {analysis.hasProforma ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Proforma Invoice is generated and recorded.</span>
                  </div>
                  {analysis.proformaRecord && (
                    <p className="text-xs text-muted-foreground">
                      Reference: <strong className="font-mono text-foreground">{analysis.proformaRecord.documentNumber}</strong> • Generated on {format(new Date(analysis.proformaRecord.date), "PPP")}
                    </p>
                  )}
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept this Proforma Invoice?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                        onClick={() => {
                          onClose();
                          onOpenPrintDialog('Proforma Invoice');
                        }}
                      >
                        Re-generate Proforma
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-muted/20 space-y-2.5">
                  <p className="text-xs text-muted-foreground">
                    No Proforma Invoice issued yet. If this client requires a formal proforma bill for budget advance or bank transfer, you can generate it now.
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={() => {
                        onClose();
                        onOpenPrintDialog('Proforma Invoice');
                      }}
                    >
                      <FileSignature className="h-3.5 w-3.5" /> Generate Proforma Invoice
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip (Not Needed) <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. CLIENT PURCHASE ORDER (PO) */}
          {currentMilestone.id === 'po' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <FileCheck className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Client Purchase Order (PO)
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Verifies whether the client&apos;s formal Purchase Order (PO) document is attached or authorized by management bypass.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasPo ? "default" : "destructive"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasPo
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300"
                  )}
                >
                  {analysis.hasPo ? "✓ PO Verified" : "Missing Client PO"}
                </Badge>
              </div>

              {analysis.hasPo ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {analysis.isPoBypassed && analysis.poDocsCount === 0
                        ? `PO Bypassed by ${jobOrder.poBypass?.authorizedByName || 'Management'}`
                        : `Client PO is on file (${analysis.poDocsCount} PO document(s) / #${jobOrder.poNumber || 'Attached'})`}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Customer delivery waybill is unlocked and ready for goods dispatch.
                  </p>
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept the PO status?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => onOpenUploadDialog('po')}
                      >
                        <UploadCloud className="h-3.5 w-3.5" /> Upload Another PO
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-rose-300 bg-rose-50/50 dark:bg-rose-950/20 dark:border-rose-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200 text-xs sm:text-sm font-semibold">
                    <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                    <span>Missing Client Purchase Order (PO).</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <strong>Critical Requirement:</strong> Generating a Customer Delivery Waybill is strictly locked until a valid PO is uploaded, or an Admin bypass is authorized.
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                        onClick={() => onOpenUploadDialog('po')}
                      >
                        <UploadCloud className="h-3.5 w-3.5" /> Upload Client PO Document
                      </Button>
                      {isAdmin && onOpenPoBypassDialog && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs text-amber-700 border-amber-300 hover:bg-amber-50"
                          onClick={() => onOpenPoBypassDialog()}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> Authorize Admin Bypass
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip For Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Client PO Number Direct Update */}
              <div className="p-3 sm:p-3.5 rounded-xl border bg-muted/20 flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold block">
                    Client Purchase Order (PO) Number
                  </span>
                  <p className="text-xs sm:text-sm font-mono font-bold text-foreground">
                    {jobOrder.poNumber || 'None Specified'}
                  </p>
                </div>
                {editingPoNumber ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Input
                      value={tempPoNumber}
                      onChange={(e) => setTempPoNumber(e.target.value)}
                      placeholder="e.g. PO-MELVON-991"
                      className="h-8 text-xs font-mono w-48 bg-background"
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                      onClick={handleSavePoNumber}
                      disabled={isUpdatingField}
                    >
                      Save PO # to Job Order
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setEditingPoNumber(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  onUpdateJobOrder && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs gap-1"
                      onClick={() => setEditingPoNumber(true)}
                    >
                      <Pencil className="h-3 w-3" /> Enter / Edit PO #
                    </Button>
                  )
                )}
              </div>
            </div>
          )}

          {/* 5. WORKSHOP RECEPTION */}
          {currentMilestone.id === 'workshop' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Wrench className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Workshop Reception & Workflow Stages
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Dispatches the job order into the workshop where technical stages, machining, and treatment are tracked.
                  </p>
                </div>
                <Badge
                  variant={analysis.reachedWorkshop ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.reachedWorkshop
                      ? "bg-emerald-600 text-white"
                      : "bg-amber-100 text-amber-800 border-amber-300"
                  )}
                >
                  {analysis.reachedWorkshop ? `Status: ${jobOrder.status}` : "Not Dispatched"}
                </Badge>
              </div>

              {analysis.reachedWorkshop ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Job Order has been dispatched to workshop (Current status: {jobOrder.status}).</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Items and stages can be tracked through the Workshop module.
                  </p>
                  <div className="pt-2 flex items-center justify-end gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                      onClick={handleNext}
                    >
                      <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-amber-300 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold">
                    <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Job is still in &quot;Not Started&quot; intake status.</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ready to move this job into the workshop for treatment and execution?
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={async () => {
                        await onMoveToWorkshop();
                        handleNext();
                      }}
                    >
                      <Wrench className="h-3.5 w-3.5" /> Move to Workshop (In Progress)
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip For Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. CUSTOMER DELIVERY WAYBILL */}
          {currentMilestone.id === 'customer-waybill' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Truck className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Customer Delivery Waybill
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Official movement and dispatch voucher accompanying completed goods delivered to the customer.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasCustomerWaybill ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasCustomerWaybill
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {analysis.hasCustomerWaybill ? "✓ Delivered via Waybill" : "Pending Waybill"}
                </Badge>
              </div>

              {analysis.hasCustomerWaybill ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Customer delivery waybill has been generated and items moved.</span>
                  </div>
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept the delivery status?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                        onClick={() => {
                          onClose();
                          onOpenWaybillDialog();
                        }}
                      >
                        Generate Additional Waybill
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-muted/20 space-y-2.5">
                  <p className="text-xs text-muted-foreground">
                    No customer delivery waybill generated yet. When items are completed and ready for transport to the client, generate a waybill.
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={() => {
                        onClose();
                        onOpenWaybillDialog();
                      }}
                    >
                      <Truck className="h-3.5 w-3.5" /> Generate Delivery Waybill
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip For Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 7. FINAL COMMERCIAL INVOICE */}
          {currentMilestone.id === 'invoice' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Final Commercial Invoice
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The formal commercial invoice billed to the customer for payment settlement.
                  </p>
                </div>
                <Badge
                  variant={analysis.hasFinalInvoice ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.hasFinalInvoice
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {analysis.hasFinalInvoice ? "✓ Billed / Invoiced" : "Pending Invoice"}
                </Badge>
              </div>

              {analysis.hasFinalInvoice ? (
                <div className="p-3.5 sm:p-4 rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-800 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm font-semibold">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Commercial invoice generated and recorded.</span>
                  </div>
                  {analysis.invoiceRecord && (
                    <p className="text-xs text-muted-foreground">
                      Reference: <strong className="font-mono text-foreground">{analysis.invoiceRecord.documentNumber}</strong> • Generated on {format(new Date(analysis.invoiceRecord.date), "PPP")}
                    </p>
                  )}
                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-900/60 flex-wrap">
                    <span className="text-xs text-muted-foreground">Do you accept the invoice status?</span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs text-indigo-700 border-indigo-300 hover:bg-indigo-50"
                        onClick={() => {
                          onClose();
                          onOpenPrintDialog('Invoice');
                        }}
                      >
                        Re-generate / Edit Invoice
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        onClick={handleNext}
                      >
                        <Check className="h-3.5 w-3.5" /> Yes, Accept & Next
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-muted/20 space-y-2.5">
                  {analysis.hasCustomerWaybill && (
                    <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>Notice: Goods have been delivered via Waybill, but the Final Commercial Invoice has not been issued yet!</span>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Generate the commercial invoice for client billing, including bank accounts, taxes (VAT/WHT), and payment terms.
                  </p>
                  <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                      onClick={() => {
                        onClose();
                        onOpenPrintDialog('Invoice');
                      }}
                    >
                      <Receipt className="h-3.5 w-3.5" /> Generate Commercial Invoice
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground"
                      onClick={handleNext}
                    >
                      Skip For Now <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 8. PAYMENT SETTLEMENT */}
          {currentMilestone.id === 'payment' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-indigo-600 shrink-0" />
                    <h4 className="font-bold text-sm sm:text-base text-foreground">
                      Payment Settlement
                    </h4>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Monitors invoice payment receipt and account credit confirmation.
                  </p>
                </div>
                <Badge
                  variant={analysis.isPaid ? "default" : "secondary"}
                  className={cn(
                    "shrink-0 whitespace-nowrap self-start sm:self-auto text-xs px-2.5 py-1 font-semibold",
                    analysis.isPaid
                      ? "bg-emerald-600 text-white"
                      : analysis.isPartiallyPaid
                      ? "bg-amber-100 text-amber-800 border-amber-300"
                      : "bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  {analysis.isPaid ? "✓ Fully Paid" : analysis.isPartiallyPaid ? "Partially Paid" : "Unpaid / Pending"}
                </Badge>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border border-border bg-background space-y-2.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-muted-foreground">Payment Status:</span>
                  <span className="font-bold text-foreground">{jobOrder.paymentStatus || 'Unpaid'}</span>
                </div>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-muted-foreground">Billing Currency:</span>
                  <span className="font-mono font-semibold text-foreground">{jobOrder.currency || 'NGN'}</span>
                </div>
                <p className="text-[11.5px] text-muted-foreground pt-1 border-t">
                  Payment confirmation alerts and bank receipts are recorded through Financials / Accountant Workflow Desk.
                </p>
                {onUpdateJobOrder && (
                  <div className="pt-2 border-t flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs text-muted-foreground font-medium">Update Payment Status:</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button
                        type="button"
                        size="sm"
                        variant={jobOrder.paymentStatus === 'Unpaid' || !jobOrder.paymentStatus ? 'default' : 'outline'}
                        className="h-7 text-xs"
                        onClick={() => handleUpdatePaymentStatus('Unpaid')}
                        disabled={isUpdatingField}
                      >
                        Unpaid
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={jobOrder.paymentStatus === 'Partially Paid' ? 'default' : 'outline'}
                        className="h-7 text-xs"
                        onClick={() => handleUpdatePaymentStatus('Partially Paid')}
                        disabled={isUpdatingField}
                      >
                        Partially Paid
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={jobOrder.paymentStatus === 'Fully Paid' ? 'default' : 'outline'}
                        className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => handleUpdatePaymentStatus('Fully Paid')}
                        disabled={isUpdatingField}
                      >
                        Fully Paid
                      </Button>
                    </div>
                  </div>
                )}
                <div className="pt-2 flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
                    onClick={handleNext}
                  >
                    <span>Next: Final Summary</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* 9. FINAL SUMMARY & OVERVIEW */}
          {currentMilestone.id === 'summary' && (
            <div className="space-y-4">
              <div className="text-center py-1">
                <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 mb-1">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h4 className="text-base sm:text-lg font-bold text-foreground">
                  Fulfillment Status: {analysis.progressPercent}% Complete
                </h4>
                <p className="text-xs text-muted-foreground">
                  {analysis.completedCount} of {analysis.totalCount} milestones completed for Job #{jobOrder.jobOrderNumber}.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {analysis.milestones.filter(m => m.id !== 'summary').map(m => (
                  <div
                    key={m.id}
                    className={cn(
                      "p-2.5 rounded-lg border text-left",
                      m.isDone
                        ? "bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800"
                        : "bg-muted/30 border-muted"
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[11px] truncate">{m.shortLabel}</span>
                      {m.isDone ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                      )}
                    </div>
                    <span className={cn(
                      "text-[10px] font-medium block",
                      m.isDone ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"
                    )}>
                      {m.isDone ? "Completed" : m.optional ? "Optional" : "Pending"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-2 border-t">
                {onNavigateToJobFolder && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={onNavigateToJobFolder}
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-blue-600" /> View Job Files
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => {
                    onClose();
                    onOpenPrintDialog('Full Report');
                  }}
                >
                  <Printer className="h-3.5 w-3.5 text-emerald-600" /> Print Full Report
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
                  onClick={onClose}
                >
                  Done & Close Companion
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Step Navigation Bar */}
        <div className="shrink-0 p-3 sm:p-4 bg-muted/40 border-t flex items-center justify-between gap-2 flex-wrap">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1.5 shrink-0"
            onClick={handlePrev}
            disabled={currentStepIndex === 0}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </Button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-muted-foreground hidden sm:inline">
              Milestone {currentStepIndex + 1} of {analysis.milestones.length}
            </span>
            {currentStepIndex < analysis.milestones.length - 1 ? (
              <Button
                type="button"
                size="sm"
                className="h-8 px-3.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium gap-1.5 shrink-0 shadow-xs"
                onClick={handleNext}
              >
                <span>Next Milestone</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="h-8 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0 shadow-xs"
                onClick={onClose}
              >
                Close Companion
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
