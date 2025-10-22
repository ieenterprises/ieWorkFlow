
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Button } from "@/components/ui/button"
import { MoreHorizontal } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { JobOrder, Request, RequestItem } from "@/lib/types"
import { Checkbox } from "@/components/ui/checkbox"

export type JobOrderRow = JobOrder & {
    balanceDue: number;
    amountPaid: number;
}

export type ExpenseRow = Request & {
    jobOrderNumber?: string;
    requesterName?: string;
    amountPaid: number;
    balanceDue: number;
}

export type UsageRow = {
    id: string;
    date: string;
    jobOrderNumber?: string;
    itemName: string;
    requesterName?: string;
    approverName?: string;
    requestedQty: number;
    utilizedQty: number;
    variance: number;
}

const currencyFormatter = (amount: number, currency: string) => {
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: currency,
        }).format(amount);
    } catch (e) {
        return `${currency}${amount.toFixed(2)}`;
    }
};

export const getJobColumns = (currency: string, onUpdatePayment: (job: JobOrderRow) => void): ColumnDef<JobOrderRow>[] => [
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
      const toDate = new Date(endDate);
      toDate.setHours(23, 59, 59, 999);
      const fromDate = new Date(startDate);
      fromDate.setHours(0, 0, 0, 0);
      return isWithinInterval(rowDate, { start: fromDate, end: toDate });
    },
  },
  {
    accessorKey: "jobOrderNumber",
    header: "Job Order",
  },
  {
    accessorKey: "customerName",
    header: "Customer",
  },
  {
    accessorKey: "status",
    header: "Job Status",
    cell: ({ row }) => <JobStatusBadge status={row.original.status} />,
  },
  {
    accessorKey: "paymentStatus",
    header: "Payment Status",
    cell: ({ row }) => <PaymentStatusBadge status={row.original.paymentStatus} />,
  },
  {
    accessorKey: "finalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Billed" />,
    cell: ({ row }) => {
      const amount = row.original.finalCost || 0;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "amountPaid",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      const amount = row.original.amountPaid;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      const amount = row.original.balanceDue;
      const isUnpaid = row.original.paymentStatus !== 'Fully Paid' && amount > 0;
      return <div className={`text-right font-medium ${isUnpaid ? 'text-destructive' : ''}`}>{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Open menu</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onUpdatePayment(row.original)}>
            Update Payment
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
];

export const getExpenseColumns = (currency: string, onUpdatePayment: (expense: ExpenseRow) => void): ColumnDef<ExpenseRow>[] => [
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
      const toDate = new Date(endDate);
      toDate.setHours(23, 59, 59, 999);
      const fromDate = new Date(startDate);
      fromDate.setHours(0, 0, 0, 0);
      return isWithinInterval(rowDate, { start: fromDate, end: toDate });
    },
  },
  {
    accessorKey: "vendorName",
    header: "Vendor",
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
    accessorKey: "paymentStatus",
    header: "Payment Status",
    cell: ({ row }) => <PaymentStatusBadge status={row.original.paymentStatus || 'Unpaid'} />,
  },
  {
    accessorKey: "totalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Cost" />,
    cell: ({ row }) => {
      const amount = row.original.totalCost;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "amountPaid",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      const amount = row.original.amountPaid;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      const amount = row.original.balanceDue;
      const isUnpaid = row.original.paymentStatus !== 'Fully Paid' && amount > 0;
      return <div className={`text-right font-medium ${isUnpaid ? 'text-destructive' : ''}`}>{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Open menu</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onUpdatePayment(row.original)}>
            Update Payment
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
];

export const getUsageColumns = (): ColumnDef<UsageRow>[] => [
    {
    accessorKey: "date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
     filterFn: (row, id, value) => {
      const rowDate = new Date(row.getValue(id));
      const [startDate, endDate] = value as [Date, Date];
      const toDate = new Date(endDate);
      toDate.setHours(23, 59, 59, 999);
      const fromDate = new Date(startDate);
      fromDate.setHours(0, 0, 0, 0);
      return isWithinInterval(rowDate, { start: fromDate, end: toDate });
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
    accessorKey: "variance",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Variance" />,
    cell: ({ row }) => {
        const variance = row.original.variance;
        return <div className={`text-center font-medium ${variance > 0 ? 'text-orange-500' : variance < 0 ? 'text-destructive' : ''}`}>{variance}</div>
    },
  },
];
