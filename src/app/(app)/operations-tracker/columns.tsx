
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Checkbox } from "@/components/ui/checkbox"
import { JobOrder, Request } from "@/lib/types"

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

const currencyFormatter = (amount: number, currency: string) => {
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: currency,
        }).format(amount);
    } catch (e) {
        // Fallback for invalid currency code
        return `${currency}${amount.toFixed(2)}`;
    }
};

export const getJobColumns = (currency: string): ColumnDef<JobOrderRow>[] => [
  {
    accessorKey: "date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
    filterFn: (row, id, value) => {
      const rowDate = new Date(row.getValue(id));
      const [startDate, endDate] = value as [Date, Date];
      const toDate = endDate ? new Date(endDate) : new Date(startDate);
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
];

export const getExpenseColumns = (currency: string): ColumnDef<ExpenseRow>[] => [
  {
    accessorKey: "date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
    filterFn: (row, id, value) => {
      const rowDate = new Date(row.getValue(id));
      const [startDate, endDate] = value as [Date, Date];
      const toDate = endDate ? new Date(endDate) : new Date(startDate);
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
];
