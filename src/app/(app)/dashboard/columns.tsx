

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { Check, CheckCircle, Clock, MoreHorizontal, X, ShoppingCart, Warehouse, File as FileIcon, Eye, Building, ListChecks, ThumbsUp, Send, Edit, PackagePlus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Request, AssetReport } from "@/lib/types"
import { getRequisitionWorkflowTab } from "@/lib/request-signatory-actions"
import { getCurrencySymbol } from "@/lib/currency"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"

export function getRequestType(req: Request | Partial<Request>): 'For Stock' | 'From Stock' | 'General Expense' {
  if (!req) return 'General Expense';
  const isForStock =
    req.requestAssociation === 'FOR_STOCK' ||
    (!req.requestAssociation && (
      req.jobOrderId === 'FOR_STOCK' ||
      Boolean((req as any).isPurchaseForStock) ||
      (req as any).jobOrderNumber === 'For Stock'
    ));

  if (isForStock) return 'For Stock';

  const isFromStock =
    req.requestAssociation === 'FROM_STOCK' ||
    (!req.requestAssociation && (
      req.jobOrderId === 'FROM_STOCK' ||
      Boolean((req as any).isStockRequisition) ||
      Boolean((req as any).isMovedFromStock) ||
      (req as any).jobOrderNumber === 'From Stock' ||
      (Array.isArray(req.items) && req.items.length > 0 && req.items.some(i => Boolean(i?.inventoryItemId)))
    ));

  if (isFromStock) return 'From Stock';

  return 'General Expense';
}

export function RequestTypeBadge({ request }: { request: Request | Partial<Request> }) {
  const type = getRequestType(request);
  if (type === 'For Stock') {
    return (
      <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-medium flex items-center gap-1.5 w-fit">
        <PackagePlus className="h-3 w-3" />
        For Stock
      </Badge>
    );
  }
  if (type === 'From Stock') {
    return (
      <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200 text-xs font-medium flex items-center gap-1.5 w-fit">
        <Warehouse className="h-3 w-3" />
        From Stock
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium flex items-center gap-1.5 w-fit">
      <ShoppingCart className="h-3 w-3" />
      General Expense
    </Badge>
  );
}

export type DashboardRequestRow = (Request | AssetReport) & {
  jobOrder?: { jobOrderNumber: string };
  assignee?: { name: string };
  requester?: { name: string };
  isAssetReport?: boolean;
}

export const getAssignedRequestsColumns = (
    handleOpenReviewDialog: (request: DashboardRequestRow) => void,
    onAcknowledgeReport: (reportId: string, isRequest: boolean) => void,
    onRespondToReport: (report: AssetReport) => void,
    onApproveRequest?: (request: DashboardRequestRow) => void,
    defaultCurrency: string = "NGN"
): ColumnDef<DashboardRequestRow>[] => [
    {
        accessorKey: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => format(new Date(row.original.isAssetReport ? (row.original as AssetReport).requestDate : (row.original as Request).date), 'MMM d, yyyy'),
        filterFn: (row, id, value) => {
            const rowDate = new Date(row.getValue(id));
            const [startDate, endDate] = value as [Date, Date];
            const toDate = endDate ? new Date(endDate) : new Date(startDate);
            toDate.setHours(23, 59, 59, 999);
            return isWithinInterval(rowDate, { start: startDate, end: toDate });
        },
        accessorFn: row => row.isAssetReport ? (row as AssetReport).requestDate : (row as Request).date,
    },
    {
        id: "requestType",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Request Type" />,
        cell: ({ row }) => {
            if (row.original.isAssetReport) {
                return <Badge variant="outline" className="flex items-center gap-1.5 w-fit"><Building className="h-3 w-3" /> Asset Report</Badge>;
            }
            return <RequestTypeBadge request={row.original as Request} />;
        },
        accessorFn: row => row.isAssetReport ? 'Asset Report' : getRequestType(row as Request),
    },
    {
        accessorKey: "jobOrder",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Job Association" />,
        cell: ({ row }) => {
            if (row.original.isAssetReport) return <span className="text-muted-foreground text-xs">—</span>;
            const joNum = row.original.jobOrder?.jobOrderNumber;
            return joNum ? (
                <span className="font-mono font-semibold text-xs text-foreground">#{joNum}</span>
            ) : (
                <span className="text-muted-foreground text-xs">—</span>
            );
        },
        accessorFn: row => row.jobOrder?.jobOrderNumber || '—',
    },
    {
        accessorKey: "requester",
        header: "Requested By",
        cell: ({ row }) => row.original.requester?.name || 'N/A',
        accessorFn: row => row.requester?.name || 'N/A',
    },
     {
        id: "preview",
        header: "Details",
        cell: ({ row }) => {
            const request = row.original;
            return (
                <Button variant="outline" size="sm" onClick={() => handleOpenReviewDialog(request)}>
                    <Eye className="mr-2 h-4 w-4" /> Preview
                </Button>
            );
        }
    },
    {
        accessorKey: "totalCost",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Total" />,
        cell: ({ row }) => {
            if (row.original.isAssetReport) return 'N/A';
            const req = row.original as Request;
            const sym = getCurrencySymbol(req.currency || defaultCurrency);
            return `${sym}${(req.totalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        },
        accessorFn: row => row.isAssetReport ? null : (row as Request).totalCost,
    },
    {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
            const item = row.original;
            if (item.isAssetReport) {
                return <Badge variant="secondary">{item.status}</Badge>;
            }
            const req = item as Request;
            const stage = getRequisitionWorkflowTab(req);
            if (stage === 'review') {
                return (
                    <div className="flex flex-col gap-0.5">
                        <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-300 w-fit text-xs">
                            In Review
                        </Badge>
                        {req.returnedForReviewReason && (
                            <span className="text-[10px] text-amber-700 font-medium">Returned for Re-Review</span>
                        )}
                    </div>
                );
            }
            if (stage === 'pending_approval') {
                return (
                    <div className="flex flex-col gap-0.5">
                        <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 w-fit text-xs">
                            Pending Approval
                        </Badge>
                        {req.reviewedByName && (
                            <span className="text-[10px] text-indigo-700 font-medium">Reviewed by {req.reviewedByName}</span>
                        )}
                    </div>
                );
            }
            return <Badge variant="secondary">{req.status}</Badge>;
        },
        filterFn: (row, id, value) => {
          return value.includes(row.getValue(id))
        },
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
            const request = row.original;

            if (request.isAssetReport) {
                const isReportRequest = (request as AssetReport).status === 'Pending';
                 const isSubmittedReport = (request as AssetReport).status === 'Submitted';

                if (isReportRequest) {
                     return (
                        <Button size="sm" variant="secondary" onClick={() => onRespondToReport(request as AssetReport)}>
                            <Send className="mr-2 h-4 w-4" /> Respond
                        </Button>
                    );
                }
                
                if (isSubmittedReport) {
                    return (
                        <Button size="sm" variant="outline" onClick={() => onAcknowledgeReport(request.id, false)}>
                            <ThumbsUp className="mr-2 h-4 w-4" /> Acknowledge
                        </Button>
                    );
                }
                 return null;
            }
            
            // This is for regular requests
            return (
                <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleOpenReviewDialog(request)}>
                        <Edit className="mr-1.5 h-3.5 w-3.5" /> Review
                    </Button>
                    {onApproveRequest && (
                        <Button
                            size="sm"
                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => onApproveRequest(request)}
                        >
                            <CheckCircle className="mr-1.5 h-3.5 w-3.5" /> Approve
                        </Button>
                    )}
                </div>
            )
        },
    },
];

export const getDashboardColumns = (
    onOpenRequestDetails: (request: Request) => void,
    onMoveForReview?: (request: Request) => void
): ColumnDef<DashboardRequestRow>[] => [
    {
        accessorKey: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => format(new Date((row.original as Request).date), 'MMM d, yyyy'),
        filterFn: (row, id, value) => {
            const rowDate = new Date(row.getValue(id));
            const [startDate, endDate] = value as [Date, Date];
            const toDate = endDate ? new Date(endDate) : new Date(startDate);
            toDate.setHours(23, 59, 59, 999);
            return isWithinInterval(rowDate, { start: startDate, end: toDate });
        },
    },
    {
        accessorKey: "jobOrder",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Job Association" />,
        cell: ({ row }) => {
            const joNum = row.original.jobOrder?.jobOrderNumber;
            return joNum ? (
                <span className="font-mono font-semibold text-xs text-foreground">#{joNum}</span>
            ) : (
                <span className="text-muted-foreground text-xs">—</span>
            );
        },
        accessorFn: row => row.jobOrder?.jobOrderNumber || '—',
    },
    {
        id: "type",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Request Type" />,
        cell: ({ row }) => <RequestTypeBadge request={row.original as Request} />,
        accessorFn: row => getRequestType(row as Request),
    },
    {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
            const req = row.original as Request;
            const stage = getRequisitionWorkflowTab(req);
            if (stage === 'cancelled') {
                return <Badge variant="destructive">Cancelled</Badge>;
            }
            if (stage === 'request') {
                return (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 text-xs">
                        Draft / Move for Review
                    </Badge>
                );
            }
            if (stage === 'review') {
                return (
                    <Badge variant="outline" className="bg-sky-50 text-sky-800 border-sky-300 text-xs">
                        In Review
                    </Badge>
                );
            }
            if (stage === 'pending_approval') {
                return (
                    <Badge variant="outline" className="bg-indigo-50 text-indigo-800 border-indigo-300 text-xs">
                        Pending Approval
                    </Badge>
                );
            }
            const variant = req.status === 'Approved' ? 'default' : 'secondary';
            return <Badge variant={variant}>{req.status}</Badge>;
        },
        filterFn: (row, id, value) => {
          return value.includes(row.getValue(id))
        },
    },
    {
        accessorKey: "assignee",
        header: "Approved By",
        cell: ({ row }) => row.original.assignee?.name || 'N/A',
        accessorFn: row => row.assignee?.name || 'N/A',
    },
    {
        id: "receiptStatus",
        header: "Receipt / Collection",
        cell: ({ row }) => {
            const request = row.original as Request;
            if (request.receivedByName) {
                return (
                    <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-300 text-xs font-normal flex items-center w-fit gap-1">
                        <CheckCircle className="h-3 w-3 text-emerald-600" /> Received by {request.receivedByName}
                    </Badge>
                );
            }
            if (request.status === 'Completed') {
                return (
                    <Badge variant="secondary" className="text-xs font-normal flex items-center w-fit gap-1">
                        <CheckCircle className="h-3 w-3 text-emerald-600" /> Completed
                    </Badge>
                );
            }
            if (request.status === 'Approved') {
                return (
                    <span className="text-xs text-amber-600 font-medium flex items-center gap-1">
                        <Clock className="h-3 w-3" /> Approved & Awaiting Handover
                    </span>
                );
            }
            return <span className="text-xs text-muted-foreground">—</span>;
        },
    },
    {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
            const request = row.original as Request;
            const stage = getRequisitionWorkflowTab(request);
            return (
                <div className="flex items-center gap-1.5">
                    {stage === 'request' && onMoveForReview && (
                        <Button
                            size="sm"
                            className="h-8 text-xs bg-sky-600 hover:bg-sky-700 text-white"
                            onClick={() => onMoveForReview(request)}
                        >
                            <Send className="mr-1.5 h-3.5 w-3.5" /> Move for Review
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => onOpenRequestDetails(request)}
                    >
                        <Eye className="mr-1.5 h-3.5 w-3.5" /> Details
                    </Button>
                </div>
            );
        },
    },
]

    