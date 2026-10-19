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
  Warehouse,
  PackageCheck,
  ClipboardCheck,
  Briefcase,
  CreditCard,
  Info,
  Paperclip,
} from "lucide-react";
import type { Request } from "@/lib/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

interface RequestHoverInsightProps {
  request: Request;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  className?: string;
  currency?: string;
}

export function RequestHoverInsight({
  request,
  children,
  side = "right",
  align = "start",
  className,
  currency = "₦",
}: RequestHoverInsightProps) {
  const analysis = useMemo(() => {
    const isFromStock =
      request.requestAssociation === "FROM_STOCK" ||
      request.jobOrderId === "FROM_STOCK" ||
      Boolean(request.isStockRequisition);

    const isForStock =
      request.requestAssociation === "FOR_STOCK" ||
      request.jobOrderId === "FOR_STOCK" ||
      Boolean((request as any).isPurchaseForStock);

    // 1. Approval Status
    const isApproved =
      request.status === "Approved" || request.status === "Completed";
    const isRejected = request.status === "Rejected";

    // 2. Issuance / Inventory Movement
    // In workflow, once Approved and issued, isMovedToInventory or items issued
    const isIssuedOrMoved = Boolean(
      request.isMovedToInventory ||
      request.status === "Completed" ||
      (request.items &&
        request.items.some(
          i => (i.utilizedQuantity !== undefined && i.utilizedQuantity > 0) || (i as any).issued
        ))
    );

    // 3. Usage Inspection
    const isInspected = Boolean(
      (request as any).isInspected ||
      (request.items &&
        request.items.some(i => i.utilizedQuantity !== undefined || (i as any).inspectedAt))
    );

    // 4. Job Linkage
    const isJobLinked = Boolean(
      request.jobOrderId &&
      request.jobOrderId !== "FOR_STOCK" &&
      request.jobOrderId !== "FROM_STOCK" &&
      request.jobOrderId !== "GENERAL_EXPENSE"
    );

    const steps = [
      {
        id: "submission",
        title: "Request Submitted",
        done: true,
        icon: FileText,
        detail: `${request.items?.length || 0} item(s) by ${request.requesterName || "Staff"}`,
        urgency: "neutral",
      },
      {
        id: "approval",
        title: "Management Approval",
        done: isApproved,
        icon: CheckCircle2,
        detail: isApproved
          ? "Approved by Manager / Management"
          : isRejected
          ? "Request was Rejected"
          : "Pending Approval / Under Review",
        urgency: isRejected ? "critical" : !isApproved ? "high" : "neutral",
      },
      {
        id: "issuance",
        title: isFromStock ? "Store Stock-Out" : "Purchase & Receipt",
        done: isIssuedOrMoved,
        icon: isFromStock ? Warehouse : PackageCheck,
        detail: isIssuedOrMoved
          ? isFromStock
            ? "Issued from Stock by Storekeeper"
            : "Received into Inventory / Operations"
          : isFromStock
          ? "Pending physical issuance from stock"
          : "Pending procurement & receipt",
        urgency: isApproved && !isIssuedOrMoved ? "high" : "neutral",
      },
      {
        id: "usage",
        title: "Usage Inspection & Audit",
        done: isInspected,
        icon: ClipboardCheck,
        detail: isInspected
          ? "Usage audited and reconciled"
          : "Usage inspection pending in audit module",
        urgency: "neutral",
      },
      {
        id: "documents",
        title: "Attached Supporting Documents",
        done: (request.requestDocuments?.length || 0) > 0,
        icon: Paperclip,
        detail: (request.requestDocuments?.length || 0) > 0
          ? `${request.requestDocuments?.length} document(s) uploaded (receipts/quotes/slips)`
          : "No supporting documents attached",
        urgency: "neutral",
      },
      {
        id: "linkage",
        title: "Job Order Link",
        done: isJobLinked,
        icon: Briefcase,
        detail: isJobLinked
          ? `Linked to Job: ${(request as any).jobOrderNumber || request.jobOrderId}`
          : isForStock
          ? "Replenishment for Stock Catalog"
          : isFromStock
          ? "Direct Departmental Material Request"
          : "General Operating Expenditure",
        urgency: "neutral",
      },
    ];

    const completedCount = steps.filter(s => s.done).length;

    const alerts: { text: string; level: "critical" | "warning" | "info" }[] = [];

    if (!isApproved && !isRejected) {
      alerts.push({
        text: "This request requires Management Approval before items can be issued.",
        level: "warning",
      });
    }

    if (isApproved && !isIssuedOrMoved && isFromStock) {
      alerts.push({
        text: "Approved: Awaiting Storekeeper to physically issue items in Stock-Out.",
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
  }, [request]);

  return (
    <HoverCard openDelay={250} closeDelay={150}>
      <HoverCardTrigger asChild className={className}>
        {children}
      </HoverCardTrigger>
      <HoverCardContent
        side={side}
        align={align}
        className="w-[340px] p-0 shadow-2xl border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden z-50 bg-popover"
      >
        {/* Header */}
        <div className="p-3.5 bg-muted/40 border-b space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono font-bold text-sm text-foreground">
                {request.purchaseOrderNumber || `#${request.id.substring(0, 7)}`}
              </span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                {request.requestAssociation || (request.isStockRequisition ? "FROM_STOCK" : "DIRECT")}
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
              {analysis.completedCount}/{analysis.totalSteps} Steps
            </Badge>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>By {request.requesterName || "Staff"}</span>
            <span>{request.date ? format(new Date(request.date), "MMM d, yyyy") : ""}</span>
          </div>
        </div>

        {/* Alerts */}
        {analysis.alerts.length > 0 && (
          <div className="p-2.5 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 space-y-1">
            {analysis.alerts.map((alert, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-start gap-1.5 text-[11px] leading-tight font-medium rounded p-1.5",
                  alert.level === "warning"
                    ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200"
                    : "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200 border border-blue-200"
                )}
              >
                <Info className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{alert.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Checklist */}
        <div className="p-3 space-y-1.5">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Fulfillment Checklist
          </div>

          <div className="space-y-1.5">
            {analysis.steps.map(step => {
              const StepIcon = step.icon;
              return (
                <div
                  key={step.id}
                  className={cn(
                    "flex items-center justify-between p-2 rounded-lg border text-xs",
                    step.done
                      ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50"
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
                      <span className="font-semibold truncate text-slate-900 dark:text-slate-100 block">
                        {step.title}
                      </span>
                      <p className="text-[10px] text-muted-foreground truncate">{step.detail}</p>
                    </div>
                  </div>

                  <div className="shrink-0 pl-1">
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-2.5 bg-muted/30 border-t flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Click row to view items</span>
          <span className="font-semibold text-primary">Preview Details →</span>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
