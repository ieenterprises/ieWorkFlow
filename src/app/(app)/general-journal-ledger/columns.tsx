"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2, Printer, ShoppingCart, Warehouse, Eye } from "lucide-react"

import { Badge } from "@/components/ui/badge"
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
import { Request as GeneralJournalLedgerEntry, User } from "@/lib/types"

export type GeneralJournalLedgerRow = GeneralJournalLedgerEntry & {
  jobOrderNumber?: string;
  requesterName?: string;
  assigneeName?: string;
  approvedByName?: string;
}

type GetColumnsProps = {
    currency: string;
    loggedInUser: User | null;
    handleOpenEntryDialog: (req: GeneralJournalLedgerEntry) => void;
    handleOpenPrintDialog: (req: GeneralJournalLedgerEntry) => void;
    handleDeleteEntry: (id: string) => void;
    handlePreviewEntry: (req: GeneralJournalLedgerEntry) => void;
}

export const getColumns = ({
    currency,
    loggedInUser,
    handleOpenEntryDialog,
    handleOpenPrintDialog,
    handleDeleteEntry,
    handlePreviewEntry,
}: GetColumnsProps): ColumnDef<GeneralJournalLedgerRow>[] => [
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
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
    cell: ({ row }) => `#${row.original.jobOrderNumber || 'N/A'}`,
  },
  {
    id: "type",
    header: "Type",
    cell: ({ row }) => {
        const isRequisition = row.original.items.some(item => item.inventoryItemId === null);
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
    accessorKey: "description",
    header: "Description",
  },
  {
    accessorKey: "requesterName",
    header: "Requested By",
  },
  {
    accessorKey: "assigneeName",
    header: "Assigned To",
  },
    {
    accessorKey: "approvedByName",
    header: "Approved By",
  },
  {
    accessorKey: "totalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Cost" />,
    cell: ({ row }) => `${currency}${row.original.totalCost.toFixed(2)}`,
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      const variant = status === 'Approved' ? 'default' : status === 'Completed' ? 'secondary' : 'outline';
      return <Badge variant={variant}>{status}</Badge>
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id))
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const request = row.original
      const isPrivilegedUser = loggedInUser?.department === 'Owner' || loggedInUser?.department === 'Administrator';

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handlePreviewEntry(request)}>
                <Eye className="mr-2 h-4 w-4" /> Preview
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleOpenPrintDialog(request)}>
                <Printer className="mr-2 h-4 w-4" /> Print
            </DropdownMenuItem>
            {isPrivilegedUser && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => handleOpenEntryDialog(request)}>
                    <Edit className="mr-2 h-4 w-4" /> Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => handleDeleteEntry(request.id)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                  </DropdownMenuItem>
                </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]
