
"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2, File as FileIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DataTableColumnHeader } from "@/components/data-table-column-header"
import { Request } from "@/lib/types"
import { PaymentStatusBadge } from "@/components/job-status-badge"

export type GeneralExpenseRow = Request & {
  requesterName?: string;
  assigneeName?: string;
  amountPaid: number;
}

type GetColumnsProps = {
    currency: string;
    isPrivilegedUser: boolean;
    handleOpenDialog: (req: Request) => void;
    handleDelete: (id: string) => void;
    onPreviewInvoice: (requisition: Request) => void;
}

export const getColumns = ({
    currency,
    isPrivilegedUser,
    handleOpenDialog,
    handleDelete,
    onPreviewInvoice,
}: GetColumnsProps): ColumnDef<GeneralExpenseRow>[] => {
    
    const columns: ColumnDef<GeneralExpenseRow>[] = [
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
            accessorKey: "description",
            header: "Description",
        },
        {
            id: "invoice",
            header: "Invoice",
            cell: ({ row }) => {
                const hasInvoice = row.original.requestDocuments && row.original.requestDocuments.length > 0;
                return hasInvoice ? (
                    <Button variant="outline" size="sm" onClick={() => onPreviewInvoice(row.original)}>
                        <FileIcon className="mr-2 h-4 w-4" /> View
                    </Button>
                ) : (
                    <span className="text-xs text-muted-foreground">N/A</span>
                );
            }
        },
        {
            accessorKey: "requesterName",
            header: "Requested By",
        },
        {
            accessorKey: "assigneeName",
            header: "Approved By",
        },
    ];

    if (isPrivilegedUser) {
        columns.push(
            {
                accessorKey: "totalCost",
                header: ({ column }) => <DataTableColumnHeader column={column} title="Total Cost" />,
                cell: ({ row }) => `${currency}${row.original.totalCost.toFixed(2)}`,
            },
            {
                accessorKey: "amountPaid",
                header: ({ column }) => <DataTableColumnHeader column={column} title="Amount Paid" />,
                cell: ({ row }) => `${currency}${(row.original.amountPaid || 0).toFixed(2)}`,
            },
        );
    }

    columns.push(
        {
            accessorKey: "paymentStatus",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Payment" />,
            cell: ({ row }) => <PaymentStatusBadge status={row.original.paymentStatus} />,
             filterFn: (row, id, value) => {
              return value.includes(row.getValue(id))
            },
        },
        {
            accessorKey: "status",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
            cell: ({ row }) => {
                const status = row.original.status;
                let variant: "outline" | "secondary" | "default" = "outline";
                if (status === 'Approved') variant = 'default';
                else if (status === 'Completed' || status === 'For Review') variant = 'secondary';
                return <Badge variant={variant}>{status}</Badge>
            },
             filterFn: (row, id, value) => {
              return value.includes(row.getValue(id))
            },
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const expense = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleOpenDialog(expense)}>
                                <Edit className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => handleDelete(expense.id)}
                            >
                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        }
    );

    return columns;
}
