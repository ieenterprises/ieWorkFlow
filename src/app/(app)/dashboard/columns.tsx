

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { Check, CheckCircle, MoreHorizontal, X, ShoppingCart, Warehouse, File as FileIcon, Eye, Building, ListChecks, ThumbsUp, Send } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Request, AssetReport } from "@/lib/types"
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

export type DashboardRequestRow = (Request | AssetReport) & {
  jobOrder?: { jobOrderNumber: string };
  assignee?: { name: string };
  requester?: { name: string };
  isAssetReport?: boolean;
}

export const getAssignedRequestsColumns = (
    handleApprove: (requestId: string, type: 'request' | 'assetReport') => void,
    handleReject: (requestId: string, type: 'request' | 'assetReport') => void,
    onPreviewRequest: (request: DashboardRequestRow) => void,
    onAcknowledgeReport: (reportId: string, isRequest: boolean) => void,
    onRespondToReport: (report: AssetReport) => void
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
        accessorKey: "jobOrder",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Type" />,
        cell: ({ row }) => {
            if (row.original.isAssetReport) {
                return <Badge variant="outline" className="flex items-center gap-1.5 w-fit"><Building className="h-3 w-3" /> Asset Report</Badge>;
            }
            const isRequisition = (row.original as Request).items?.every(item => item.inventoryItemId !== null);
            return isRequisition ? (
                <Badge variant="outline" className="flex items-center gap-1.5 w-fit">
                    <Warehouse className="h-3 w-3" /> From Stock
                </Badge>
            ) : (
                <Badge variant="secondary" className="flex items-center gap-1.5 w-fit">
                    <ShoppingCart className="h-3 w-3" /> Requisition
                </Badge>
            );
        },
        accessorFn: row => row.isAssetReport ? 'Asset Report' : (row.jobOrder?.jobOrderNumber || 'For Stock'),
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
                <Button variant="outline" size="sm" onClick={() => onPreviewRequest(request)}>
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
            return `$${(row.original as Request).totalCost.toFixed(2)}`;
        },
        accessorFn: row => row.isAssetReport ? null : (row as Request).totalCost,
    },
    {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
            const status = row.original.status;
            let variant: "outline" | "secondary" = "outline";
            if (status === 'For Review' || status === 'Submitted' || status === 'Pending') {
                variant = "secondary";
            }
            return <Badge variant={variant}>{status}</Badge>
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
            const type = request.isAssetReport ? 'assetReport' : 'request';

            if (type === 'assetReport') {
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
                <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleApprove(request.id, type)}>
                        <Check className="mr-2 h-4 w-4" /> Approve
                    </Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button size="sm" variant="destructive">
                                <X className="mr-2 h-4 w-4" /> Reject
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Are you sure you want to reject?</AlertDialogTitle>
                                <AlertDialogDescription>This will permanently delete the request. This action cannot be undone.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleReject(request.id, type)} className="bg-destructive hover:bg-destructive/90">Confirm Reject</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            )
        },
    },
];

export const getDashboardColumns = (
    onOpenRequestDetails: (request: Request) => void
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
        header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
        cell: ({ row }) => row.original.jobOrder ? `#${row.original.jobOrder.jobOrderNumber}` : 'For Stock',
        accessorFn: row => row.jobOrder?.jobOrderNumber || 'For Stock',
    },
     {
        id: "type",
        header: "Type",
        cell: ({ row }) => {
            const isRequisition = (row.original as Request).items?.every(item => item.inventoryItemId !== null);
            return isRequisition ? (
                <Badge variant="outline" className="flex items-center gap-1.5 w-fit">
                    <Warehouse className="h-3 w-3" /> From Stock
                </Badge>
            ) : (
                <Badge variant="secondary" className="flex items-center gap-1.5 w-fit">
                    <ShoppingCart className="h-3 w-3" /> Requisition
                </Badge>
            );
        }
    },
    {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
            const status = row.original.status;
            const variant = status === 'Approved' ? 'default' : 'secondary';
            return <Badge variant={variant}>{status}</Badge>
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
        id: "actions",
        header: "Action",
        cell: ({ row }) => {
            const request = row.original as Request;
            if (request.status === 'Approved') {
                return (
                     <Button size="sm" variant="outline" onClick={() => onOpenRequestDetails(request)}>
                        <CheckCircle className="mr-2 h-4 w-4" /> Mark as Received
                    </Button>
                )
            }
            return null;
        },
    },
]

    