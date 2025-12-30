

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { AssetReport } from "@/lib/types"
import { Badge } from "@/components/ui/badge"

export type AssetRow = {
    id: string;
    name: string;
    purchaseDate: string;
    cost: number;
    category: string;
}

const currencyFormatter = (amount: number, currency: string) => {
    try {
        return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).format(amount);
    } catch (e) {
        return `${currency}${amount.toFixed(2)}`;
    }
};

export const getAssetColumns = (currency: string): ColumnDef<AssetRow>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Asset Name" />,
  },
  {
    accessorKey: "category",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />,
  },
  {
    accessorKey: "purchaseDate",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Purchase Date" />,
    cell: ({ row }) => format(new Date(row.original.purchaseDate), 'PPP'),
  },
  {
    accessorKey: "cost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Original Cost" />,
    cell: ({ row }) => <div className="text-right">{currencyFormatter(row.original.cost, currency)}</div>,
  },
];


export type ReportRow = AssetReport & {
    reportedByName?: string;
    requestedByName?: string;
    assignedToNames?: string;
}

export const getReportColumns = (): ColumnDef<ReportRow>[] => [
    {
        accessorKey: "requestDate",
        header: "Date",
        cell: ({row}) => format(new Date(row.original.requestDate), "PPP p")
    },
    {
        accessorKey: "assetNames",
        header: "Asset(s)",
        cell: ({ row }) => <p className="truncate max-w-xs">{row.original.assetNames.join(', ')}</p>
    },
    {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
            const variant = row.original.status === 'Submitted' ? 'default' : 'secondary';
            return <Badge variant={variant}>{row.original.status}</Badge>
        }
    },
    {
        accessorKey: "requestedByName",
        header: "Requested By",
        cell: ({ row }) => row.original.requestedByName || "N/A"
    },
    {
        accessorKey: "assignedToNames",
        header: "Assigned To",
        cell: ({ row }) => row.original.assignedToNames || "N/A"
    },
    {
        accessorKey: "reportedByName",
        header: "Submitted By",
        cell: ({ row }) => row.original.reportedByName || "N/A"
    },
    {
        accessorKey: "report",
        header: "Report/Request Details",
        cell: ({ row }) => <p className="truncate max-w-sm">{row.original.report}</p>
    }
]
