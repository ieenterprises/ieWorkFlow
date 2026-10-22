
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { JobStatusBadge, PaymentStatusBadge } from "@/components/job-status-badge" 
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { MoreHorizontal, FileText } from "lucide-react"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import type { Expenditure as ExpenditureType, JobOrderItem, JobOrder } from '@/lib/types';


import { getCurrencySymbol } from "@/lib/currency";

export type Income = {
    id: string;
    date: string;
    jobOrderNumber: string;
    customerName: string;
    method: string;
    amount: number;
    originalAmount?: number;
    originalCurrency?: string;
    isConverted?: boolean;
}

export type Expenditure = ExpenditureType & {
    jobOrderNumber?: string;
    requesterName?: string;
    originalAmount?: number;
    originalCurrency?: string;
    isConverted?: boolean;
}

export type ExpectedIncome = {
    id: string;
    date: string;
    jobOrderNumber: string;
    customerName: string;
    jobStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Billed' | 'Rented Out';
    paymentStatus: 'Unpaid' | 'Partially Paid' | 'Fully Paid';
    totalBilled: number;
    amountPaid: number;
    balanceDue: number;
    items: JobOrderItem[];
    type: JobOrder['type'];
    originalAmount?: number;
    originalBalanceDue?: number;
    originalCurrency?: string;
    isConverted?: boolean;
}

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

export const getIncomeColumns = (currency: string): ColumnDef<Income>[] => [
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
        const item = row.original;
        return (
          <div className="text-right font-medium">
            <div>{currencyFormatter(amount, currency)}</div>
            {item.isConverted && item.originalAmount && (
              <div className="text-[10px] text-muted-foreground font-normal">
                {getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
              </div>
            )}
          </div>
        );
    },
  },
]

export const getExpenditureColumns = (
    currency: string, 
    onSelectionChange: (selectedIds: string[]) => void
): ColumnDef<Expenditure>[] => [
    {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => {
            const isChecked = !!value;
            table.toggleAllPageRowsSelected(isChecked);
            onSelectionChange(isChecked ? table.getRowModel().rows.map(r => r.original.id) : []);
        }}
        aria-label="Select all"
      />
    ),
    cell: ({ row, table }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => {
            row.toggleSelected(!!value);
            const selectedIds = table.getSelectedRowModel().rows.map(r => r.original.id);
             // After toggling, we need to re-evaluate the selected rows
            const currentSelected = new Set(selectedIds);
            if (value) {
                currentSelected.add(row.original.id);
            } else {
                currentSelected.delete(row.original.id);
            }
            onSelectionChange(Array.from(currentSelected));
        }}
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
        const item = row.original;
        return (
          <div className="text-right font-medium">
            <div>{currencyFormatter(amount, currency)}</div>
            {item.isConverted && item.originalAmount && (
              <div className="text-[10px] text-muted-foreground font-normal">
                {getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
              </div>
            )}
          </div>
        );
    },
  },
]

export const getFixedAssetsColumns = (currency: string, onUpdateDepreciation: (asset: Expenditure) => void, onSellAsset: (asset: Expenditure) => void, disabledIds: string[] = []): ColumnDef<Expenditure>[] => [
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
        header: ({ column }) => <DataTableColumnHeader column={column} title="Purchase Date" />,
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
        accessorKey: "description",
        header: "Asset Description",
    },
    {
        accessorKey: "totalCost",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Cost" />,
        cell: ({ row }) => {
            const amount = parseFloat(row.getValue("totalCost"))
            const item = row.original;
            return (
              <div className="text-right font-medium">
                <div>{currencyFormatter(amount, currency)}</div>
                {item.isConverted && item.originalAmount && (
                  <div className="text-[10px] text-muted-foreground font-normal">
                    {getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
                  </div>
                )}
              </div>
            );
        },
    },
    {
        id: 'depreciation',
        header: 'Depreciation',
        accessorFn: (row) => (row.depreciationEntries?.[0]?.amount || 0),
        cell: ({ row }) => {
            const depreciation = row.original.depreciationEntries?.[0]?.amount || 0;
            return <div className="text-right">{currencyFormatter(depreciation, currency)}</div>
        },
    },
    {
        id: 'netBookValue',
        header: 'Net Book Value',
        accessorFn: (row) => {
            const cost = row.totalCost;
            const depreciation = row.depreciationEntries?.[0]?.amount || 0;
            return cost - depreciation;
        },
        cell: ({ row }) => {
            const cost = row.original.totalCost;
            const depreciation = row.original.depreciationEntries?.[0]?.amount || 0;
            const netBookValue = cost - depreciation;
            return <div className="text-right font-medium">{currencyFormatter(netBookValue, currency)}</div>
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
                    <DropdownMenuItem onClick={() => onUpdateDepreciation(row.original)}>
                        Update Depreciation
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onSellAsset(row.original)}>
                        Sell Asset
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        ),
    },
];

export const getAssetSelectionColumns = (currency: string): ColumnDef<Expenditure>[] => [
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
        header: ({ column }) => <DataTableColumnHeader column={column} title="Purchase Date" />,
        cell: ({ row }) => format(new Date(row.original.date), 'MMM d, yyyy'),
    },
    {
        accessorKey: "description",
        header: "Asset Description",
    },
    {
        accessorKey: "totalCost",
        header: ({ column }) => <DataTableColumnHeader column={column} title="Cost" />,
        cell: ({ row }) => {
            const amount = parseFloat(row.getValue("totalCost"))
            return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>
        },
    },
     {
        id: 'netBookValue',
        header: 'Net Book Value',
        accessorFn: (row) => {
            const cost = row.totalCost;
            const depreciation = row.depreciationEntries?.[0]?.amount || 0;
            return cost - depreciation;
        },
        cell: ({ row }) => {
            const cost = row.original.totalCost;
            const depreciation = row.original.depreciationEntries?.[0]?.amount || 0;
            const netBookValue = cost - depreciation;
            return <div className="text-right font-medium">{currencyFormatter(netBookValue, currency)}</div>
        },
    },
];


export const getSoldAssetsColumns = (currency: string, onGenerateInvoice: (asset: Expenditure) => void): ColumnDef<Expenditure>[] => [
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
        accessorKey: "description",
        header: "Asset Description",
    },
    {
        id: 'saleDate',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Sale Date" />,
        accessorFn: row => row.saleDetails?.saleDate,
        cell: ({ row }) => row.original.saleDetails ? format(new Date(row.original.saleDetails.saleDate), 'PPP') : 'N/A',
        filterFn: (row, id, value) => {
          const rowDateStr = row.getValue(id) as string | undefined;
          if (!rowDateStr) return false;
          const rowDate = new Date(rowDateStr);
          const [startDate, endDate] = value as [Date, Date];
          const toDate = endDate ? new Date(endDate) : new Date(startDate);
          toDate.setHours(23, 59, 59, 999);
          return isWithinInterval(rowDate, { start: startDate, end: toDate });
        },
    },
    {
        id: 'buyerName',
        header: "Buyer",
        accessorFn: row => row.saleDetails?.buyerName,
    },
    {
        id: 'originalCost',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Original Cost" />,
        accessorFn: row => row.totalCost,
        cell: ({ row }) => currencyFormatter(row.original.totalCost, currency)
    },
    {
        id: 'salePrice',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Sale Price" />,
        accessorFn: row => row.saleDetails?.salePrice || 0,
        cell: ({ row }) => currencyFormatter(row.original.saleDetails?.salePrice || 0, currency)
    },
    {
        id: 'gainLoss',
        header: ({ column }) => <DataTableColumnHeader column={column} title="Gain/(Loss)" />,
        accessorFn: (row) => {
            if (!row.saleDetails) return 0;
            const cost = row.totalCost;
            const accumulatedDepreciation = (row.depreciationEntries || []).reduce((acc, entry) => acc + entry.amount, 0);
            const netBookValue = cost - accumulatedDepreciation;
            return row.saleDetails.salePrice - netBookValue;
        },
        cell: ({ row }) => {
            const gainLoss = row.getValue("gainLoss") as number;
            return (
                <div className={gainLoss >= 0 ? 'text-green-600' : 'text-red-600'}>
                    {currencyFormatter(gainLoss, currency)}
                </div>
            )
        }
    },
    {
        id: 'actions',
        cell: ({ row }) => (
            <Button variant="outline" size="sm" onClick={() => onGenerateInvoice(row.original)}>
                <FileText className="mr-2 h-4 w-4" /> Generate Invoice
            </Button>
        )
    }
];

export const getExpectedIncomeColumns = (currency: string): ColumnDef<ExpectedIncome>[] => [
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
    header: "Job Order",
  },
  {
    accessorKey: "customerName",
    header: "Customer",
  },
  {
    accessorKey: "jobStatus",
    header: "Job Status",
    cell: ({ row }) => <JobStatusBadge job={{ status: row.original.jobStatus, type: row.original.type, items: row.original.items }} />,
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
      const item = row.original;
      return (
        <div className="text-right font-medium">
          <div>{currencyFormatter(amount, currency)}</div>
          {item.isConverted && typeof item.originalAmount === 'number' && !isNaN(item.originalAmount) && (
            <div className="text-[10px] text-muted-foreground font-normal">
              {getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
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
      const amount = row.original.amountPaid;
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
    },
  },
  {
    accessorKey: "balanceDue",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Balance Due" />,
    cell: ({ row }) => {
      const amount = row.original.balanceDue;
      const item = row.original;
      return (
        <div className="text-right font-medium text-destructive">
          <div>{currencyFormatter(amount, currency)}</div>
          {item.isConverted && typeof item.originalBalanceDue === 'number' && !isNaN(item.originalBalanceDue) && (
            <div className="text-[10px] text-destructive/80 font-normal">
              {getCurrencySymbol(item.originalCurrency)}{item.originalBalanceDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
            </div>
          )}
        </div>
      );
    },
  },
];

export const getAccountsPayableColumns = (currency: string): ColumnDef<Expenditure>[] => [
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
      const item = row.original;
      return (
        <div className="text-right font-medium">
          <div>{currencyFormatter(amount, currency)}</div>
          {item.isConverted && item.originalAmount && (
            <div className="text-[10px] text-muted-foreground font-normal">
              {getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}
            </div>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: "payments",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
    cell: ({ row }) => {
      const amount = (row.original.payments || []).reduce((acc, p) => acc + p.amount, 0);
      return <div className="text-right font-medium">{currencyFormatter(amount, currency)}</div>;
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
      return <div className="text-right font-medium text-destructive">{currencyFormatter(balance, currency)}</div>;
    },
  },
];
