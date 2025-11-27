
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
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
import { Task, User } from "@/lib/types"

export type TaskRow = Task & {
  jobOrderNumber?: string;
  assigneesInfo?: User[];
  createdByInfo?: User;
}

export const getColumns = (
    handleOpenDialog: (task: Task) => void,
    handleDeleteTask: (id: string) => void
): ColumnDef<TaskRow>[] => [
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
    accessorKey: "dueDate",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Due Date" />,
    cell: ({ row }) => format(new Date(row.original.dueDate), 'MMM d, yyyy p'),
  },
  {
    accessorKey: "jobOrderNumber",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
    cell: ({ row }) => `#${row.original.jobOrderNumber || 'N/A'}`,
  },
  {
    accessorKey: "description",
    header: "Task",
    cell: ({ row }) => <p className="truncate max-w-xs">{row.original.description}</p>
  },
  {
    id: 'assignees',
    accessorKey: "assigneesInfo",
    header: "Assigned To",
    cell: ({ row }) => (row.original.assigneesInfo || []).map(u => u.name).join(', ') || 'Unassigned',
  },
  {
    id: 'createdBy',
    accessorKey: "createdByInfo",
    header: "Assigned By",
    cell: ({ row }) => row.original.createdByInfo?.name || 'N/A',
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      let variant: "default" | "secondary" | "outline" | "destructive" = "outline";
      if (status === 'Completed') variant = 'default';
      else if (status === 'In Progress') variant = 'secondary';
      else if (status === 'Rejected') variant = 'destructive';
      
      return <Badge variant={variant}>{status}</Badge>
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id))
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const task = row.original

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handleOpenDialog(task)}>
              <Edit className="mr-2 h-4 w-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => handleDeleteTask(task.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]
