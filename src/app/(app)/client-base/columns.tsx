"use client"

import { ColumnDef } from "@tanstack/react-table"
import { MoreHorizontal, Edit, Trash2, Building2, Landmark } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Customer, Supplier, BankAccount } from "@/lib/types"

export const getCustomerColumns = (
    handleOpenDialog: (customer: Customer) => void,
    handleDelete: (id: string) => void,
    bankAccounts: BankAccount[] = []
): ColumnDef<Customer>[] => [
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
    accessorKey: "name",
    header: "Name",
    cell: ({ row }) => (
      <div className="font-medium text-xs sm:text-sm">
        {row.original.name}
      </div>
    ),
  },
  {
    accessorKey: "companyCode",
    header: "Company Code",
    cell: ({ row }) => {
      const code = row.original.companyCode;
      if (!code) return <span className="text-muted-foreground text-xs">—</span>;
      return (
        <Badge variant="outline" className="font-mono text-xs uppercase bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
          {code}
        </Badge>
      );
    },
  },
  {
    accessorKey: "contactPerson",
    header: "Contact Person",
    cell: ({ row }) => {
      const contact = row.original.contactPerson;
      if (!contact) return <span className="text-muted-foreground text-xs">—</span>;
      return <span className="text-xs font-medium">{contact}</span>;
    },
  },
  {
    accessorKey: "defaultBankAccountId",
    header: "Default Bank Accounts",
    cell: ({ row }) => {
      const rawBankIds = (Array.isArray(row.original.defaultBankAccountIds) && row.original.defaultBankAccountIds.length > 0)
        ? row.original.defaultBankAccountIds
        : (row.original.defaultBankAccountId ? [row.original.defaultBankAccountId] : []);

      if (rawBankIds.length === 0 || !bankAccounts || bankAccounts.length === 0) {
        return <span className="text-muted-foreground text-xs">—</span>;
      }
      const matchedBanks = bankAccounts.filter((b) => rawBankIds.includes(b.id));
      if (matchedBanks.length === 0) return <span className="text-muted-foreground text-xs">—</span>;

      return (
        <div className="flex flex-col gap-1 py-0.5">
          {matchedBanks.map((bank) => (
            <div key={bank.id} className="text-xs flex items-center gap-1.5 leading-tight">
              <Landmark className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <div>
                <span className="font-medium text-foreground">{bank.bankName}</span>
                <span className="text-muted-foreground font-mono text-[11px] ml-1">({bank.accountNumber})</span>
              </div>
            </div>
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: "email",
    header: "Email",
    meta: { className: "hidden md:table-cell" },
    cell: ({ row }) => row.original.email || <span className="text-muted-foreground text-xs">—</span>,
  },
  {
    accessorKey: "phone",
    header: "Phone",
    cell: ({ row }) => row.original.phone || <span className="text-muted-foreground text-xs">—</span>,
  },
  {
    accessorKey: "address",
    header: "Address",
    meta: { className: "hidden lg:table-cell" },
    cell: ({ row }) => row.original.address || <span className="text-muted-foreground text-xs">—</span>,
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const customer = row.original

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handleOpenDialog(customer)}>
              <Edit className="mr-2 h-4 w-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => handleDelete(customer.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]

export const getSupplierColumns = (
    handleOpenDialog: (supplier: Supplier) => void,
    handleDelete: (id: string) => void
): ColumnDef<Supplier>[] => [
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
    accessorKey: "name",
    header: "Name",
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="font-medium">{row.original.name}</span>
        {row.original.vendorCode && (
          <span className="text-[11px] text-muted-foreground font-mono">{row.original.vendorCode}</span>
        )}
      </div>
    ),
  },
  {
    accessorKey: "contactPerson",
    header: "Contact Person",
    cell: ({ row }) => row.original.contactPerson || <span className="text-muted-foreground text-xs">—</span>,
  },
  {
    accessorKey: "email",
    header: "Email",
    meta: { className: "hidden md:table-cell" },
  },
  {
    accessorKey: "phone",
    header: "Phone",
  },
  {
    accessorKey: "address",
    header: "Address",
    meta: { className: "hidden lg:table-cell" },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const supplier = row.original

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => handleOpenDialog(supplier)}>
              <Edit className="mr-2 h-4 w-4" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => handleDelete(supplier.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]
