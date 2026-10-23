

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, intervalToDuration, parseISO } from "date-fns"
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
import { useEffect, useState } from "react"

export type TaskRow = Task & {
  jobOrderNumber?: string;
  assigneesInfo?: User[];
  createdByInfo?: User;
}

const CountdownCell = ({ row }: { row: { original: TaskRow } }) => {
    const { dueDate, status, statusUpdatedAt } = row.original;
    const [timeRemaining, setTimeRemaining] = useState('');

    useEffect(() => {
        const updateTimer = () => {
            const now = new Date();
            const due = parseISO(dueDate);

            if (status === 'Completed' || status === 'Rejected') {
                 if (statusUpdatedAt) {
                    const updated = parseISO(statusUpdatedAt);
                    if (updated > due) {
                        setTimeRemaining('Overdue');
                        return;
                    }
                    // Show time that was remaining at time of completion/rejection
                    const duration = intervalToDuration({ start: updated, end: due });
                    const parts = [
                        duration.days ? `${duration.days}d` : '',
                        duration.hours ? `${String(duration.hours).padStart(2, '0')}` : '00',
                        duration.minutes ? `${String(duration.minutes).padStart(2, '0')}` : '00',
                        duration.seconds ? `${String(duration.seconds).padStart(2, '0')}` : '00',
                    ];
                     setTimeRemaining(duration.days ? `${parts[0]} ${parts[1]}:${parts[2]}:${parts[3]}` : `${parts[1]}:${parts[2]}:${parts[3]}`);
                } else {
                    setTimeRemaining(status);
                }
                return;
            }

            if (now > due) {
                setTimeRemaining('Overdue');
                return;
            }

            const duration = intervalToDuration({ start: now, end: due });
            const parts = [
                duration.days ? `${duration.days}d` : '',
                duration.hours ? `${String(duration.hours).padStart(2, '0')}` : '00',
                duration.minutes ? `${String(duration.minutes).padStart(2, '0')}` : '00',
                duration.seconds ? `${String(duration.seconds).padStart(2, '0')}` : '00',
            ];
            
            if (duration.days) {
                setTimeRemaining(`${parts[0]} ${parts[1]}:${parts[2]}:${parts[3]}`);
            } else {
                setTimeRemaining(`${parts[1]}:${parts[2]}:${parts[3]}`);
            }
        };

        updateTimer();
        const timerId = setInterval(updateTimer, 1000);

        return () => clearInterval(timerId);
    }, [dueDate, status, statusUpdatedAt]);


    return (
        <Badge variant={timeRemaining === 'Overdue' ? 'destructive' : 'outline'} className="font-mono text-sm">
            {timeRemaining}
        </Badge>
    );
};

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
    meta: { className: "hidden md:table-cell" },
    cell: ({ row }) => format(new Date(row.original.dueDate), 'MMM d, yyyy p'),
  },
  {
    id: 'timeRemaining',
    header: "Time Remaining",
    meta: { className: "hidden sm:table-cell" },
    cell: ({ row }) => <CountdownCell row={row} />,
  },
  {
    accessorKey: "jobOrderNumber",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
    meta: { className: "hidden md:table-cell" },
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
    meta: { className: "hidden lg:table-cell" },
    cell: ({ row }) => (row.original.assigneesInfo || []).map(u => u.name).join(', ') || 'Unassigned',
  },
  {
    id: 'createdBy',
    accessorKey: "createdByInfo",
    header: "Assigned By",
    meta: { className: "hidden xl:table-cell" },
    cell: ({ row }) => row.original.createdByInfo?.name || 'N/A',
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      if (status === 'In Progress') {
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-900 border-amber-300 font-semibold text-xs animate-pulse flex items-center gap-1.5 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
            In Progress
          </Badge>
        );
      }
      if (status === 'Pending') {
        return (
          <Badge variant="outline" className="bg-purple-50 text-purple-900 border-purple-300 font-medium text-xs flex items-center gap-1.5 w-fit">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0" />
            Pending
          </Badge>
        );
      }
      let variant: "default" | "secondary" | "outline" | "destructive" = "outline";
      if (status === 'Completed') variant = 'default';
      else if (status === 'Rejected') variant = 'destructive';
      
      return <Badge variant={variant}>{status}</Badge>;
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id))
    },
  },
  {
      id: 'timeToComplete',
      header: 'Time to Complete',
      meta: { className: "hidden lg:table-cell" },
      accessorFn: (row) => {
          if (row.status === 'Completed' && row.startedAt && row.completedAt) {
              const duration = intervalToDuration({
                  start: new Date(row.startedAt),
                  end: new Date(row.completedAt)
              });
              
              const parts = [];
              if (duration.days) parts.push(`${duration.days}d`);
              if (duration.hours) parts.push(`${duration.hours}h`);
              if (duration.minutes) parts.push(`${duration.minutes}m`);
              if (duration.seconds) parts.push(`${duration.seconds}s`);

              return parts.length > 0 ? parts.join(' ') : '0s';
          }
          if (row.status === 'Rejected') return 'Rejected';
          if (row.status === 'In Progress') return 'In Progress...';
          return 'N/A';
      },
      cell: ({ row }) => {
        const timeToComplete = row.getValue("timeToComplete") as string;
        return <div className="text-sm text-muted-foreground">{timeToComplete}</div>;
      }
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

    
