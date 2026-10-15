

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format } from "date-fns"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { AssetReport, Request } from "@/lib/types"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Trash2, PlusCircle, XCircle, FileText } from "lucide-react"

export type AssetRow = {
    id: string;
    name: string;
    purchaseDate: string;
    cost: number;
    category: string;
    isExcludedFromRequisitions?: boolean;
    rawRequest?: Request;
}

const currencyFormatter = (amount: number, currency: string) => {
    const num = typeof amount === "number" && !isNaN(amount) ? amount : 0;
    if (currency && /^[A-Z]{3}$/i.test(currency.trim())) {
        try {
            return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.trim().toUpperCase() }).format(num);
        } catch {}
    }
    const formatted = num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${currency || ""}${formatted}`;
};

export const getAssetColumns = (
  currency: string,
  onDeleteAsset: (id: string) => void,
  onToggleCaptureAsset: (asset: AssetRow) => void
): ColumnDef<AssetRow>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Asset Name" />,
  },
  {
    accessorKey: "category",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />,
  },
  {
    accessorKey: "purchaseDate",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Purchase Date" />,
    cell: ({ row }) => {
      try {
        return format(new Date(row.original.purchaseDate), 'PPP');
      } catch {
        return row.original.purchaseDate || "—";
      }
    },
  },
  {
    accessorKey: "cost",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Original Cost" />,
    cell: ({ row }) => <div className="text-right">{currencyFormatter(row.original.cost, currency)}</div>,
  },
  {
    id: "requisitionStatus",
    header: "Requisition Status",
    cell: ({ row }) => {
      const isExcluded = Boolean(row.original.isExcludedFromRequisitions);
      return isExcluded ? (
        <Badge variant="outline" className="text-xs bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300 font-medium">
          Asset Register Only
        </Badge>
      ) : (
        <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-300 font-medium">
          In Requests / PO
        </Badge>
      );
    }
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const asset = row.original;
      const isExcluded = Boolean(asset.isExcludedFromRequisitions);
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onToggleCaptureAsset(asset)}>
              {isExcluded ? (
                <>
                  <PlusCircle className="mr-2 h-4 w-4 text-emerald-600" />
                  <span>Add to Requests / Requisition</span>
                </>
              ) : (
                <>
                  <XCircle className="mr-2 h-4 w-4 text-amber-600" />
                  <span>Remove from Requests / Requisition</span>
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => onDeleteAsset(asset.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete Asset
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    }
  }
];


export type ReportRow = AssetReport & {
    reportedByName?: string;
    requestedByName?: string;
    assignedToNames?: string;
    isRequestCreated?: boolean;
    requestId?: string;
    purchaseOrderNumber?: string;
}

export const getReportColumns = (
    onDelete: (id: string) => void,
    onToggleReportAsRequest: (report: ReportRow) => void
): ColumnDef<ReportRow>[] => [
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
        accessorKey: "requestDate",
        header: "Date",
        cell: ({row}) => {
          try {
            return format(new Date(row.original.requestDate), "PPP p");
          } catch {
            return row.original.requestDate || "—";
          }
        }
    },
    {
        accessorKey: "assetNames",
        header: "Asset(s)",
        cell: ({ row }) => <p className="truncate max-w-xs">{row.original.assetNames?.join(', ') || "—"}</p>
    },
    {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
            const status = row.original.status;
            const hasRequest = Boolean(row.original.requestId || row.original.isRequestCreated);
            return (
              <div className="flex flex-col gap-1 items-start">
                {status === 'Submitted' || status === 'Pending' ? (
                    <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 font-semibold text-xs animate-pulse flex items-center gap-1.5 w-fit">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                        {status}
                    </Badge>
                ) : (
                    <Badge variant="secondary">{status}</Badge>
                )}
                {hasRequest && (
                  <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 font-medium">
                    Request {row.original.purchaseOrderNumber ? `(${row.original.purchaseOrderNumber})` : "Active"}
                  </Badge>
                )}
              </div>
            );
        }
    },
    {
        accessorKey: "requestedByName",
        header: "Requested By",
        cell: ({ row }) => row.original.requestedByName || "N/A"
    },
    {
        accessorKey: "assignedToNames",
        header: "Assigned To",
        cell: ({ row }) => row.original.assignedToNames || "N/A"
    },
    {
        accessorKey: "reportedByName",
        header: "Submitted By",
        cell: ({ row }) => row.original.reportedByName || "N/A"
    },
    {
        accessorKey: "report",
        header: "Report/Request Details",
        cell: ({ row }) => <p className="truncate max-w-sm">{row.original.report}</p>
    },
    {
        id: "actions",
        cell: ({ row }) => {
          const report = row.original;
          const hasRequest = Boolean(report.requestId || report.isRequestCreated);
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onToggleReportAsRequest(report)}>
                  {hasRequest ? (
                    <>
                      <XCircle className="mr-2 h-4 w-4 text-amber-600" />
                      <span>Remove from Request / Requisition</span>
                    </>
                  ) : (
                    <>
                      <FileText className="mr-2 h-4 w-4 text-blue-600" />
                      <span>Add / Turn into Request</span>
                    </>
                  )}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => onDelete(report.id)}
                >
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
]
