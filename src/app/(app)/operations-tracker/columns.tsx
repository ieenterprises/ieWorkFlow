
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { MoreHorizontal, FileText, Briefcase, PackagePlus, Warehouse, ShoppingCart } from "lucide-react"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { JobOrder, Request, RequestItem } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { getCurrencySymbol } from "@/lib/currency"

export type JobOrderRow = JobOrder & {
    balanceDue: number;
    amountPaid: number;
    originalBilled?: number;
    originalBalanceDue?: number;
    originalCurrency?: string;
    isConverted?: boolean;
}

export type ExpenseRow = Request & {
    jobOrderNumber?: string;
    requesterName?: string;
    amountPaid: number;
    balanceDue: number;
    originalCost?: number;
    originalBalanceDue?: number;
    originalCurrency?: string;
    isConverted?: boolean;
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
    const num = typeof amount === "number" && !isNaN(amount) ? amount : 0;
    if (currency && /^[A-Z]{3}$/i.test(currency.trim())) {
        try {
            return new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: currency.trim().toUpperCase(),
            }).format(num);
        } catch {}
    }
    const formatted = num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${currency || ""}${formatted}`;
};

export const getTrackerColumns = (currency: string, onReviewAndTreat: (item: TrackerRow) => void, canViewFinancials: boolean = true): ColumnDef<TrackerRow>[] => [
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
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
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

export const getJobColumns = (currency: string, onUpdatePayment: (job: JobOrderRow) => void, canViewFinancials: boolean = true): ColumnDef<JobOrderRow>[] => [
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
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Order Number" />,
    cell: ({ row }) => (
      <span className="font-mono font-semibold text-xs text-foreground">
        {row.original.jobOrderNumber}
      </span>
    ),
  },
  {
    accessorKey: "type",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Type" />,
    cell: ({ row }) => {
      const type = row.original.type;
      if (type === 'Rental') {
        return (
          <Badge className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs">
            Rental Order
          </Badge>
        );
      }
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 font-medium text-xs">
          Non-Rental Order
        </Badge>
      );
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id));
    },
  },
  {
    accessorKey: "customerName",
    header: "Customer",
  },
  {
    accessorKey: "status",
    header: "Job Status",
    cell: ({ row }) => <JobStatusBadge job={row.original} />,
  },
  {
    accessorKey: "paymentStatus",
    header: "Payment Status",
    cell: ({ row }) => !canViewFinancials ? <div className="text-center text-muted-foreground">—</div> : <PaymentStatusBadge status={row.original.paymentStatus} />,
  },
  {
    accessorKey: "finalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Billed" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.finalCost || 0;
      return (
        <div className="text-right">
          <div className="font-medium">{currencyFormatter(amount, currency)}</div>
          {row.original.isConverted && typeof row.original.originalBilled === 'number' && (
            <div className="text-[11px] text-muted-foreground">
              ({currencyFormatter(row.original.originalBilled, row.original.originalCurrency || "")})
            </div>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "amountPaid",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.amountPaid;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.balanceDue;
      const isUnpaid = row.original.paymentStatus !== 'Fully Paid' && amount > 0;
      return (
        <div className="text-right">
          <div className={`font-medium ${isUnpaid ? 'text-destructive' : ''}`}>{currencyFormatter(amount, currency)}</div>
          {row.original.isConverted && typeof row.original.originalBalanceDue === 'number' && row.original.originalBalanceDue > 0 && (
            <div className="text-[11px] text-muted-foreground">
              ({currencyFormatter(row.original.originalBalanceDue, row.original.originalCurrency || "")})
            </div>
          )}
        </div>
      );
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

export const getExpenseColumns = (currency: string, onUpdatePayment: (expense: ExpenseRow) => void, canViewFinancials: boolean = true): ColumnDef<ExpenseRow>[] => [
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
    id: "purchaseOrderNumber",
    accessorFn: (row) => row.purchaseOrderNumber || `#${row.id.substring(0, 7)}`,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Request Number (PO)" />,
    cell: ({ row }) => (
      <span className="font-mono font-semibold text-xs text-foreground">
        {row.original.purchaseOrderNumber || `#${row.original.id.substring(0, 7)}`}
      </span>
    ),
  },
  {
    id: "requestType",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Request Type" />,
    accessorFn: (row) => {
      const isForStock = row.requestAssociation === 'FOR_STOCK' || (!row.requestAssociation && (row.jobOrderId === 'FOR_STOCK' || Boolean(row.isPurchaseForStock)));
      if (isForStock) return 'For Stock';
      const isFromStock = row.requestAssociation === 'FROM_STOCK' || (!row.requestAssociation && (row.jobOrderId === 'FROM_STOCK' || Boolean(row.isStockRequisition)));
      if (isFromStock) return 'From Stock';
      return 'General Expense';
    },
    cell: ({ row }) => {
      const req = row.original;
      const isForStock = req.requestAssociation === 'FOR_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FOR_STOCK' || Boolean(req.isPurchaseForStock)));
      const isFromStock = !isForStock && (req.requestAssociation === 'FROM_STOCK' || (!req.requestAssociation && (req.jobOrderId === 'FROM_STOCK' || Boolean(req.isStockRequisition))));

      if (isForStock) {
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-medium">
            <PackagePlus className="mr-1 h-3 w-3" />
            For Stock
          </Badge>
        );
      }
      if (isFromStock) {
        return (
          <Badge variant="secondary" className="bg-amber-100 text-amber-800 border-amber-200 text-xs font-medium">
            <Warehouse className="mr-1 h-3 w-3" />
            From Stock
          </Badge>
        );
      }
      return (
        <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium">
          <ShoppingCart className="mr-1 h-3 w-3" />
          General Expense
        </Badge>
      );
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id));
    },
  },
  {
    accessorKey: "jobOrderNumber",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Job Association" />,
    cell: ({ row }) => {
      const jobDesc = row.original.jobOrderNumber;
      const hasJob = jobDesc && jobDesc !== 'General Expense' && jobDesc !== 'For Stock' && jobDesc !== 'From Stock' && jobDesc !== 'N/A' && jobDesc !== '—';
      return hasJob ? (
        <span className="font-mono font-semibold text-xs text-foreground">
          {jobDesc}
        </span>
      ) : (
        <span className="text-muted-foreground text-xs">—</span>
      );
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id));
    },
  },
  {
    accessorKey: "vendorName",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Vendor" />,
    cell: ({ row }) => row.original.vendorName || "—",
  },
  {
    accessorKey: "description",
    header: "Description",
    cell: ({ row }) => {
      const jobDesc = row.original.jobOrderNumber;
      const hasJob = jobDesc && jobDesc !== 'General Expense' && jobDesc !== 'For Stock' && jobDesc !== 'From Stock' && jobDesc !== 'N/A' && jobDesc !== '—';
      return (
        <div className="flex flex-col">
          <span>{row.original.description || "—"}</span>
          {hasJob && (
            <span className="text-[11px] text-muted-foreground font-mono">
              Job: {jobDesc}
            </span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "requesterName",
    header: "Requested By",
  },
  {
    accessorKey: "paymentStatus",
    header: "Payment Status",
    cell: ({ row }) => !canViewFinancials ? <div className="text-center text-muted-foreground">—</div> : <PaymentStatusBadge status={row.original.paymentStatus || 'Unpaid'} />,
  },
  {
    accessorKey: "totalCost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Cost" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.totalCost;
      return (
        <div className="text-right">
          <div className="font-medium">{currencyFormatter(amount, currency)}</div>
          {row.original.isConverted && typeof row.original.originalCost === 'number' && (
            <div className="text-[11px] text-muted-foreground">
              ({currencyFormatter(row.original.originalCost, row.original.originalCurrency || "")})
            </div>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "amountPaid",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.amountPaid;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.balanceDue;
      const isUnpaid = row.original.paymentStatus !== 'Fully Paid' && amount > 0;
      return (
        <div className="text-right">
          <div className={`font-medium ${isUnpaid ? 'text-destructive' : ''}`}>{currencyFormatter(amount, currency)}</div>
          {row.original.isConverted && typeof row.original.originalBalanceDue === 'number' && row.original.originalBalanceDue > 0 && (
            <div className="text-[11px] text-muted-foreground">
              ({currencyFormatter(row.original.originalBalanceDue, row.original.originalCurrency || "")})
            </div>
          )}
        </div>
      );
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

export const getStockRequestColumns = (currency: string, onUpdatePayment: (expense: ExpenseRow) => void, canViewFinancials: boolean = true): ColumnDef<ExpenseRow>[] => [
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
    id: "purchaseOrderNumber",
    accessorFn: (row) => row.purchaseOrderNumber || `#${row.id.substring(0, 7)}`,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Request Number (PO)" />,
    cell: ({ row }) => (
      <span className="font-mono font-semibold text-xs text-foreground">
        {row.original.purchaseOrderNumber || `#${row.original.id.substring(0, 7)}`}
      </span>
    ),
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
      if (!canViewFinancials) return <div className="text-center text-muted-foreground">—</div>;
      const amount = row.original.totalCost;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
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
