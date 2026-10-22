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
  TrendingDown,
  Building,
  RotateCcw,
  Sparkles,
  Banknote,
  History,
} from "lucide-react";
import type { Request } from "@/lib/types";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { useSettings } from "@/hooks/use-settings";
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";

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
  const { currency: settingsCurrency, exchangeRates } = useSettings();
  const baseCurrency = settingsCurrency || currency || "₦";
  const reqCurr = request.currency || baseCurrency;
  const isForeign = reqCurr !== baseCurrency;
  const reqSym = getCurrencySymbol(reqCurr);
  const baseSym = getCurrencySymbol(baseCurrency);
  const conv = convertToBaseCurrency(request.totalCost || 0, reqCurr, baseCurrency, exchangeRates, request.exchangeRate);

  const analysis = useMemo(() => {
    // 1. Determine Association Type
    const isNonCurrentAsset =
      request.requestAssociation === "NON_CURRENT_ASSET" ||
      request.expenditureType === "CAPEX" ||
      request.expenseCategoryId === "MANUAL_ASSET" ||
      request.expenseCategoryName?.toLowerCase().includes("non-current asset");

    const isForStock =
      !isNonCurrentAsset &&
      (request.requestAssociation === "FOR_STOCK" ||
        request.jobOrderId === "FOR_STOCK" ||
        Boolean((request as any).isPurchaseForStock));

    const isFromStock =
      !isNonCurrentAsset &&
      !isForStock &&
      (request.requestAssociation === "FROM_STOCK" ||
        request.jobOrderId === "FROM_STOCK" ||
        Boolean(request.isStockRequisition));

    const isGeneralExpense = !isNonCurrentAsset && !isForStock && !isFromStock;

    // 2. Determine Job Association
    const jobOrderNum =
      (request as any).jobOrderNumber ||
      (request.jobOrderId &&
      request.jobOrderId !== "FOR_STOCK" &&
      request.jobOrderId !== "FROM_STOCK" &&
      request.jobOrderId !== "GENERAL_EXPENSE"
        ? request.jobOrderId
        : null);

    const isJobLinked = Boolean(jobOrderNum);

    // 3. Approval Status
    const isApproved =
      request.status === "Approved" || request.status === "Completed";
    const isRejected = request.status === "Rejected";

    // 4. Physical Issuance / Stock Movement
    const isIssuedOrMoved = Boolean(
      request.isMovedToInventory ||
      request.status === "Completed" ||
      (request.items &&
        request.items.some(
          i => (i.utilizedQuantity !== undefined && i.utilizedQuantity > 0) || (i as any).issued
        ))
    );

    // 5. Usage Inspection
    const isInspected = Boolean(
      (request as any).isInspected ||
      (request.items &&
        request.items.some(i => i.utilizedQuantity !== undefined || (i as any).inspectedAt))
    );

    // 6. Supporting Documents
    const totalDocs = request.requestDocuments?.length || 0;
    const hasDocuments = totalDocs > 0;

    // 7. Payment Status
    const isPaid = request.paymentStatus === "Fully Paid";
    const isPartiallyPaid = request.paymentStatus === "Partially Paid";

    // 8. Operations Account Status
    const isMovedToOpsAccount = request.operationsAccountStatus === "Added";

    // 9. Generated Document History
    const totalGeneratedDocs = request.generatedHistory?.length || 0;
    const hasGeneratedDocs = totalGeneratedDocs > 0;

    // Build Tailored Steps & Alerts based on Request Association
    let typeTitle = "Material Requisition";
    let typeBadge = "Request";
    let typeColor = "bg-primary/10 text-primary border-primary/20";
    let steps: {
      id: string;
      title: string;
      done: boolean;
      icon: any;
      detail: string;
      urgency: "neutral" | "high" | "critical";
      optional?: boolean;
    }[] = [];
    const alerts: { text: string; level: "critical" | "warning" | "info" }[] = [];

    if (isFromStock) {
      // =====================================================================
      // CASE A: FROM_STOCK (Internal Warehouse Material Request)
      // =====================================================================
      typeTitle = "Store Material Request (From Stock)";
      typeBadge = "From Stock";
      typeColor = "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300";

      steps = [
        {
          id: "submission",
          title: "Material Requisition Submitted",
          done: true,
          icon: FileText,
          detail: `${request.items?.length || 0} item(s) requested from warehouse inventory`,
          urgency: "neutral",
        },
        {
          id: "approval",
          title: "Manager / Department Approval",
          done: isApproved,
          icon: CheckCircle2,
          detail: isApproved
            ? "Approved by Manager / HOD"
            : isRejected
            ? "Requisition was Rejected"
            : "Awaiting Manager Approval",
          urgency: isRejected ? "critical" : !isApproved ? "high" : "neutral",
        },
        {
          id: "issuance",
          title: "Storekeeper Stock-Out (Issuance)",
          done: isIssuedOrMoved,
          icon: Warehouse,
          detail: isIssuedOrMoved
            ? "Issued from Stock by Storekeeper"
            : isApproved
            ? "Pending physical issuance from Stock Out page"
            : "Cannot issue until request is Approved",
          urgency: isApproved && !isIssuedOrMoved ? "high" : "neutral",
        },
        {
          id: "usage",
          title: "Usage Inspection & Unused Returns",
          done: isInspected,
          icon: ClipboardCheck,
          detail: isInspected
            ? "Usage inspected & unused parts reconciled"
            : "Usage audit pending in Usage Inspection",
          urgency: "neutral",
        },
        {
          id: "documents",
          title: "Requisition Slips & Photos",
          done: hasDocuments,
          icon: Paperclip,
          detail: hasDocuments
            ? `${totalDocs} document(s) / photos uploaded`
            : "No documents attached",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "job-link",
          title: isJobLinked ? `Job Order Link (#${jobOrderNum})` : "General Store Requisition",
          done: isJobLinked,
          icon: Briefcase,
          detail: isJobLinked
            ? `Assigned to Job Order #${jobOrderNum} (Material Cost Tracked)`
            : "Departmental/Workshop internal request (Not tied to a Job)",
          urgency: "neutral",
          optional: !isJobLinked,
        },
        {
          id: "operations-account",
          title: "Moving to Operations Account",
          done: isMovedToOpsAccount,
          icon: Banknote,
          detail: isMovedToOpsAccount
            ? "Moved to Operations Account"
            : "Store requisition (Internal warehouse draw - Not moved to operations float)",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "generated-history",
          title: "Generated Document History",
          done: hasGeneratedDocs,
          icon: History,
          detail: hasGeneratedDocs
            ? `${totalGeneratedDocs} document(s) generated in history`
            : "No generated documents recorded yet",
          urgency: "neutral",
          optional: false,
        },
      ];

      if (isApproved && !isIssuedOrMoved) {
        alerts.push({
          text: "Storekeeper Action: This request is Approved. Go to Stock In / Stock Out to physically issue items.",
          level: "info",
        });
      }

      if (isIssuedOrMoved && !isInspected) {
        alerts.push({
          text: "Audit: Items have been issued. Confirm utilization or return unused stock in Usage Inspection.",
          level: "info",
        });
      }

    } else if (isForStock) {
      // =====================================================================
      // CASE B: FOR_STOCK (Procurement for Warehouse Restocking)
      // =====================================================================
      typeTitle = "Inventory Replenishment (For Stock)";
      typeBadge = "For Stock";
      typeColor = "bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300";

      steps = [
        {
          id: "submission",
          title: "Restock Requisition Submitted",
          done: true,
          icon: FileText,
          detail: `${request.items?.length || 0} catalog item(s) to restock from vendor`,
          urgency: "neutral",
        },
        {
          id: "approval",
          title: "Management & Finance Approval",
          done: isApproved,
          icon: CheckCircle2,
          detail: isApproved
            ? "Approved for Procurement"
            : isRejected
            ? "Restock Requisition Rejected"
            : "Awaiting Management Purchase Approval",
          urgency: isRejected ? "critical" : !isApproved ? "high" : "neutral",
        },
        {
          id: "documents",
          title: "Vendor Quotes & Proforma Bills",
          done: hasDocuments,
          icon: Paperclip,
          detail: hasDocuments
            ? `${totalDocs} vendor document(s) uploaded`
            : "No vendor quotes or bills attached",
          urgency: "neutral",
        },
        {
          id: "payment",
          title: "Supplier Payment Settlement",
          done: isPaid,
          icon: CreditCard,
          detail: isPaid
            ? "Fully Paid to Supplier"
            : isPartiallyPaid
            ? "Partially Paid"
            : "Payment Pending to Vendor",
          urgency: "neutral",
        },
        {
          id: "stock-in",
          title: "Physical Goods Receipt & Stock-In",
          done: isIssuedOrMoved,
          icon: PackageCheck,
          detail: isIssuedOrMoved
            ? "Received & Added into Inventory Catalog"
            : "Pending delivery arrival & warehouse stock-in",
          urgency: isApproved && isPaid && !isIssuedOrMoved ? "high" : "neutral",
        },
        {
          id: "operations-account",
          title: "Moving to Operations Account",
          done: isMovedToOpsAccount,
          icon: Banknote,
          detail: isMovedToOpsAccount
            ? "Moved to Operations Account"
            : "Not moved to Operations Account (Optional based on request type)",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "generated-history",
          title: "Generated Document History",
          done: hasGeneratedDocs,
          icon: History,
          detail: hasGeneratedDocs
            ? `${totalGeneratedDocs} document(s) generated in history`
            : "No generated documents recorded yet",
          urgency: "neutral",
          optional: false,
        },
      ];

      if (isPaid && !isIssuedOrMoved) {
        alerts.push({
          text: "Procurement Alert: Supplier paid but items have not been received into inventory catalog.",
          level: "warning",
        });
      }

    } else if (isNonCurrentAsset) {
      // =====================================================================
      // CASE C: NON_CURRENT_ASSET / CAPEX (Fixed Asset / Equipment)
      // =====================================================================
      typeTitle = "Capital Asset Requisition (CAPEX)";
      typeBadge = "Non-Current Asset";
      typeColor = "bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/40 dark:text-indigo-300";

      steps = [
        {
          id: "submission",
          title: "Asset Proposal Submitted",
          done: true,
          icon: FileText,
          detail: `Fixed asset requisition by ${request.requesterName || "Staff"}`,
          urgency: "neutral",
        },
        {
          id: "approval",
          title: "Executive Board Approval",
          done: isApproved,
          icon: CheckCircle2,
          detail: isApproved
            ? "Approved by Owner / Management"
            : isRejected
            ? "CAPEX Requisition Rejected"
            : "Awaiting Executive Board Approval",
          urgency: isRejected ? "critical" : !isApproved ? "high" : "neutral",
        },
        {
          id: "documents",
          title: "Asset Quotations & Warranty",
          done: hasDocuments,
          icon: Paperclip,
          detail: hasDocuments
            ? `${totalDocs} contract/warranty document(s) attached`
            : "No supplier quotations or warranties attached",
          urgency: "neutral",
        },
        {
          id: "payment",
          title: "Capital Disbursement",
          done: isPaid,
          icon: CreditCard,
          detail: isPaid
            ? "Asset Fully Paid & Disbursed"
            : isPartiallyPaid
            ? "Deposit Paid / Milestone In Progress"
            : "Asset Payment Pending",
          urgency: "neutral",
        },
        {
          id: "registration",
          title: "Asset Commissioning & Registry",
          done: isIssuedOrMoved,
          icon: Building,
          detail: isIssuedOrMoved
            ? "Commissioned & Logged in Fixed Asset Register"
            : "Pending physical delivery & asset commissioning",
          urgency: "neutral",
        },
        {
          id: "job-link",
          title: isJobLinked ? `Project Link (#${jobOrderNum})` : "General Corporate Asset",
          done: isJobLinked,
          icon: Briefcase,
          detail: isJobLinked
            ? `Dedicated to Project/Job #${jobOrderNum}`
            : "Enterprise capital asset (Company-wide)",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "operations-account",
          title: "Moving to Operations Account",
          done: isMovedToOpsAccount,
          icon: Banknote,
          detail: isMovedToOpsAccount
            ? "Moved to Operations Account"
            : "Not moved to Operations Account (Optional based on request type)",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "generated-history",
          title: "Generated Document History",
          done: hasGeneratedDocs,
          icon: History,
          detail: hasGeneratedDocs
            ? `${totalGeneratedDocs} document(s) generated in history`
            : "No generated documents recorded yet",
          urgency: "neutral",
          optional: false,
        },
      ];

    } else {
      // =====================================================================
      // CASE D: GENERAL_EXPENSE / DIRECT (Direct Operating Expenditure)
      // =====================================================================
      typeTitle = isJobLinked
        ? `Direct Job Expense (#${jobOrderNum})`
        : "Operating Expense Requisition";
      typeBadge = isJobLinked ? "Direct Job Expense" : "General Expense";
      typeColor = isJobLinked
        ? "bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300"
        : "bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-900 dark:text-slate-200";

      steps = [
        {
          id: "submission",
          title: "Expense Requisition Submitted",
          done: true,
          icon: FileText,
          detail: `${request.items?.length || 0} item(s) / service lines submitted`,
          urgency: "neutral",
        },
        {
          id: "approval",
          title: "Management Approval",
          done: isApproved,
          icon: CheckCircle2,
          detail: isApproved
            ? "Approved by Management"
            : isRejected
            ? "Requisition Rejected"
            : "Pending Management Approval",
          urgency: isRejected ? "critical" : !isApproved ? "high" : "neutral",
        },
        {
          id: "documents",
          title: "Receipts, Invoices & Vouchers",
          done: hasDocuments,
          icon: Paperclip,
          detail: hasDocuments
            ? `${totalDocs} receipt(s) / vouchers attached`
            : "No supporting receipts or vouchers attached",
          urgency: "neutral",
        },
        {
          id: "payment",
          title: "Disbursement & Payment",
          done: isPaid,
          icon: CreditCard,
          detail: isPaid
            ? "Disbursed / Reimbursed"
            : isPartiallyPaid
            ? "Partially Disbursed"
            : "Payment / Reimbursement Pending",
          urgency: "neutral",
        },
        {
          id: "job-link",
          title: isJobLinked ? `Job Order Cost Attribution (#${jobOrderNum})` : "General Overhead",
          done: isJobLinked,
          icon: Briefcase,
          detail: isJobLinked
            ? `Attributed directly to Job Order #${jobOrderNum} (Included in Job Costing)`
            : "General corporate overhead / Administrative expenditure",
          urgency: "neutral",
          optional: !isJobLinked,
        },
        {
          id: "operations-account",
          title: "Moving to Operations Account",
          done: isMovedToOpsAccount,
          icon: Banknote,
          detail: isMovedToOpsAccount
            ? "Moved to Operations Account"
            : "Not moved to Operations Account (Optional based on request type)",
          urgency: "neutral",
          optional: true,
        },
        {
          id: "generated-history",
          title: "Generated Document History",
          done: hasGeneratedDocs,
          icon: History,
          detail: hasGeneratedDocs
            ? `${totalGeneratedDocs} document(s) generated in history`
            : "No generated documents recorded yet",
          urgency: "neutral",
          optional: false,
        },
      ];

      if (!hasDocuments) {
        alerts.push({
          text: "Documentation: Upload vendor invoices, payment vouchers, or receipts to substantiate this expense.",
          level: "info",
        });
      }

      if (isJobLinked) {
        alerts.push({
          text: `Cost Impact: This expense of ${reqSym}${(request.totalCost || 0).toLocaleString()}${isForeign ? ` (≈ ${baseSym}${conv.baseAmount.toLocaleString()})` : ""} is absorbed into Job Order #${jobOrderNum}.`,
          level: "info",
        });
      }
    }

    if (!isApproved && !isRejected) {
      alerts.unshift({
        text: "This requisition is currently Pending Management Approval.",
        level: "warning",
      });
    }

    const completedCount = steps.filter(s => s.done).length;

    return {
      typeTitle,
      typeBadge,
      typeColor,
      isJobLinked,
      jobOrderNum,
      isFromStock,
      isForStock,
      isNonCurrentAsset,
      steps,
      completedCount,
      totalSteps: steps.length,
      alerts,
      isFullyFulfilled: steps.filter(s => !s.optional).every(s => s.done),
    };
  }, [request, baseCurrency, exchangeRates, reqSym, isForeign, baseSym, conv]);

  return (
    <HoverCard openDelay={250} closeDelay={150}>
      <HoverCardTrigger asChild className={className}>
        {children}
      </HoverCardTrigger>
      <HoverCardContent
        side={side}
        align={align}
        className="w-[370px] p-0 shadow-2xl border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden z-50 bg-popover"
      >
        {/* Header */}
        <div className="p-3.5 bg-muted/40 border-b space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono font-bold text-sm text-foreground">
                {request.purchaseOrderNumber || `#${request.id.substring(0, 7)}`}
              </span>
              <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0 font-medium", analysis.typeColor)}>
                {analysis.typeBadge}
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

          <div className="flex items-center justify-between text-xs text-muted-foreground flex-wrap gap-1">
            <div className="flex items-center gap-1.5">
              <span>By {request.requesterName || "Staff"}</span>
              {analysis.isJobLinked && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 bg-primary/10 text-primary font-mono">
                  Job #{analysis.jobOrderNum}
                </Badge>
              )}
            </div>
            <span className="shrink-0">{request.date ? format(new Date(request.date), "MMM d, yyyy") : ""}</span>
          </div>

          <div className="flex items-center justify-between text-xs pt-1 border-t border-border/40">
            <span className="text-muted-foreground">{analysis.typeTitle}</span>
            <div className="text-right">
              <span className="font-mono font-bold text-foreground">
                {reqSym}{(request.totalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {isForeign && (
                <div className="text-[10px] text-muted-foreground font-mono">
                  ≈ {baseSym}{conv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Alerts Banner */}
        {analysis.alerts.length > 0 && (
          <div className="p-2.5 bg-amber-50/90 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 space-y-1">
            {analysis.alerts.map((alert, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex items-start gap-1.5 text-[11px] leading-tight font-medium rounded p-1.5",
                  alert.level === "warning"
                    ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200"
                    : alert.level === "critical"
                    ? "bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200 border border-rose-300"
                    : "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200 border border-blue-200"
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

        {/* Checklist */}
        <div className="p-3 space-y-1.5 max-h-[340px] overflow-y-auto">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
            <span>Fulfillment Workflow</span>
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
                        <span className="font-semibold truncate text-slate-900 dark:text-slate-100">
                          {step.title}
                        </span>
                        {step.optional && (
                          <span className="text-[10px] text-muted-foreground">(Optional)</span>
                        )}
                      </div>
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
          <span>Click PO # to view line items</span>
          <span className="font-semibold text-primary">Open Preview →</span>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}
