"use client";

import { ColumnDef } from "@tanstack/react-table";
import { format, isWithinInterval } from "date-fns";
import { DataTableColumnHeader } from "@/components/data-table-column-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ClipboardCheck, RotateCcw, Check, Package, Clock, AlertTriangle } from "lucide-react";
import { Request, RequestItem } from "@/lib/types";

export type UsageRow = {
  id: string; // Composite ID: `${req.id}-${item.id}`
  requestId: string;
  itemId: string;
  inventoryItemId?: string | null;
  date: string;
  jobOrderNumber?: string;
  purchaseOrderNumber?: string;
  referenceDisplay: string;
  itemName: string;
  requesterName?: string;
  employeeName: string; // Used By / Recipient
  approverName?: string; // Issued By / Store Officer
  requestedQty: number;
  utilizedQty: number;
  inspectedQty?: number;
  returnedQty: number;
  isReturned: boolean;
  returnedAt?: string;
  returnedBy?: string;
  returnNotes?: string;
  variance: number | null; // Utilized - ((Inspected || 0) + (Returned || 0))
  requestObj: Request;
  itemObj: RequestItem;
};

export const getUsageColumns = (
  onInspectAndReturn: (row: UsageRow) => void,
  onResetUsage?: (row: UsageRow) => void
): ColumnDef<UsageRow>[] => [
  {
    accessorKey: "date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => {
      const d = row.original.date;
      return (
        <div className="text-xs">
          <div className="font-medium text-foreground">{d ? format(new Date(d), "MMM d, yyyy") : "—"}</div>
          {d && (
            <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
              <Clock className="h-3 w-3" />
              {format(new Date(d), "h:mm a")}
            </div>
          )}
        </div>
      );
    },
    filterFn: (row, id, value) => {
      const rowDate = new Date(row.getValue(id));
      const [startDate, endDate] = value as [Date, Date];
      const toDate = endDate ? new Date(endDate) : new Date(startDate);
      toDate.setHours(23, 59, 59, 999);
      return isWithinInterval(rowDate, { start: startDate, end: toDate });
    },
  },
  {
    accessorKey: "itemName",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Item Name" />,
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
        <Package className="h-3.5 w-3.5 text-primary shrink-0 opacity-80" />
        <span className="truncate max-w-[180px]" title={row.original.itemName}>
          {row.original.itemName}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "referenceDisplay",
    header: "Job Order / PO",
    cell: ({ row }) => (
      <span className="font-mono text-[11px] bg-muted/60 px-1.5 py-0.5 rounded border text-muted-foreground">
        {row.original.referenceDisplay}
      </span>
    ),
  },
  {
    accessorKey: "requesterName",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Requested by" />,
    cell: ({ row }) => {
      const name = row.original.requesterName || "—";
      return (
        <div className="flex items-center gap-1.5 text-xs">
          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center font-bold text-[10px] shrink-0">
            {name === "—" ? "—" : name.charAt(0).toUpperCase()}
          </span>
          <span className="truncate max-w-[120px] font-medium" title={name}>
            {name}
          </span>
        </div>
      );
    },
  },
  {
    accessorKey: "employeeName",
    header: "Used By",
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 text-xs">
        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 flex items-center justify-center font-bold text-[10px] shrink-0">
          {row.original.employeeName.charAt(0).toUpperCase()}
        </span>
        <span className="truncate max-w-[120px] font-medium" title={row.original.employeeName}>
          {row.original.employeeName}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "approverName",
    header: "Issued By",
    cell: ({ row }) => (
      <span className="text-xs text-muted-foreground truncate max-w-[120px] inline-block" title={row.original.approverName}>
        {row.original.approverName || "Store Officer"}
      </span>
    ),
  },
  {
    accessorKey: "requestedQty",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Requested Qty" />,
    cell: ({ row }) => (
      <div className="text-center font-mono font-medium text-xs">{row.original.requestedQty}</div>
    ),
  },
  {
    accessorKey: "utilizedQty",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Utilized Qty" />,
    cell: ({ row }) => (
      <div className="text-center font-mono font-bold text-xs text-blue-700 dark:text-blue-400">
        {row.original.utilizedQty}
      </div>
    ),
  },
  {
    id: "inspectedQuantity",
    accessorFn: (row) => row.inspectedQty,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Inspected Quantity" />,
    cell: ({ row }) => {
      const inspected = row.original.inspectedQty;
      const hasInspected = typeof inspected === "number";

      if (!hasInspected) {
        return <div className="text-center text-xs text-muted-foreground italic">Pending</div>;
      }

      return (
        <div className="text-center font-mono font-semibold text-xs text-purple-700 dark:text-purple-400">
          {inspected}
        </div>
      );
    },
  },
  {
    id: "returnedQuantity",
    accessorFn: (row) => row.returnedQty,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Returned Quantity" />,
    cell: ({ row }) => {
      const returned = row.original.returnedQty;
      const hasReturned = returned > 0;

      if (!hasReturned) {
        return <div className="text-center font-mono text-xs text-muted-foreground">0</div>;
      }

      return (
        <div className="flex justify-center">
          <Badge
            variant="outline"
            className="bg-emerald-50 text-emerald-800 border-emerald-300 font-bold text-xs px-2 py-0.5 flex items-center gap-1"
            title="Returned Quantity to Inventory Store"
          >
            <RotateCcw className="h-3 w-3 text-emerald-600" />
            +{returned}
          </Badge>
        </div>
      );
    },
  },
  {
    id: "variance",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Variance" />,
    accessorFn: (row) => row.variance,
    cell: ({ row }) => {
      const variance = row.original.variance;

      if (variance === null) {
        return <div className="text-center text-xs text-muted-foreground">—</div>;
      }

      if (variance === 0) {
        return (
          <div className="flex justify-center">
            <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 font-bold text-xs">
              0 Balanced
            </Badge>
          </div>
        );
      }

      if (variance > 0) {
        return (
          <div className="flex justify-center">
            <Badge variant="destructive" className="font-bold text-xs flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              +{variance} Discrepancy
            </Badge>
          </div>
        );
      }

      return (
        <div className="flex justify-center">
          <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-bold text-xs">
            {variance} Over
          </Badge>
        </div>
      );
    },
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) => {
      const isReturned = row.original.returnedQty > 0 || row.original.isReturned;
      const isInspected = typeof row.original.inspectedQty === "number";

      return (
        <div className="flex items-center justify-center gap-1 flex-wrap">
          <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-200 text-[10px] font-semibold">
            Utilized
          </Badge>
          {isReturned && (
            <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[10px] font-semibold flex items-center gap-0.5">
              <Check className="h-2.5 w-2.5 text-emerald-600" />
              Returned
            </Badge>
          )}
          {isInspected && (
            <Badge variant="outline" className="bg-purple-50 text-purple-800 border-purple-300 text-[10px] font-semibold">
              Inspected
            </Badge>
          )}
        </div>
      );
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const hasAudit =
        typeof row.original.inspectedQty === "number" ||
        row.original.returnedQty > 0 ||
        Boolean(row.original.isReturned);

      return (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onInspectAndReturn(row.original)}
            className="h-7 text-xs px-2.5 gap-1.5 border-primary/40 hover:bg-primary/10 text-primary font-semibold shadow-2xs"
            title="Inspect actual quantity used and return unused items back to inventory stock"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-primary" />
            Inspect & Return
          </Button>

          {hasAudit && onResetUsage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onResetUsage(row.original)}
              className="h-7 text-xs px-2 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:border-rose-900 dark:hover:bg-rose-950/40 gap-1 font-medium"
              title="Reset inspected quantity, returned quantity, and variance"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      );
    },
  },
];
