
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Complaint } from "@/lib/types"

export type ComplaintRow = Complaint & {
  jobOrderNumber?: string;
  customerName?: string;
}

export const getColumns = (
    handleOpenDialog: (complaint: Complaint) => void,
    handleDeleteComplaint: (id: string) => void
): ColumnDef<ComplaintRow>[] => [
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
    accessorKey: "customerName",
    header: "Customer",
  },
  {
    accessorKey: "subject",
    header: "Subject",
  },
  {
    accessorKey: "complaint",
    header: "Complaint Details",
    cell: ({ row }) => <p className="truncate max-w-xs">{row.original.complaint}</p>
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      if (status === 'Open') {
        return (
          <Badge variant="destructive" className="animate-pulse flex items-center gap-1.5 w-fit font-semibold text-xs shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
            Open
          </Badge>
        );
      }
      return <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">{status}</Badge>;
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id))
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const complaint = row.original

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handleOpenDialog(complaint)}>
              <Edit className="mr-2 h-4 w-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => handleDeleteComplaint(complaint.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]
