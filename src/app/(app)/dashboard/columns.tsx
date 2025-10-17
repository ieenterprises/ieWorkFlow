
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { Check, CheckCircle, MoreHorizontal, X, ShoppingCart, Warehouse, File as FileIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Request } from "@/lib/types"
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

export type DashboardRequestRow = Request & {
  jobOrder?: { jobOrderNumber: string };
  assignee?: { name: string };
  requester?: { name: string };
}

export const getAssignedRequestsColumns = (
    handleApprove: (requestId: string) => void,
    handleReject: (requestId: string) => void,
    onPreviewInvoice: (request: Request) => void
): ColumnDef<DashboardRequestRow>[] => [
    {
        accessorKey: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
        filterFn: (row, id, value) => {
            const rowDate = new Date(row.getValue(id));
            const [startDate, endDate] = value as Date[];
            if (endDate) {
                endDate.setHours(23, 59, 59, 999);
            }
            return isWithinInterval(rowDate, { start: startDate, end: endDate });
        },
    },
    {
        accessorKey: "jobOrder",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
        cell: ({ row }) => row.original.jobOrder ? `#${row.original.jobOrder.jobOrderNumber}` : 'For Stock',
        accessorFn: row => row.jobOrder?.jobOrderNumber || 'For Stock',
    },
    {
        accessorKey: "requester",
        header: "Requested By",
        cell: ({ row }) => row.original.requester?.name || 'N/A',
        accessorFn: row => row.requester?.name || 'N/A',
    },
     {
        id: "invoice",
        header: "Invoice",
        cell: ({ row }) => {
            const request = row.original;
            const hasInvoice = request.requestDocuments && request.requestDocuments.length > 0;
            
            return hasInvoice ? (
                <Button variant="outline" size="sm" onClick={() => onPreviewInvoice(request)}>
                    <FileIcon className="mr-2 h-4 w-4" /> View
                </Button>
            ) : (
                <span className="text-xs text-muted-foreground">N/A</span>
            );
        }
    },
    {
        accessorKey: "totalCost",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Total" />,
        cell: ({ row }) => `$${row.original.totalCost.toFixed(2)}`,
    },
    {
        accessorKey: "status",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
        cell: ({ row }) => {
            const status = row.original.status;
            let variant: "outline" | "secondary" = "outline";
            if (status === 'For Review') {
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
            return (
                <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleApprove(request.id)}>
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
                                <AlertDialogAction onClick={() => handleReject(request.id)} className="bg-destructive hover:bg-destructive/90">Confirm Reject</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            )
        },
    },
];

export const getDashboardColumns = (
    handleMarkAsReceived: (requestId: string) => void
): ColumnDef<DashboardRequestRow>[] => [
    {
        accessorKey: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
        filterFn: (row, id, value) => {
            const rowDate = new Date(row.getValue(id));
            const [startDate, endDate] = value as Date[];
            if (endDate) {
                endDate.setHours(23, 59, 59, 999);
            }
            return isWithinInterval(rowDate, { start: startDate, end: endDate });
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
            const isRequisition = !row.original.items.every(item => item.inventoryItemId !== null);
            return isRequisition ? (
                <Badge variant="secondary" className="flex items-center gap-1.5 w-fit">
                    <ShoppingCart className="h-3 w-3" /> Requisition
                </Badge>
            ) : (
                <Badge variant="outline" className="flex items-center gap-1.5 w-fit">
                    <Warehouse className="h-3 w-3" /> From Stock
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
            const request = row.original;
            if (request.status === 'Approved') {
                return (
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button size="sm" variant="outline">
                                <CheckCircle className="mr-2 h-4 w-4" /> Mark as Received
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>Confirm Receipt</AlertDialogTitle>
                                <AlertDialogDescription>
                                    Are you sure you have received all items for this request? This action will mark the request as completed.
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleMarkAsReceived(request.id)}>Confirm</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                )
            }
            return null;
        },
    },
]

    

    