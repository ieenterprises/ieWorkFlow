

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2, Printer, ShoppingCart, Warehouse, Eye, Send, ArrowRight } from "lucide-react"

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
import { GeneralJournalLedgerEntry, User } from "@/lib/types"
import { convertToBaseCurrency, getCurrencySymbol } from "@/lib/currency"

export type GeneralJournalLedgerRow = GeneralJournalLedgerEntry & {
  jobOrderNumber?: string;
  requesterName?: string;
  assigneeName?: string;
  approvedByName?: string;
  currentAssigneeNames?: string[];
}

type GetColumnsProps = {
    currency: string;
    exchangeRates?: Record<string, number>;
    loggedInUser: User | null;
    handleOpenEntryDialog: (req: GeneralJournalLedgerEntry) => void;
    handleOpenPrintDialog: (req: GeneralJournalLedgerEntry) => void;
    handleDeleteEntry: (id: string) => void;
    handlePreviewEntry: (req: GeneralJournalLedgerEntry) => void;
    handleMoveToRequisitions: (req: GeneralJournalLedgerEntry) => void;
    disabledIds?: string[];
}

export const getColumns = ({
    currency,
    exchangeRates,
    loggedInUser,
    handleOpenEntryDialog,
    handleOpenPrintDialog,
    handleDeleteEntry,
    handlePreviewEntry,
    handleMoveToRequisitions,
    disabledIds = [],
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
        disabled={disabledIds.includes(row.original.id)}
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
    id: "source",
    header: "Source",
    cell: ({ row }) => {
        const items = row.original.items || [];
        if (row.original.manualEntryCategory && row.original.manualEntryCategory !== 'none') {
            return <Badge>Manual Entry</Badge>;
        }
        if (items.length === 0) {
            return <Badge variant="outline">N/A</Badge>;
        }
        const fromStock = items.every(item => item.inventoryItemId);
        const manual = items.every(item => !item.inventoryItemId);

        if (fromStock) {
            return <Badge variant="secondary"><Warehouse className="mr-1 h-3 w-3"/>From Stock</Badge>;
        } else if (manual) {
            return <Badge><ShoppingCart className="mr-1 h-3 w-3"/>Purchase</Badge>;
        } else {
            return <Badge variant="outline">Mixed</Badge>;
        }
    }
  },
    {
    id: "origin",
    header: "Origin",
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
    accessorKey: "description",
    header: "Description",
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
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" />,
    cell: ({ row }) => {
      const entry = row.original;
      const entryCurr = entry.currency || currency || "NGN";
      const isForeign = entryCurr !== currency;
      const entrySym = getCurrencySymbol(entryCurr);
      const conv = convertToBaseCurrency(entry.totalCost, entryCurr, currency, exchangeRates, entry.exchangeRate);
      return (
        <div>
          <div className="font-medium">{entrySym}{entry.totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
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
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const { status, currentAssigneeNames = [] } = row.original;
      let variant: "outline" | "secondary" | "default" = "outline";
      if (status === 'Approved') variant = 'default';
      else if (status === 'Completed' || status === 'For Review') variant = 'secondary';
      
      if ((status === 'Pending' || status === 'For Review') && currentAssigneeNames.length > 0) {
          return <Badge variant={variant}>{status} with {currentAssigneeNames.join(', ')}</Badge>
      }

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
      const isPrivilegedUser = loggedInUser?.department === 'Owner' || loggedInUser?.department === 'Administrator' || loggedInUser?.department === 'Accountant';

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
             <DropdownMenuItem onClick={() => handleMoveToRequisitions(request)}>
                <Send className="mr-2 h-4 w-4" /> Move to Requisitions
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
