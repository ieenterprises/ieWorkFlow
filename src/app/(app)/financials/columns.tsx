
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Checkbox } from "@/components/ui/checkbox"

export type Income = {
    id: string;
    date: string;
    jobOrderNumber: string;
    customerName: string;
    method: string;
    amount: number;
}

export type Expenditure = {
    id: string;
    date: string;
    description: string;
    requesterName: string;
    totalCost: number;
    jobOrderNumber?: string;
    paymentStatus: 'Unpaid' | 'Partially Paid' | 'Fully Paid';
    vendorName?: string;
    payments?: { amount: number }[];
}

export type ExpectedIncome = {
    id: string;
    date: string;
    jobOrderNumber: string;
    customerName: string;
    jobStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Billed';
    paymentStatus: 'Unpaid' | 'Partially Paid' | 'Fully Paid';
    totalBilled: number;
    amountPaid: number;
    balanceDue: number;
}


export const incomeColumns: ColumnDef<Income>[] = [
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
      const [startDate, endDate] = value as Date[];
      if (endDate) {
        endDate.setHours(23, 59, 59, 999);
      }
      return isWithinInterval(rowDate, { start: startDate, end: endDate });
    },
  },
  {
    accessorKey: "jobOrderNumber",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order" />,
    cell: ({ row }) => `#${row.original.jobOrderNumber}`,
  },
  {
    accessorKey: "customerName",
    header: "Customer",
  },
  {
    accessorKey: "method",
    header: "Payment Method",
  },
  {
    accessorKey: "amount",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" />,
    cell: ({ row }) => {
        const amount = parseFloat(row.getValue("amount"))
        const formatted = new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD", // This should ideally come from settings
        }).format(amount)
        return <div className="text-right font-medium">{formatted}</div>
    },
  },
]

export const expenditureColumns: ColumnDef<Expenditure>[] = [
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
      const [startDate, endDate] = value as Date[];
      if (endDate) {
        endDate.setHours(23, 59, 59, 999);
      }
      return isWithinInterval(rowDate, { start: startDate, end: endDate });
    },
  },
  {
    accessorKey: "description",
    header: "Description",
  },
  {
    accessorKey: "jobOrderNumber",
    header: "Job Association",
  },
  {
    accessorKey: "requesterName",
    header: "Requested By",
  },
  {
    accessorKey: "totalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount" />,
    cell: ({ row }) => {
        const amount = parseFloat(row.getValue("totalCost"))
        const formatted = new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD", // This should ideally come from settings
        }).format(amount)
        return <div className="text-right font-medium">{formatted}</div>
    },
  },
]

export const expectedIncomeColumns: ColumnDef<ExpectedIncome>[] = [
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
      const [startDate, endDate] = value as Date[];
      if (endDate) {
        endDate.setHours(23, 59, 59, 999);
      }
      return isWithinInterval(rowDate, { start: startDate, end: endDate });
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
    accessorKey: "jobStatus",
    header: "Job Status",
    cell: ({ row }) => <JobStatusBadge status={row.original.jobStatus} />,
  },
  {
    accessorKey: "paymentStatus",
    header: "Payment Status",
    cell: ({ row }) => <PaymentStatusBadge status={row.original.paymentStatus} />,
  },
  {
    accessorKey: "totalBilled",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Billed" />,
    cell: ({ row }) => {
      const amount = row.original.totalBilled;
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
  {
    accessorKey: "amountPaid",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      const amount = row.original.amountPaid;
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      const amount = row.original.balanceDue;
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
      return <div className="text-right font-medium text-destructive">{formatted}</div>;
    },
  },
];

export const accountsPayableColumns: ColumnDef<Expenditure>[] = [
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
      const [startDate, endDate] = value as Date[];
      if (endDate) {
        endDate.setHours(23, 59, 59, 999);
      }
      return isWithinInterval(rowDate, { start: startDate, end: endDate });
    },
  },
  {
    accessorKey: "vendorName",
    header: "Vendor",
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
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
      return <div className="text-right font-medium">{formatted}</div>;
    },
  },
  {
    accessorKey: "payments",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      const amount = (row.original.payments || []).reduce((acc, p) => acc + p.amount, 0);
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
      return <div className="text-right font-medium">{formatted}</div>;
    },
    accessorFn: row => (row.payments || []).reduce((acc, p) => acc + p.amount, 0),
  },
   {
    id: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      const totalCost = row.original.totalCost;
      const amountPaid = (row.original.payments || []).reduce((acc, p) => acc + p.amount, 0);
      const balance = totalCost - amountPaid;
      const formatted = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(balance);
      return <div className="text-right font-medium text-destructive">{formatted}</div>;
    },
  },
];
