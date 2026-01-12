
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { MoreHorizontal, FileText, Briefcase } from "lucide-react"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { JobOrder, Request, RequestItem } from "@/lib/types"
import { Badge } from "@/components/ui/badge"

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

export type TrackerRow = {
  id: string;
  type: 'Job Order' | 'Requisition';
  date: string;
  number: string;
  customerOrVendor: string;
  description: string;
  status: string;
  total: number;
  originalData: JobOrder | Request;
};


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

export const getTrackerColumns = (currency: string, onReviewAndTreat: (item: TrackerRow) => void): ColumnDef<TrackerRow>[] => [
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
      const fromDate = new Date(startDate);
      const toDate = endDate ? new Date(endDate) : new Date(startDate);
      toDate.setHours(23, 59, 59, 999);
      return isWithinInterval(rowDate, { start: fromDate, end: toDate });
    },
  },
  {
      accessorKey: "type",
      header: "Type",
      cell: ({ row }) => {
          const isJob = row.original.type === 'Job Order';
          return (
              <Badge variant={isJob ? 'secondary' : 'outline'} className="flex items-center gap-1.5 w-fit">
                  {isJob ? <Briefcase className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                  {row.original.type}
              </Badge>
          );
      }
  },
  {
    accessorKey: "number",
    header: "Number",
  },
  {
    accessorKey: "customerOrVendor",
    header: "Customer/Vendor",
  },
    {
    accessorKey: "description",
    header: "Description",
  },
  {
    accessorKey: "status",
    header: "Status",
     cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>
  },
  {
    accessorKey: "total",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total" />,
    cell: ({ row }) => {
      const amount = row.original.total;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    id: "actions",
    header: "Action",
    cell: ({ row }) => {
        const item = row.original;
      return (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onReviewAndTreat(item)}
        >
          Review & Treat
        </Button>
      );
    },
  },
];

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

export const getStockRequestColumns = (currency: string, onUpdatePayment: (expense: ExpenseRow) => void): ColumnDef<ExpenseRow>[] => [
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
      const fromDate = new Date(startDate);
      const toDate = endDate ? new Date(endDate) : new Date(startDate);
      toDate.setHours(23, 59, 59, 999);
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
        const variance = row.original.utilizedQty - row.original.requestedQty;
        return <div className={`text-center font-medium ${variance > 0 ? 'text-orange-500' : variance < 0 ? 'text-destructive' : ''}`}>{variance}</div>
    },
  },
];
