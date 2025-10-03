"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { CheckCircle, MoreHorizontal } from "lucide-react"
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

export type DashboardRequestRow = Request & {
  jobOrder?: { jobOrderNumber: string };
  assignee?: { name: string };
}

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
