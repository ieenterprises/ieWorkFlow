
"use client";

import { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import { DataTableColumnHeader } from "@/components/data-table-column-header";
import { Task } from "@/lib/types";

export type CompletedTaskRow = Task & {
  completedBy: string;
  timeToComplete: number; // in milliseconds
};

const formatDuration = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
  
    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
  
    return parts.join(' ');
  };
  

export const getColumns = (): ColumnDef<CompletedTaskRow>[] => [
  {
    accessorKey: "completedAt",
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Date Completed" />
    ),
    cell: ({ row }) => {
      const completedAt = row.original.completedAt;
      return completedAt ? format(new Date(completedAt), "MMM d, yyyy p") : 'N/A';
    },
  },
  {
    accessorKey: "description",
    header: "Task",
  },
  {
    accessorKey: "completedBy",
    header: "Completed By",
  },
  {
    accessorKey: "timeToComplete",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Time to Complete" />,
    cell: ({ row }) => formatDuration(row.original.timeToComplete),
  },
];
