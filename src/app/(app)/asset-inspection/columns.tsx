

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { AssetReport } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Edit, Trash2 } from "lucide-react"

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

export const getReportColumns = (
    onDelete: (id: string) => void
): ColumnDef<ReportRow>[] => [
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
    },
    {
        id: "actions",
        cell: ({ row }) => {
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => onDelete(row.original.id)}
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
]
