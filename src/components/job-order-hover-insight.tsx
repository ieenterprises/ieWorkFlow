"use client";

import React, { useMemo } from "react";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  FileText,
  Wrench,
  Truck,
  Receipt,
  FileCheck,
  CreditCard,
  Building2,
  Info,
  Paperclip,
  Share2,
  PackageCheck,
  FileSignature,
  History,
  Mail,
} from "lucide-react";
import type { JobOrder } from "@/lib/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface JobOrderHoverInsightProps {
  jobOrder: JobOrder;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  className?: string;
}

export function JobOrderHoverInsight({
  jobOrder,
  children,
  side = "right",
  align = "start",
  className,
}: JobOrderHoverInsightProps) {
  // Analyze complete Job Order lifecycle & fulfillment steps
  const analysis = useMemo(() => {
    // 0. Client Mail / Work Request (RFQ, mail request, drawings, non-PO request)
    const requestDocs = (jobOrder.customerRequestDocuments && jobOrder.customerRequestDocuments.length > 0)
      ? jobOrder.customerRequestDocuments
      : (jobOrder.requestDocuments || []);
    const hasMailRequest = requestDocs.length > 0;

    // 1. Price Quotation (Quote)
    const hasQuote = Boolean(
      jobOrder.type === "Quote" ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Quote")) ||
      (jobOrder as any).quoteGeneratedAt
    );
    const quoteRecord = jobOrder.generatedHistory?.find(h => h.type === "Quote");

    // 2. Proforma Invoice
    const hasProforma = Boolean(
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Proforma Invoice")) ||
      (jobOrder as any).proformaInvoiceNumber ||
      (jobOrder as any).proformaGeneratedAt
    );
    const proformaRecord = jobOrder.generatedHistory?.find(
      h => h.type === "Proforma Invoice"
    );

    // 3. Purchase Order (PO) from Client
    const isPoBypassed = Boolean(jobOrder.poBypass?.bypassed);
    const hasPo = Boolean(
      (jobOrder.poNumber && jobOrder.poNumber.trim().length > 0) ||
      (jobOrder.poDocuments && jobOrder.poDocuments.length > 0) ||
      isPoBypassed
    );
    const poNum = jobOrder.poNumber || (jobOrder.poDocuments?.[0]?.name ? `${jobOrder.poDocuments.length} PO Doc(s) Attached` : isPoBypassed ? `Bypassed by ${jobOrder.poBypass?.authorizedByName || 'Admin'}` : null);

    // 4. Workshop Progression (Has it reached workshop?)
    const reachedWorkshop = Boolean(
      jobOrder.status === "In Progress" ||
      jobOrder.status === "Completed" ||
      jobOrder.status === "Billed" ||
      jobOrder.status === "Rented Out" ||
      jobOrder.isTreated ||
      jobOrder.treatedAt ||
      (jobOrder.items &&
        jobOrder.items.some(
          item => (item.completedStages && item.completedStages.length > 0) || item.isCompleted || (item.completedQuantity !== undefined && item.completedQuantity > 0)
        ))
    );

    // 5. Waybill (A): Third-Party / Partner Waybill (Subcontractor / External Processing)
    const partnerMovements = (jobOrder.movements || []).filter(m => m.type === "Partner");
    const hasPartnerWaybill = Boolean(
      partnerMovements.length > 0 ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Waybill" && h.recipientType === "Partner"))
    );
    const latestPartnerMovement = partnerMovements[partnerMovements.length - 1];

    // 6. Waybill (B): Customer Delivery Waybill (Final Client Dispatch)
    const customerMovements = (jobOrder.movements || []).filter(
      m => m.type === "Customer" || (!m.type && Boolean(m.recipientName))
    );
    const hasCustomerWaybill = Boolean(
      customerMovements.length > 0 ||
      (jobOrder.items && jobOrder.items.some(item => item.waybilled || (item.waybilledQuantity !== undefined && item.waybilledQuantity > 0))) ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(
          h => h.type === "Waybill" && (h.recipientType === "Customer" || !h.recipientType)
        ))
    );
    const latestCustomerMovement = customerMovements[customerMovements.length - 1];

    // 7. Document Uploads (Drawings, Photos, Certificates, Delivery Slips)
    const totalDocs =
      (jobOrder.requestDocuments?.length || 0) + (jobOrder.poDocuments?.length || 0);
    const hasDocuments = totalDocs > 0;

    // 8. Final Commercial / Tax Invoice
    const hasFinalInvoice = Boolean(
      jobOrder.status === "Billed" ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Invoice")) ||
      (jobOrder as any).invoiceNumber
    );
    const invoiceRecord = jobOrder.generatedHistory?.find(
      h => h.type === "Invoice"
    );

    // 9. Payment Status
    const isPaid = jobOrder.paymentStatus === "Fully Paid";
    const isPartiallyPaid = jobOrder.paymentStatus === "Partially Paid";

    // 10. Generated Document History
    const totalGeneratedDocs = jobOrder.generatedHistory?.length || 0;
    const hasGeneratedDocs = totalGeneratedDocs > 0;

    // Itemized Checklist in exact business execution sequence:
    const steps = [
      {
        id: "mail-request",
        title: "Client Mail / Work Request",
        done: hasMailRequest,
        icon: Mail,
        detail: hasMailRequest
          ? `${requestDocs.length} mail/request document(s) uploaded`
          : "No client mail or request document uploaded yet",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "quote",
        title: "Price Quotation (Quote)",
        done: hasQuote,
        icon: FileText,
        detail: hasQuote
          ? quoteRecord?.date
            ? `Quoted on ${format(new Date(quoteRecord.date), "MMM d, yyyy")}`
            : "Quote Generated"
          : "Quote not generated (or direct order)",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "proforma",
        title: "Proforma Invoice",
        done: hasProforma,
        icon: FileSignature,
        detail: hasProforma
          ? proformaRecord?.date
            ? `Issued on ${format(new Date(proformaRecord.date), "MMM d, yyyy")}`
            : "Proforma Invoice Generated"
          : "Not Generated yet",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "po",
        title: "Client Purchase Order (PO)",
        done: hasPo,
        icon: FileCheck,
        detail: hasPo
          ? isPoBypassed && (!jobOrder.poDocuments || jobOrder.poDocuments.length === 0)
            ? `PO Bypassed by Admin: ${jobOrder.poBypass?.authorizedByName || 'Authorized'}`
            : `PO: ${poNum}`
          : "Missing Client PO (Required before delivery)",
        urgency: !hasPo ? "high" : "neutral",
        optional: false,
      },
      {
        id: "workshop",
        title: "Workshop Reception & Work",
        done: reachedWorkshop,
        icon: Wrench,
        detail: reachedWorkshop
          ? jobOrder.status === "Completed"
            ? "Completed in Workshop"
            : "In Workshop / Stages in progress"
          : "Has NOT reached workshop (Intake only)",
        urgency: !reachedWorkshop ? "medium" : "neutral",
        optional: false,
      },
      {
        id: "partner-waybill",
        title: "Third-Party / Partner Waybill",
        done: hasPartnerWaybill,
        icon: Share2,
        detail: hasPartnerWaybill
          ? `Dispatched to partner: ${latestPartnerMovement?.recipientName || "Third Party"}`
          : "No Partner Waybill (Handled in-house)",
        urgency: "neutral",
        optional: true,
      },
      {
        id: "customer-waybill",
        title: "Customer Delivery Waybill",
        done: hasCustomerWaybill,
        icon: Truck,
        detail: hasCustomerWaybill
          ? `Delivered to client: ${latestCustomerMovement?.recipientName || jobOrder.customerName}`
          : "Customer Delivery Waybill Not Generated",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "invoice",
        title: "Final Commercial Invoice",
        done: hasFinalInvoice,
        icon: Receipt,
        detail: hasFinalInvoice
          ? invoiceRecord?.date
            ? `Billed on ${format(new Date(invoiceRecord.date), "MMM d, yyyy")}`
            : "Final Invoice Sent & Billed"
          : hasCustomerWaybill
          ? "CRITICAL: Delivered to client but Final Invoice NOT sent!"
          : "Final Invoice Not Issued (Pending delivery)",
        urgency: hasCustomerWaybill && !hasFinalInvoice ? "critical" : "neutral",
        optional: false,
      },
      {
        id: "payment",
        title: "Payment Settlement",
        done: isPaid,
        icon: CreditCard,
        detail: isPaid
          ? "Fully Paid"
          : isPartiallyPaid
          ? "Partially Paid"
          : "Payment Pending / Unpaid",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "documents",
        title: "Uploaded Documents & Files",
        done: hasDocuments,
        icon: Paperclip,
        detail: hasDocuments
          ? `${totalDocs} document(s) uploaded (PO/drawings/slips)`
          : "No documents attached to job",
        urgency: "neutral",
        optional: false,
      },
      {
        id: "generated-history",
        title: "Generated Document History",
        done: hasGeneratedDocs,
        icon: History,
        detail: hasGeneratedDocs
          ? `${totalGeneratedDocs} document(s) recorded in history`
          : "No generated documents recorded yet",
        urgency: "neutral",
        optional: false,
      },
    ];

    const completedCount = steps.filter(s => s.done).length;

    // Critical Alerts
    const alerts: { text: string; level: "critical" | "warning" | "info" }[] = [];

    if (hasCustomerWaybill && !hasFinalInvoice) {
      alerts.push({
        text: "Delivered to customer via Waybill, but Final Commercial Invoice has not been sent!",
        level: "critical",
      });
    }

    if (hasCustomerWaybill && !hasPo) {
      alerts.push({
        text: "Goods were delivered to client without an uploaded client Purchase Order (PO)!",
        level: "critical",
      });
    } else if (!hasPo) {
      alerts.push({
        text: "Client PO has not been uploaded. Upload client PO before confirming customer waybill.",
        level: "warning",
      });
    }

    if (hasProforma && !hasPo) {
      alerts.push({
        text: "Proforma Invoice has been sent. Awaiting client to send their official PO.",
        level: "info",
      });
    }

    if (!reachedWorkshop && jobOrder.status === "Not Started") {
      alerts.push({
        text: "Job has not gotten to the workshop yet (requires workshop dispatch).",
        level: "info",
      });
    }

    return {
      steps,
      completedCount,
      totalSteps: steps.length,
      alerts,
      isFullyFulfilled: steps.filter(s => !s.optional).every(s => s.done),
    };
  }, [jobOrder]);

  return (
    <HoverCard openDelay={250} closeDelay={150}>
      <HoverCardTrigger asChild className={className}>
        {children}
      </HoverCardTrigger>
      <HoverCardContent
        side={side}
        align={align}
        className="w-[390px] p-0 shadow-2xl border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden z-50 bg-popover"
      >
        {/* Header */}
        <div className="p-3.5 bg-muted/40 border-b space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono font-bold text-sm text-foreground">
                #{jobOrder.jobOrderNumber}
              </span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                {jobOrder.type || "Order"}
              </Badge>
            </div>
            <Badge
              variant={analysis.isFullyFulfilled ? "default" : "secondary"}
              className={cn(
                "text-[10px] font-semibold px-2 py-0.5",
                analysis.isFullyFulfilled
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
              )}
            >
              {analysis.completedCount}/{analysis.totalSteps} Completed
            </Badge>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
            <Building2 className="h-3 w-3 shrink-0 text-primary" />
            <span className="font-medium text-foreground truncate">
              {jobOrder.customerName || "Customer not specified"}
            </span>
            <span>•</span>
            <span className="shrink-0">
              {jobOrder.date ? format(new Date(jobOrder.date), "MMM d, yyyy") : ""}
            </span>
          </div>
        </div>

        {/* Alerts Banner */}
        {analysis.alerts.length > 0 && (
          <div className="p-2.5 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 space-y-1.5">
            {analysis.alerts.map((alert, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-start gap-1.5 text-[11px] leading-tight font-medium rounded p-1.5",
                  alert.level === "critical"
                    ? "bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-300 dark:border-rose-900"
                    : alert.level === "warning"
                    ? "bg-amber-100/80 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200"
                    : "bg-blue-100/70 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200 border border-blue-200"
                )}
              >
                {alert.level === "critical" ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <span>{alert.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Interactive Fulfillment Checklist */}
        <div className="p-3 space-y-2 max-h-[360px] overflow-y-auto">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span>Transaction & Production Flow</span>
            <span className="text-[10px] font-mono lowercase text-primary">live guide</span>
          </div>

          <div className="space-y-1.5">
            {analysis.steps.map(step => {
              const StepIcon = step.icon;
              return (
                <div
                  key={step.id}
                  className={cn(
                    "flex items-center justify-between p-2 rounded-lg border text-xs transition-colors",
                    step.done
                      ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50"
                      : step.urgency === "critical"
                      ? "bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 shadow-xs"
                      : step.urgency === "high"
                      ? "bg-amber-50/60 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800"
                      : "bg-card border-slate-200 dark:border-slate-800"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <div
                      className={cn(
                        "p-1 rounded-md shrink-0",
                        step.done
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      <StepIcon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "font-semibold truncate",
                            step.done
                              ? "text-slate-900 dark:text-slate-100"
                              : "text-slate-600 dark:text-slate-400"
                          )}
                        >
                          {step.title}
                        </span>
                        {step.optional && (
                          <span className="text-[10px] text-muted-foreground">(Optional)</span>
                        )}
                      </div>
                      <p
                        className={cn(
                          "text-[10px] truncate",
                          step.done
                            ? "text-emerald-700 dark:text-emerald-400 font-medium"
                            : step.urgency === "critical"
                            ? "text-rose-700 dark:text-rose-400 font-semibold"
                            : "text-muted-foreground"
                        )}
                      >
                        {step.detail}
                      </p>
                    </div>
                  </div>

                  {/* Status Indicator Icon */}
                  <div className="shrink-0 pl-1">
                    {step.done ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>
                    ) : (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 text-[11px] font-semibold",
                          step.urgency === "critical"
                            ? "text-rose-600"
                            : step.urgency === "high"
                            ? "text-amber-600"
                            : "text-slate-400"
                        )}
                      >
                        {step.urgency === "critical" ? (
                          <AlertTriangle className="h-4 w-4 text-rose-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                        )}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer info & prompt */}
        <div className="p-2.5 bg-muted/30 border-t flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Click to open full job details</span>
          <span className="font-semibold text-primary">Open Job Order →</span>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
