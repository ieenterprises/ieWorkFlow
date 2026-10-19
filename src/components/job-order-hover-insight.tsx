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
  // 1. Analyze Job Order Lifecycle fulfillment states
  const analysis = useMemo(() => {
    // A. Proforma Invoice
    const hasProforma = Boolean(
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Proforma Invoice")) ||
      (jobOrder as any).proformaInvoiceNumber ||
      (jobOrder as any).proformaGeneratedAt
    );
    const proformaRecord = jobOrder.generatedHistory?.find(
      h => h.type === "Proforma Invoice"
    );

    // B. Purchase Order (PO) from Client
    const hasPo = Boolean(
      (jobOrder.poNumber && jobOrder.poNumber.trim().length > 0) ||
      (jobOrder.poDocuments && jobOrder.poDocuments.length > 0)
    );
    const poNum = jobOrder.poNumber || (jobOrder.poDocuments?.[0]?.name ? "Document Attached" : null);

    // C. Workshop Progression (Has it reached workshop?)
    const reachedWorkshop = Boolean(
      jobOrder.status === "In Progress" ||
      jobOrder.status === "Completed" ||
      jobOrder.status === "Billed" ||
      jobOrder.status === "Rented Out" ||
      jobOrder.isTreated ||
      jobOrder.treatedAt ||
      (jobOrder.items &&
        jobOrder.items.some(
          item => (item.completedStages && item.completedStages.length > 0) || item.isCompleted
        ))
    );

    // D. Waybill / Delivery Generation
    const hasWaybill = Boolean(
      (jobOrder.movements && jobOrder.movements.length > 0) ||
      (jobOrder.items && jobOrder.items.some(item => item.waybilled)) ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Waybill"))
    );
    const waybillMovement = jobOrder.movements?.[jobOrder.movements.length - 1];

    // E. Final Commercial / Tax Invoice
    const hasFinalInvoice = Boolean(
      jobOrder.status === "Billed" ||
      (jobOrder.generatedHistory &&
        jobOrder.generatedHistory.some(h => h.type === "Invoice")) ||
      (jobOrder as any).invoiceNumber
    );
    const invoiceRecord = jobOrder.generatedHistory?.find(
      h => h.type === "Invoice"
    );

    // F. Payment Status
    const isPaid = jobOrder.paymentStatus === "Fully Paid";
    const isPartiallyPaid = jobOrder.paymentStatus === "Partially Paid";

    // Checklist array
    const steps = [
      {
        id: "proforma",
        title: "Proforma Invoice",
        done: hasProforma,
        icon: FileText,
        detail: hasProforma
          ? proformaRecord?.date
            ? `Issued on ${format(new Date(proformaRecord.date), "MMM d, yyyy")}`
            : "Proforma Invoice Generated"
          : "Not Generated yet",
        urgency: "neutral",
      },
      {
        id: "po",
        title: "Client Purchase Order (PO)",
        done: hasPo,
        icon: FileCheck,
        detail: hasPo ? `PO: ${poNum}` : "Missing Client PO (Required)",
        urgency: !hasPo ? "high" : "neutral",
      },
      {
        id: "workshop",
        title: "Workshop Reception",
        done: reachedWorkshop,
        icon: Wrench,
        detail: reachedWorkshop
          ? jobOrder.status === "Completed"
            ? "Completed in Workshop"
            : "In Workshop / Stages in progress"
          : "Has NOT reached workshop (Intake only)",
        urgency: !reachedWorkshop ? "medium" : "neutral",
      },
      {
        id: "waybill",
        title: "Delivery Waybill",
        done: hasWaybill,
        icon: Truck,
        detail: hasWaybill
          ? `Dispatched / Waybill confirmed${waybillMovement?.recipientName ? ` to ${waybillMovement.recipientName}` : ""}`
          : "Waybill Not Generated (Delivery pending)",
        urgency: "neutral",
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
          : hasWaybill
          ? "CRITICAL: Delivered but Invoice NOT sent!"
          : "Invoice Not Issued (Pending delivery/billing)",
        urgency: hasWaybill && !hasFinalInvoice ? "critical" : "neutral",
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
      },
    ];

    const completedCount = steps.filter(s => s.done).length;

    // Critical Alerts
    const alerts: { text: string; level: "critical" | "warning" | "info" }[] = [];

    if (hasWaybill && !hasFinalInvoice) {
      alerts.push({
        text: "Job delivered via Waybill but Final Commercial Invoice has not been sent!",
        level: "critical",
      });
    }

    if (hasWaybill && !hasPo) {
      alerts.push({
        text: "Delivered to client without an uploaded client Purchase Order (PO)!",
        level: "critical",
      });
    } else if (!hasPo) {
      alerts.push({
        text: "Client PO has not been uploaded. Request PO from client before delivery.",
        level: "warning",
      });
    }

    if (!reachedWorkshop && jobOrder.status === "Not Started") {
      alerts.push({
        text: "Job has not gotten to the workshop yet.",
        level: "info",
      });
    }

    return {
      steps,
      completedCount,
      totalSteps: steps.length,
      alerts,
      isFullyFulfilled: completedCount === steps.length,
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
        className="w-[360px] p-0 shadow-2xl border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden z-50 bg-popover"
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
              {analysis.completedCount}/{analysis.totalSteps} Fulfilled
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

        {/* Alerts Banner (if any urgent warnings) */}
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
        <div className="p-3 space-y-2">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span>Fulfillment Checklist</span>
            <span className="text-[10px] font-mono lowercase">hover guide</span>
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
          <span>Click to open and manage this job</span>
          <span className="font-semibold text-primary">View Details →</span>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
