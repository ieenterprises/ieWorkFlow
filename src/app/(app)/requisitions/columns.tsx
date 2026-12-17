
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2, Printer, PackagePlus, Send, File as FileIcon, Eye, ShoppingCart, Warehouse, ArrowRight, Check, FolderCheck, FolderUp, Paperclip, PlusCircle, MinusCircle, Briefcase, Clock, CalendarCheck, RotateCcw, UserCheck, XCircle } from "lucide-react"
import { updateDoc, doc } from "firebase/firestore"
import { db } from "@/lib/firebase"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Request, User } from "@/lib/types"
import { PaymentStatusBadge } from "@/components/job-status-badge"
import { RequestHoverInsight } from "@/components/request-hover-insight"
import { getRequisitionWorkflowTab } from "@/lib/request-signatory-actions"
import { getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency"


export type RequisitionRow = Request & {
  jobOrderNumber?: string;
  requesterName?: string;
  createdByName?: string;
  assigneeName?: string;
  approvedByName?: string;
  amountPaid: number;
  currentAssigneeNames?: string[];
  movementSteps?: { name: string; isFinalApprover: boolean }[];
}

type GetColumnsProps = {
    currency: string;
    exchangeRates?: Record<string, number>;
    isPrivilegedUser: boolean;
    loggedInUser: User | null;
    handleOpenRequisitionDialog: (req: Request) => void;
    handleOpenPrintDialog: (req: Request) => void;
    handleDeleteRequisition: (id: string) => void;
    onPreviewRequest: (request: Request) => void;
    onMoveToInventory?: (requisitionId: string) => void;
    onToggleOperationsAccount?: (request: Request) => void;
    onGenerateRestock?: (request: Request) => void;
    onUploadDocuments?: (request: Request) => void;
    onReconcilePayment?: (request: Request) => void;
    onReviewRequest?: (request: Request) => void;
    onMoveToReview?: (request: Request) => void;
    onMoveToApproval?: (request: Request) => void;
    onReturnToReview?: (request: Request) => void;
    onCancelRequest?: (request: Request) => void;
    onApproveRequest?: (request: Request) => void;
}

export const getColumns = ({
    currency,
    exchangeRates,
    isPrivilegedUser,
    loggedInUser,
    handleOpenRequisitionDialog,
    handleOpenPrintDialog,
    handleDeleteRequisition,
    onPreviewRequest,
    onMoveToInventory,
    onToggleOperationsAccount,
    onGenerateRestock,
    onUploadDocuments,
    onReconcilePayment,
    onReviewRequest,
    onMoveToReview,
    onMoveToApproval,
    onReturnToReview,
    onCancelRequest,
    onApproveRequest,
}: GetColumnsProps): ColumnDef<RequisitionRow>[] => {
    
    const columns: ColumnDef<RequisitionRow>[] = [
        {
            id: "select",
            header: ({ table }) => (
            <Checkbox
                checked={
                table.getIsAllPageRowsSelected() ||
                (table.getIsSomePageRowsSelected() && "indeterminate")
                }
                onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                aria-label="Select all"
            />
            ),
            cell: ({ row }) => (
            <Checkbox
                checked={row.getIsSelected()}
                onCheckedChange={(value) => row.toggleSelected(!!value)}
                aria-label="Select row"
            />
            ),
            enableSorting: false,
            enableHiding: false,
        },
        {
            accessorKey: "date",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
            cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
            meta: { className: "hidden md:table-cell" },
            filterFn: (row, id, value) => {
              const rowDate = new Date(row.getValue(id));
              const [startDate, endDate] = value as [Date, Date];
              const toDate = endDate ? new Date(endDate) : new Date(startDate);
              toDate.setHours(23, 59, 59, 999);
              return isWithinInterval(rowDate, { start: startDate, end: toDate });
            },
        },
        {
            accessorKey: "purchaseOrderNumber",
            header: ({ column }) => <DataTableColumnHeader column={column} title="PO No." />,
            cell: ({ row }) => {
                const req = row.original;
                return (
                    <RequestHoverInsight request={req} currency={currency}>
                        <button
                            type="button"
                            onClick={() => onPreviewRequest(req)}
                            className="font-mono font-semibold text-xs text-primary hover:underline hover:text-primary/80 flex items-center gap-1 text-left cursor-pointer"
                            title="Hover to inspect fulfillment checklist; click to preview details"
                        >
                            <span>{req.purchaseOrderNumber || `#${req.id.substring(0, 7)}`}</span>
                            <Eye className="h-3 w-3 opacity-60 inline" />
                        </button>
                    </RequestHoverInsight>
                );
            }
        },
        {
            id: "source",
            header: "Request Type",
            meta: { className: "hidden lg:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const isNonCurrentAsset =
                    req.requestAssociation === 'NON_CURRENT_ASSET' ||
                    req.expenditureType === 'CAPEX' ||
                    req.expenseCategoryId === 'MANUAL_ASSET' ||
                    req.expenseCategoryName?.toLowerCase().includes('non-current asset');
                const isForStock = !isNonCurrentAsset && (req.requestAssociation === 'FOR_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FOR_STOCK' || Boolean(req.isPurchaseForStock))));
                const isFromStock = !isNonCurrentAsset && !isForStock && (req.requestAssociation === 'FROM_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition))));
                if (isNonCurrentAsset) {
                    return <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300"><Warehouse className="mr-1 h-3 w-3"/>Non-Current Asset</Badge>;
                }
                if (isForStock) {
                    return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><PackagePlus className="mr-1 h-3 w-3"/>For Stock</Badge>;
                }
                if (isFromStock) {
                    return <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200"><Warehouse className="mr-1 h-3 w-3"/>From Stock</Badge>;
                }
                return <Badge variant="outline"><ShoppingCart className="mr-1 h-3 w-3"/>General Expense</Badge>;
            }
        },
        {
            id: "itemsList",
            header: "Stock In / Out Items",
            meta: { className: "hidden xl:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const isNonCurrentAsset =
                    req.requestAssociation === 'NON_CURRENT_ASSET' ||
                    req.expenditureType === 'CAPEX' ||
                    req.expenseCategoryId === 'MANUAL_ASSET';
                const isForStock = !isNonCurrentAsset && (req.requestAssociation === 'FOR_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FOR_STOCK' || Boolean(req.isPurchaseForStock))));
                const isFromStock = !isNonCurrentAsset && !isForStock && (req.requestAssociation === 'FROM_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition))));
                const cleanDesc = (req.description || "")
                    .replace(/\[.*?\]/g, "")
                    .replace(/\(.*?\)/g, "")
                    .trim();

                const items = (req.items && req.items.length > 0)
                    ? req.items
                    : (cleanDesc && (isForStock || isFromStock))
                    ? [{
                        id: `fallback-${req.id}`,
                        name: cleanDesc,
                        quantity: 1,
                        price: req.totalCost || 0,
                      }]
                    : [];

                if (items.length === 0) {
                    if (isForStock || isFromStock) {
                        return <span className="text-xs text-muted-foreground italic">No items listed</span>;
                    }
                    return <span className="text-muted-foreground">—</span>;
                }

                return (
                    <div className="flex flex-col gap-1 max-w-[210px] min-w-[150px]">
                        {items.slice(0, 3).map((item, idx) => (
                            <div
                                key={item.id || idx}
                                className={cn(
                                    "text-xs flex items-center justify-between gap-1.5 rounded px-2 py-0.5 border text-left",
                                    isNonCurrentAsset
                                        ? "bg-indigo-50/80 border-indigo-200 text-indigo-900 dark:bg-indigo-950/40 dark:border-indigo-900/60 dark:text-indigo-300"
                                        : isForStock
                                        ? "bg-blue-50/80 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-900/60 dark:text-blue-300"
                                        : isFromStock
                                        ? "bg-amber-50/80 border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-300"
                                        : "bg-muted/40 border-muted-foreground/15 text-foreground"
                                )}
                            >
                                <span className="truncate font-medium text-[11px]" title={item.name}>
                                    {item.name}
                                </span>
                                <span className="text-[11px] font-bold opacity-80 shrink-0">
                                    x{item.quantity}
                                </span>
                            </div>
                        ))}
                        {items.length > 3 && (
                            <span className="text-[10px] text-muted-foreground font-medium pl-1">
                                +{items.length - 3} more item{items.length - 3 > 1 ? "s" : ""}
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            id: "origin",
            header: "Origin",
            meta: { className: "hidden lg:table-cell" },
            cell: ({ row }) => {
                return row.original.isMovedFromStock ? (
                    <Badge variant="outline" className="flex items-center gap-1.5">
                        <ArrowRight className="h-3 w-3"/> From Stock
                    </Badge>
                ) : (
                    <Badge variant="secondary">Direct Request</Badge>
                );
            }
        },
        {
            accessorKey: "jobOrderNumber",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Job Association" />,
            meta: { className: "hidden sm:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const isForStock = req.requestAssociation === 'FOR_STOCK' || req.jobOrderId === 'FOR_STOCK' || Boolean((req as any).isPurchaseForStock);
                const isFromStockDirect = (req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK') && !req.jobOrderNumber;
                if (isForStock) {
                    return <Badge variant="outline" className="text-[11px] bg-blue-50 text-blue-700 border-blue-200">Catalog Restock</Badge>;
                }
                if (isFromStockDirect) {
                    return <Badge variant="outline" className="text-[11px] bg-amber-50 text-amber-700 border-amber-200">Internal Store</Badge>;
                }
                if (req.jobOrderNumber) {
                    return (
                        <RequestHoverInsight request={req} currency={currency}>
                            <Badge variant="outline" className="font-mono text-[11px] bg-primary/5 text-primary border-primary/30 flex items-center gap-1 cursor-pointer w-fit" title="Hover to view request & job association fulfillment guide">
                                <Briefcase className="h-3 w-3" />
                                <span>#{req.jobOrderNumber}</span>
                            </Badge>
                        </RequestHoverInsight>
                    );
                }
                return <span className="text-muted-foreground text-xs">—</span>;
            }
        },
        {
            accessorKey: "vendorName",
            header: "Vendor",
            meta: { className: "hidden md:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const isFromStock = req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition);
                return isFromStock ? "—" : (req.vendorName || "—");
            },
        },
        {
            accessorKey: "description",
            header: "Description",
        },
        {
            accessorKey: "requesterName",
            header: "Request For",
            meta: { className: "hidden md:table-cell" },
        },
        {
            accessorKey: "createdByName",
            header: "Created By",
            meta: { className: "hidden xl:table-cell" },
        },
        {
            accessorKey: "assigneeName",
            header: "Assigned To",
            meta: { className: "hidden lg:table-cell" },
            cell: ({ row }) => {
                const steps = (row.original as any).movementSteps as { name: string; isFinalApprover: boolean }[] | undefined;
                if (!steps || steps.length === 0) {
                    return <span className="text-muted-foreground text-xs italic">Unassigned</span>;
                }
                return (
                    <div className="flex items-center gap-1 flex-wrap min-w-[120px]">
                        {steps.map((step, idx) => {
                            const firstName = step.name.trim().split(/\s+/)[0] || step.name;
                            return (
                                <div key={idx} className="flex items-center gap-1">
                                    {idx > 0 && (
                                        <span className="inline-flex items-center justify-center p-0.5 text-muted-foreground" title="Approval moved to">
                                            <ArrowRight className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                                        </span>
                                    )}
                                    <Badge
                                        variant={step.isFinalApprover ? "default" : "outline"}
                                        className={cn(
                                            "text-[11px] font-normal py-0 px-1.5 h-5",
                                            step.isFinalApprover
                                                ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                                                : "bg-muted/40 border-muted-foreground/30 text-foreground"
                                        )}
                                        title={step.isFinalApprover ? `Final Approver: ${step.name}` : `Assigned: ${step.name}`}
                                    >
                                        {step.isFinalApprover && <Check className="h-3 w-3 mr-1 inline text-white" />}
                                        {firstName}
                                    </Badge>
                                </div>
                            );
                        })}
                    </div>
                );
            }
        },
         {
            accessorKey: "approvedByName",
            header: "Approved By",
            meta: { className: "hidden xl:table-cell" },
            cell: ({ row }) => {
                const name = row.original.approvedByName;
                if (!name || name === "Pending" || name === "Nobody" || name === "—") {
                    return <span className="text-muted-foreground text-xs italic">{name || "—"}</span>;
                }
                const firstName = name.trim().split(/\s+/)[0] || name;
                return (
                    <Badge variant="outline" className="text-[11px] font-medium bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300" title={name}>
                        <Check className="h-3 w-3 mr-1 text-emerald-600 inline" />
                        {firstName}
                    </Badge>
                );
            }
        },
        {
            id: "filing",
            header: "Filing Status",
            meta: { className: "hidden lg:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const docsCount = req.requestDocuments?.length || 0;
                if (req.isFiled) {
                    return (
                        <div className="flex flex-col items-start gap-0.5" title={`Filed into: ${req.filedFolderPath || 'File Manager'}`}>
                            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1">
                                <FolderCheck className="h-3 w-3 text-emerald-600" />
                                <span>Filed {docsCount > 0 ? `(${docsCount})` : ''}</span>
                            </Badge>
                            {req.filedFolderPath && (
                                <span className="text-[9px] text-muted-foreground truncate max-w-[100px]">
                                    {req.filedFolderPath.split('/').pop()}
                                </span>
                            )}
                        </div>
                    );
                }
                if (docsCount > 0) {
                    return (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onUploadDocuments ? onUploadDocuments(req) : onPreviewRequest(req)}
                            className="h-6 text-[10px] px-2 text-amber-700 border-amber-300 bg-amber-50/60 hover:bg-amber-100 gap-1 font-medium"
                            title="Attached documents not yet filed. Click to file into File Manager."
                        >
                            <FolderUp className="h-3 w-3 text-amber-600" />
                            <span>File Docs ({docsCount})</span>
                        </Button>
                    );
                }
                return onUploadDocuments ? (
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onUploadDocuments(req)}
                        className="h-6 text-[10px] px-1.5 text-muted-foreground hover:text-foreground gap-1"
                        title="Link from File Manager or Upload new"
                    >
                        <Paperclip className="h-3 w-3" />
                        <span>Link File</span>
                    </Button>
                ) : (
                    <span className="text-muted-foreground text-xs italic">—</span>
                );
            }
        },
    ];

    if (isPrivilegedUser) {
        columns.push(
            {
                accessorKey: "totalCost",
                header: ({ column }) => <DataTableColumnHeader column={column} title="Total Cost" />,
                meta: { className: "hidden sm:table-cell" },
                cell: ({ row }) => {
                    const req = row.original;
                    const isFromStock = req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition);
                    if (isFromStock) return "—";
                    const reqCurr = req.currency || currency || 'NGN';
                    const reqSymbol = getCurrencySymbol(reqCurr);
                    const isForeign = reqCurr !== currency;
                    const conv = convertToBaseCurrency(req.totalCost, reqCurr, currency, exchangeRates, req.exchangeRate);
                    return (
                        <div>
                            <div className="font-medium">{reqSymbol}{req.totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                            {isForeign && (
                                <div className="text-[10px] text-muted-foreground font-normal">
                                    ≈ {getCurrencySymbol(currency)}{conv.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "amountPaid",
                header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
                meta: { className: "hidden sm:table-cell" },
                cell: ({ row }) => {
                    const req = row.original;
                    const isFromStock = req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition);
                    if (isFromStock) {
                        return <div className="text-center">—</div>;
                    }
                    const reqCurr = req.currency || currency || 'NGN';
                    const reqSymbol = getCurrencySymbol(reqCurr);
                    const isForeign = reqCurr !== currency;
                    const paid = req.amountPaid || 0;
                    const convPaid = convertToBaseCurrency(paid, reqCurr, currency, exchangeRates, req.exchangeRate);
                    return (
                        <div className="text-right font-medium">
                            <div>{reqSymbol}{paid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                            {isForeign && paid > 0 && (
                                <div className="text-[10px] text-muted-foreground font-normal">
                                    ≈ {getCurrencySymbol(currency)}{convPaid.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                            )}
                        </div>
                    );
                },
            },
            {
                accessorKey: "paymentStatus",
                header: ({ column }) => <DataTableColumnHeader column={column} title="Payment" />,
                cell: ({ row }) => {
                    const isFromStock = row.original.jobOrderId === 'FROM_STOCK' || row.original.isStockRequisition;
                    if (isFromStock) {
                        return <div className="text-center">—</div>;
                    }
                    return <PaymentStatusBadge status={row.original.paymentStatus} />;
                },
                filterFn: (row, id, value) => {
                    return value.includes(row.getValue(id))
                },
            },
        );
    }

    columns.push(
        {
            accessorKey: "status",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
            cell: ({ row }) => {
                const { status, currentAssigneeNames = [], reviewedByName, returnedForReviewReason, cancelledReason } = row.original;
                const stage = getRequisitionWorkflowTab(row.original);

                if (stage === 'cancelled') {
                    return (
                        <div className="flex flex-col gap-1 max-w-[220px]">
                            <Badge variant="destructive" className="w-fit text-xs">Cancelled</Badge>
                            {cancelledReason && (
                                <span className="text-[10px] text-destructive/80 line-clamp-2" title={cancelledReason}>
                                    {cancelledReason}
                                </span>
                            )}
                        </div>
                    );
                }

                if (stage === 'review') {
                    return (
                        <div className="flex flex-col gap-1 max-w-[230px]">
                            <Badge variant="outline" className="bg-sky-50 text-sky-900 border-sky-300 dark:bg-sky-950/40 dark:text-sky-200 font-semibold text-xs shadow-xs flex items-center gap-1.5 w-fit">
                                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse shrink-0" />
                                In Review{currentAssigneeNames.length > 0 ? ` with ${currentAssigneeNames.join(', ')}` : ''}
                            </Badge>
                            {returnedForReviewReason && (
                                <span className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 rounded px-1.5 py-0.5 line-clamp-2" title={returnedForReviewReason}>
                                    Returned: {returnedForReviewReason}
                                </span>
                            )}
                        </div>
                    );
                }

                if (stage === 'pending_approval') {
                    return (
                        <div className="flex flex-col gap-1">
                            <Badge variant="outline" className="bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 font-semibold text-xs shadow-xs animate-pulse flex items-center gap-1.5 w-fit">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                                Pending Approval{currentAssigneeNames.length > 0 ? ` with ${currentAssigneeNames.join(', ')}` : ''}
                            </Badge>
                            {reviewedByName && (
                                <span className="text-[10px] text-indigo-700 dark:text-indigo-400 font-medium">
                                    Reviewed by {reviewedByName}
                                </span>
                            )}
                        </div>
                    );
                }

                if (stage === 'request') {
                    return (
                        <div className="flex flex-col gap-1">
                            <Badge variant="outline" className="bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-900/50 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 w-fit">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                                Request{currentAssigneeNames.length > 0 ? ` (${currentAssigneeNames.join(', ')})` : ''}
                            </Badge>
                        </div>
                    );
                }

                let variant: "outline" | "secondary" | "default" = "outline";
                if (status === 'Approved') variant = 'default';
                else if (status === 'Completed') variant = 'secondary';
                return (
                    <div className="flex flex-col gap-1">
                        <Badge variant={variant} className="w-fit">{status}</Badge>
                        {reviewedByName && (
                            <span className="text-[10px] text-indigo-700 dark:text-indigo-400 font-medium">
                                Reviewed by {reviewedByName}
                            </span>
                        )}
                    </div>
                );
            },
             filterFn: (row, id, value) => {
              return value.includes(row.getValue(id))
            },
        },
        {
            id: "fulfillmentTracking",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Receipt & Fulfillment" />,
            meta: { className: "hidden md:table-cell" },
            cell: ({ row }) => {
                const req = row.original;
                const isForStock = req.requestAssociation === 'FOR_STOCK' || req.jobOrderId === 'FOR_STOCK' || Boolean(req.isPurchaseForStock);
                const isFromStock = req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition);
                
                const isReceived = Boolean(req.receivedByName || req.isReceived);
                const isIssued = Boolean(req.issuedByName || req.isMovedFromStock || (isFromStock && req.status === 'Completed'));
                const isStockedIn = Boolean(req.isMovedToInventory || (isForStock && req.status === 'Completed'));

                const badges: React.ReactNode[] = [];

                if (isReceived) {
                    badges.push(
                        <Badge key="recv" variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap" title={`Received by: ${req.receivedByName || 'Requester'}`}>
                            <Check className="h-3 w-3 text-emerald-600 shrink-0" />
                            <span>Received{req.receivedByName ? `: ${req.receivedByName.trim().split(/\s+/)[0]}` : ''}</span>
                        </Badge>
                    );
                } else if (req.status === 'Approved') {
                    badges.push(
                        <Badge key="not-recv" variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap">
                            <Clock className="h-3 w-3 text-amber-600 shrink-0" />
                            <span>Not Received</span>
                        </Badge>
                    );
                }

                if (isFromStock) {
                    if (isIssued) {
                        badges.push(
                            <Badge key="issued" variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap" title={`Issued from warehouse store${req.issuedByName ? ` by ${req.issuedByName}` : ''}`}>
                                <Warehouse className="h-3 w-3 text-blue-600 shrink-0" />
                                <span>Issued</span>
                            </Badge>
                        );
                    } else if (req.status === 'Approved') {
                        badges.push(
                            <Badge key="not-issued" variant="outline" className="bg-slate-50 text-slate-700 border-slate-300 dark:bg-slate-900/40 dark:text-slate-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap">
                                <Clock className="h-3 w-3 text-slate-500 shrink-0" />
                                <span>Awaiting Issue</span>
                            </Badge>
                        );
                    }
                } else if (isIssued) {
                    badges.push(
                        <Badge key="issued" variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap">
                            <Warehouse className="h-3 w-3 text-blue-600 shrink-0" />
                            <span>Issued</span>
                        </Badge>
                    );
                }

                if (isForStock) {
                    if (isStockedIn) {
                        badges.push(
                            <Badge key="stocked" variant="outline" className="bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap" title="Added into warehouse inventory">
                                <PackagePlus className="h-3 w-3 text-purple-600 shrink-0" />
                                <span>Stocked In</span>
                            </Badge>
                        );
                    } else if (req.status === 'Approved') {
                        badges.push(
                            <Badge key="not-stocked" variant="outline" className="bg-slate-50 text-slate-700 border-slate-300 dark:bg-slate-900/40 dark:text-slate-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap">
                                <Clock className="h-3 w-3 text-slate-500 shrink-0" />
                                <span>Awaiting Stock In</span>
                            </Badge>
                        );
                    }
                } else if (isStockedIn) {
                    badges.push(
                        <Badge key="stocked" variant="outline" className="bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300 text-[10px] font-medium flex items-center gap-1 px-1.5 py-0 h-5 whitespace-nowrap">
                            <PackagePlus className="h-3 w-3 text-purple-600 shrink-0" />
                            <span>Stocked In</span>
                        </Badge>
                    );
                }

                if (badges.length === 0) {
                    return <span className="text-muted-foreground text-xs italic">—</span>;
                }

                return (
                    <div className="flex flex-col gap-1 items-start min-w-[110px]">
                        {badges}
                    </div>
                );
            }
        },
        {
            id: "operationsAccount",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Operations Account" />,
            cell: ({ row }) => {
                const req = row.original;
                const isFromStock =
                    req.requestAssociation === 'FROM_STOCK' ||
                    req.jobOrderId === 'FROM_STOCK' ||
                    Boolean(req.isStockRequisition);

                if (isFromStock) {
                    return (
                        <Badge variant="outline" className="text-[11px] text-muted-foreground bg-muted/20 border-dashed">
                            From Stock
                        </Badge>
                    );
                }

                if (req.excludeFromRequisitions) {
                    return (
                        <Badge variant="outline" className="text-[11px] text-muted-foreground bg-muted/20 border-dashed">
                            Asset Register Only
                        </Badge>
                    );
                }

                const paymentsSum = (req.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                const totalPaid = paymentsSum > 0
                    ? paymentsSum
                    : typeof (req as any).amountPaid === 'number' && (req as any).amountPaid > 0
                    ? (req as any).amountPaid
                    : req.paymentStatus === 'Fully Paid'
                    ? Number(req.totalCost) || 0
                    : 0;
                const totalCost = Number(req.totalCost) || 0;
                const isFullyPaid = req.paymentStatus === 'Fully Paid' || (totalPaid >= totalCost && totalCost > 0);
                const isPartPaid = !isFullyPaid && totalPaid > 0;
                const isPaidOrPartPaid = isFullyPaid || isPartPaid;

                if (!isPaidOrPartPaid) {
                    return (
                        <Badge variant="outline" className="text-[11px] text-muted-foreground bg-muted/20">
                            Awaiting Payment
                        </Badge>
                    );
                }

                const isAdded = req.operationsAccountStatus === 'Added';
                const isRemoved = req.operationsAccountStatus === 'Removed';

                if (isAdded) {
                    const formattedAmt = `${currency || ""}${totalPaid.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                    if (isFullyPaid) {
                        return (
                            <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-300 font-medium">
                                Added (Full: {formattedAmt})
                            </Badge>
                        );
                    }
                    return (
                        <Badge variant="outline" className="text-xs bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/30 dark:text-blue-300 font-medium">
                            Added (Part: {formattedAmt})
                        </Badge>
                    );
                }

                if (isRemoved) {
                    return (
                        <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300 font-medium">
                            Removed
                        </Badge>
                    );
                }

                return (
                    <Badge variant="outline" className="text-xs bg-slate-50 text-slate-700 border-slate-300 dark:bg-slate-900/30 dark:text-slate-300 font-medium">
                        Not Moved
                    </Badge>
                );
            },
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const requisition = row.original;
                const canEditOrDelete = 
                    loggedInUser?.department === 'Owner' || 
                    loggedInUser?.department === 'Administrator' ||
                    loggedInUser?.department?.toLowerCase().includes('admin') ||
                    loggedInUser?.department?.toLowerCase().includes('owner') ||
                    loggedInUser?.department?.toLowerCase().includes('account') ||
                    loggedInUser?.department?.toLowerCase().includes('finance') ||
                    Boolean(loggedInUser?.isSuperAdmin) ||
                    requisition.requestedById === loggedInUser?.id ||
                    (requisition as any).createdBy === loggedInUser?.id;
                const isFromStock =
                    requisition.requestAssociation === 'FROM_STOCK' ||
                    requisition.jobOrderId === 'FROM_STOCK' ||
                    Boolean(requisition.isStockRequisition);

                return (
                    <div className="flex items-center justify-end gap-1">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            onClick={() => onPreviewRequest(requisition)}
                            title="Preview Details"
                        >
                            <Eye className="h-4 w-4" />
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => onPreviewRequest(requisition)}>
                                    <Eye className="mr-2 h-4 w-4" /> Preview
                                </DropdownMenuItem>
                                {(() => {
                                    const stage = getRequisitionWorkflowTab(requisition);
                                    return (
                                        <>
                                            {stage === 'request' && onMoveToReview && (
                                                <DropdownMenuItem onClick={() => onMoveToReview(requisition)}>
                                                    <Send className="mr-2 h-4 w-4 text-sky-600" /> Move for Review
                                                </DropdownMenuItem>
                                            )}
                                            {stage === 'review' && onMoveToApproval && (
                                                <DropdownMenuItem onClick={() => onMoveToApproval(requisition)}>
                                                    <UserCheck className="mr-2 h-4 w-4 text-indigo-600" /> Move for Approval
                                                </DropdownMenuItem>
                                            )}
                                            {stage === 'pending_approval' && onApproveRequest && (
                                                <DropdownMenuItem onClick={() => onApproveRequest(requisition)}>
                                                    <Check className="mr-2 h-4 w-4 text-emerald-600" /> Approve Request
                                                </DropdownMenuItem>
                                            )}
                                            {stage === 'pending_approval' && onReturnToReview && (
                                                <DropdownMenuItem onClick={() => onReturnToReview(requisition)}>
                                                    <RotateCcw className="mr-2 h-4 w-4 text-amber-600" /> Send Back to Review
                                                </DropdownMenuItem>
                                            )}
                                            {(stage === 'review' || stage === 'pending_approval') && onCancelRequest && (
                                                <DropdownMenuItem onClick={() => onCancelRequest(requisition)} className="text-destructive focus:text-destructive">
                                                    <XCircle className="mr-2 h-4 w-4" /> Cancel Request
                                                </DropdownMenuItem>
                                            )}
                                        </>
                                    );
                                })()}
                                <DropdownMenuItem onClick={() => handleOpenPrintDialog(requisition)}>
                                    <Printer className="mr-2 h-4 w-4" /> Print
                                </DropdownMenuItem>
                                {onGenerateRestock && (
                                    <DropdownMenuItem onClick={() => onGenerateRestock(requisition)}>
                                        <PackagePlus className="mr-2 h-4 w-4 text-blue-600" /> Generate Restock Requisition
                                    </DropdownMenuItem>
                                )}
                                {onUploadDocuments && (
                                    <DropdownMenuItem onClick={() => onUploadDocuments(requisition)}>
                                        <FolderUp className="mr-2 h-4 w-4 text-primary" /> Upload & Link / File
                                    </DropdownMenuItem>
                                )}
                                {!isFromStock && !requisition.excludeFromRequisitions && onToggleOperationsAccount && (() => {
                                    const paymentsSum = (requisition.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                                    const totalPaid = paymentsSum > 0
                                        ? paymentsSum
                                        : typeof (requisition as any).amountPaid === 'number' && (requisition as any).amountPaid > 0
                                        ? (requisition as any).amountPaid
                                        : requisition.paymentStatus === 'Fully Paid'
                                        ? Number(requisition.totalCost) || 0
                                        : 0;
                                    const totalCost = Number(requisition.totalCost) || 0;
                                    const pendingAmount = Math.max(0, totalCost - totalPaid);
                                    const isFullyPaid = requisition.paymentStatus === 'Fully Paid' || (totalPaid >= totalCost && totalCost > 0);
                                    const isPartPaid = !isFullyPaid && totalPaid > 0;
                                    const isPaidOrPartPaid = isFullyPaid || isPartPaid;

                                    if (!isPaidOrPartPaid) {
                                        return (
                                            <DropdownMenuItem disabled className="text-xs opacity-50 cursor-not-allowed">
                                                <MinusCircle className="mr-2 h-4 w-4" />
                                                <span>Operations Account (Requires Payment)</span>
                                            </DropdownMenuItem>
                                        );
                                    }

                                    const isAdded = requisition.operationsAccountStatus === 'Added';
                                    const paidStr = `${currency || ""}${totalPaid.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                                    const pendingStr = `${currency || ""}${pendingAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

                                    if (isAdded) {
                                        return (
                                            <DropdownMenuItem onClick={() => onToggleOperationsAccount(requisition)}>
                                                <MinusCircle className="mr-2 h-4 w-4 text-amber-600" />
                                                <span>
                                                    {isFullyPaid
                                                        ? `Remove from Operations Account (Full: ${paidStr})`
                                                        : `Remove from Operations Account (${paidStr} moved, ${pendingStr} yet to move)`}
                                                </span>
                                            </DropdownMenuItem>
                                        );
                                    }

                                    return (
                                        <DropdownMenuItem onClick={() => onToggleOperationsAccount(requisition)}>
                                            <PlusCircle className="mr-2 h-4 w-4 text-emerald-600" />
                                            <span>
                                                {isFullyPaid
                                                    ? `Move to Operations Account (Entire Amount: ${paidStr})`
                                                    : `Move to Operations Account (${paidStr} to move, ${pendingStr} yet to move)`}
                                            </span>
                                        </DropdownMenuItem>
                                    );
                                })()}
                                {!isFromStock && onReconcilePayment && (
                                    <DropdownMenuItem onClick={() => onReconcilePayment(requisition)}>
                                        <CalendarCheck className="mr-2 h-4 w-4 text-emerald-600" /> Reconcile Payment Date
                                    </DropdownMenuItem>
                                )}
                                {canEditOrDelete && (
                                    <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => handleOpenRequisitionDialog(requisition)}>
                                        <Edit className="mr-2 h-4 w-4" /> Edit
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        className="text-destructive"
                                        onClick={() => handleDeleteRequisition(requisition.id)}
                                    >
                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                    </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                );
            },
        },
    );

    return columns;
}
