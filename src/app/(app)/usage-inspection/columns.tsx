
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Button } from "@/components/ui/button"
import { Edit2 } from "lucide-react"

export type UsageRow = {
    id: string; // Composite ID: `${req.id}-${item.id}`
    requestId: string;
    itemId: string;
    date: string;
    jobOrderNumber?: string;
    itemName: string;
    requesterName?: string;
    approverName?: string;
    requestedQty: number;
    utilizedQty: number;
    inspectedQty?: number;
}

export const getUsageColumns = (
    onUpdateInspection: (row: UsageRow) => void
): ColumnDef<UsageRow>[] => [
    {
        accessorKey: "date",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
        cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
        filterFn: (row, id, value) => {
            const rowDate = new Date(row.getValue(id));
            const [startDate, endDate] = value as [Date, Date];
            const toDate = endDate ? new Date(endDate) : new Date(startDate);
            toDate.setHours(23, 59, 59, 999);
            return isWithinInterval(rowDate, { start: startDate, end: toDate });
        },
    },
    {
        accessorKey: "jobOrderNumber",
        header: "Job Order",
    },
    {
        accessorKey: "itemName",
        header: "Item Name",
    },
    {
        accessorKey: "requesterName",
        header: "Used By",
    },
    {
        accessorKey: "approverName",
        header: "Issued By",
    },
    {
        accessorKey: "requestedQty",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Requested Qty" />,
        cell: ({ row }) => <div className="text-center">{row.original.requestedQty}</div>,
    },
    {
        accessorKey: "utilizedQty",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Utilized Qty" />,
        cell: ({ row }) => <div className="text-center">{row.original.utilizedQty}</div>,
    },
    {
        accessorKey: "inspectedQty",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Inspected Qty" />,
        cell: ({ row }) => <div className="text-center font-medium">{row.original.inspectedQty ?? 'N/A'}</div>
    },
    {
        id: "variance",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Variance" />,
        accessorFn: (row) => {
            if (typeof row.inspectedQty !== 'number') return null;
            return row.utilizedQty - row.inspectedQty;
        },
        cell: ({ row }) => {
            const variance = row.getValue("variance") as number | null;
            if (variance === null) return <div className="text-center">N/A</div>;
            return <div className={`text-center font-bold ${variance !== 0 ? 'text-destructive' : 'text-green-600'}`}>{variance}</div>;
        },
    },
    {
        id: "actions",
        cell: ({ row }) => (
            <Button variant="outline" size="sm" onClick={() => onUpdateInspection(row.original)}>
                <Edit2 className="mr-2 h-3 w-3" /> Update Inspection
            </Button>
        ),
    },
];
