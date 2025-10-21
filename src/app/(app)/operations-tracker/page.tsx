
"use client";

import { useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  flexRender,
} from "@tanstack/react-table"
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getJobColumns, getExpenseColumns, type JobOrderRow, type ExpenseRow } from "./columns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTablePagination } from "@/components/data-table-pagination";

export default function OperationsTrackerPage() {
  const { jobOrders, requests, users, currency } = useSettings();

  const allJobs = useMemo<JobOrderRow[]>(() => {
    return jobOrders.map(jo => {
      const amountPaid = (jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
      const totalBilled = jo.finalCost || jo.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
      return {
        ...jo,
        amountPaid,
        balanceDue: totalBilled - amountPaid,
      };
    });
  }, [jobOrders]);

  const allExpenses = useMemo<ExpenseRow[]>(() => {
    return requests.map(req => {
      const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
      return {
        ...req,
        jobOrderNumber: req.jobOrderId ? jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber : 'For Stock',
        requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
        amountPaid,
        balanceDue: req.totalCost - amountPaid,
      };
    });
  }, [requests, users, jobOrders]);
  
  const paidJobs = useMemo(() => allJobs.filter(j => j.paymentStatus === 'Fully Paid'), [allJobs]);
  const unpaidJobs = useMemo(() => allJobs.filter(j => j.paymentStatus === 'Unpaid' || j.paymentStatus === 'Partially Paid'), [allJobs]);
  
  const paidExpenses = useMemo(() => allExpenses.filter(e => e.paymentStatus === 'Fully Paid'), [allExpenses]);
  const unpaidExpenses = useMemo(() => allExpenses.filter(e => e.paymentStatus === 'Unpaid' || e.paymentStatus === 'Partially Paid'), [allExpenses]);

  const jobColumns = useMemo(() => getJobColumns(currency), [currency]);
  const expenseColumns = useMemo(() => getExpenseColumns(currency), [currency]);
  
  const unpaidJobsTable = useReactTable({
    data: unpaidJobs,
    columns: jobColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  const unpaidExpensesTable = useReactTable({
    data: unpaidExpenses,
    columns: expenseColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  const paidJobsTable = useReactTable({
    data: paidJobs,
    columns: jobColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  const paidExpensesTable = useReactTable({
    data: paidExpenses,
    columns: expenseColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  return (
    <div className="space-y-8">
      <PageHeader title="Operations Tracker" description="Track all paid and unpaid jobs and expenses." />

      <Tabs defaultValue="unpaid">
        <TabsList className="mb-4 grid w-full grid-cols-2">
            <TabsTrigger value="unpaid">Unpaid / Partially Paid</TabsTrigger>
            <TabsTrigger value="paid">Fully Paid</TabsTrigger>
        </TabsList>
        
        <TabsContent value="unpaid" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Accounts Receivable (Unpaid Jobs)</CardTitle>
              <CardDescription>All job orders awaiting full payment.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                  table={unpaidJobsTable}
                  statuses={[
                      { value: 'Unpaid', label: 'Unpaid' },
                      { value: 'Partially Paid', label: 'Partially Paid' },
                  ]}
                  statusesFilterColumn="paymentStatus"
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {unpaidJobsTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {unpaidJobsTable.getRowModel().rows?.length ? (
                            unpaidJobsTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={jobColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={unpaidJobsTable} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Accounts Payable (Unpaid Expenses)</CardTitle>
              <CardDescription>All requisitions and expenses awaiting full payment.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                  table={unpaidExpensesTable}
                  statuses={[
                      { value: 'Unpaid', label: 'Unpaid' },
                      { value: 'Partially Paid', label: 'Partially Paid' },
                  ]}
                  statusesFilterColumn="paymentStatus"
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {unpaidExpensesTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {unpaidExpensesTable.getRowModel().rows?.length ? (
                            unpaidExpensesTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={expenseColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={unpaidExpensesTable} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="paid" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Cleared Jobs</CardTitle>
              <CardDescription>All job orders that have been fully paid.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                    table={paidJobsTable}
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                    statusesFilterColumn="paymentStatus"
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {paidJobsTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {paidJobsTable.getRowModel().rows?.length ? (
                            paidJobsTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={jobColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={paidJobsTable} />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cleared Expenses</CardTitle>
              <CardDescription>All requisitions and expenses that have been fully paid.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <DataTableToolbar
                    table={paidExpensesTable}
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                    statusesFilterColumn="paymentStatus"
                />
                 <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {paidExpensesTable.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                <TableHead key={header.id}>
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                                ))}
                            </TableRow>
                            ))}
                        </TableHeader>
                        <TableBody>
                            {paidExpensesTable.getRowModel().rows?.length ? (
                            paidExpensesTable.getRowModel().rows.map((row) => (
                                <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                                </TableRow>
                            ))
                            ) : (
                            <TableRow>
                                <TableCell colSpan={expenseColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={paidExpensesTable} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </div>
  );
}

    