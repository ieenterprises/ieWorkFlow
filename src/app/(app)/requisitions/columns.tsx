

"use client"

import { ColumnDef } from "@tanstack/react-table"
import { format, isWithinInterval } from "date-fns"
import { MoreHorizontal, Edit, Trash2, Printer, PackagePlus, Send, File as FileIcon, Eye, ShoppingCart, Warehouse, ArrowRight } from "lucide-react"
import { updateDoc, doc } from "firebase/firestore"
import { db } from "@/lib/firebase"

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
import { Request, User } from "@/lib/types"
import { PaymentStatusBadge } from "@/components/job-status-badge"


export type RequisitionRow = Request & {
  jobOrderNumber?: string;
  requesterName?: string;
  createdByName?: string;
  assigneeName?: string;
  approvedByName?: string;
  amountPaid: number;
  currentAssigneeNames?: string[];
}

type GetColumnsProps = {
    currency: string;
    isPrivilegedUser: boolean;
    loggedInUser: User | null;
    handleOpenRequisitionDialog: (req: Request) => void;
    handleOpenPrintDialog: (req: Request) => void;
    handleDeleteRequisition: (id: string) => void;
    onPreviewRequest: (request: Request) => void;
    onMoveToInventory: (requisitionId: string) => void;
}

export const getColumns = ({
    currency,
    isPrivilegedUser,
    loggedInUser,
    handleOpenRequisitionDialog,
    handleOpenPrintDialog,
    handleDeleteRequisition,
    onPreviewRequest,
    onMoveToInventory,
}: GetColumnsProps): ColumnDef<RequisitionRow>[] => {
    
    const columns: ColumnDef<RequisitionRow>[] = [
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
            accessorKey: "purchaseOrderNumber",
            header: ({ column }) => <DataTableColumnHeader column={column} title="PO No." />,
        },
        {
            id: "source",
            header: "Source",
            cell: ({ row }) => {
                const isFromStock = row.original.isStockRequisition;
                return isFromStock ? (
                    <Badge variant="secondary"><Warehouse className="mr-1 h-3 w-3"/>From Stock</Badge>
                ) : (
                    <Badge><ShoppingCart className="mr-1 h-3 w-3"/>Expenditure</Badge>
                );
            }
        },
        {
            id: "origin",
            header: "Origin",
            cell: ({ row }) => {
                return row.original.isMovedFromStock ? (
                    <Badge variant="outline" className="flex items-center gap-1.5">
                        <ArrowRight className="h-3 w-3"/> From Stock
                    </Badge>
                ) : (
                    <Badge variant="secondary">Direct Request</Badge>
                );
            }
        },
        {
            accessorKey: "jobOrderNumber",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Job Association" />,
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
            header: "Request For",
        },
        {
            accessorKey: "createdByName",
            header: "Created By",
        },
        {
            accessorKey: "assigneeName",
            header: "Assigned To",
        },
         {
            accessorKey: "approvedByName",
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
                cell: ({ row }) => {
                    const isFromStock = row.original.isStockRequisition;
                    if (isFromStock) {
                        return <div className="text-center">-</div>;
                    }
                    return <div className="text-right font-medium">{currency}{(row.original.amountPaid || 0).toFixed(2)}</div>;
                },
            },
        );
    }

    columns.push(
        {
            accessorKey: "paymentStatus",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Payment" />,
            cell: ({ row }) => {
                const isFromStock = row.original.isStockRequisition;
                if (isFromStock) {
                    return <div className="text-center">-</div>;
                }
                return <PaymentStatusBadge status={row.original.paymentStatus} />;
            },
             filterFn: (row, id, value) => {
              return value.includes(row.getValue(id))
            },
        },
        {
            accessorKey: "status",
            header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
            cell: ({ row }) => {
                const { status, currentAssigneeNames = [] } = row.original;
                let variant: "outline" | "secondary" | "default" = "outline";
                if (status === 'Approved') variant = 'default';
                else if (status === 'Completed' || status === 'For Review') variant = 'secondary';
                
                if ((status === 'Pending' || status === 'For Review') && currentAssigneeNames.length > 0) {
                    return <Badge variant={variant}>{status} with {currentAssigneeNames.join(', ')}</Badge>
                }

                return <Badge variant={variant}>{status}</Badge>
            },
             filterFn: (row, id, value) => {
              return value.includes(row.getValue(id))
            },
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const requisition = row.original
                const canEditOrDelete = loggedInUser?.department === 'Owner' || loggedInUser?.department === 'Administrator';
                const canMoveToInventory = !requisition.isMovedToInventory && !requisition.isMovedFromStock && !requisition.isStockRequisition;

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onPreviewRequest(requisition)}>
                                <Eye className="mr-2 h-4 w-4" /> Preview
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleOpenPrintDialog(requisition)}>
                                <Printer className="mr-2 h-4 w-4" /> Print
                            </DropdownMenuItem>
                             <DropdownMenuItem
                                onClick={() => onMoveToInventory(requisition.id)}
                                disabled={!canMoveToInventory}
                            >
                                <PackagePlus className="mr-2 h-4 w-4" /> Move to Inventory
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => updateDoc(doc(db, 'requests', requisition.id), { status: 'For Review' })}
                            >
                                <Send className="mr-2 h-4 w-4" /> Move for Review
                            </DropdownMenuItem>
                            {canEditOrDelete && (
                                <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => handleOpenRequisitionDialog(requisition)}>
                                    <Edit className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => handleDeleteRequisition(requisition.id)}
                                >
                                    <Trash2 className="mr-2 h-4 w-4" /> Delete
                                </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        }
    );

    return columns;
}

    