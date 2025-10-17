
"use client"

import { useMemo, useState } from "react"
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getGlobalFilter,
  useReactTable,
} from "@tanstack/react-table"

import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import { DataTableToolbar } from "@/components/data-table-toolbar"
import { incomeColumns, expenditureColumns, expectedIncomeColumns, type Income, type Expenditure, type ExpectedIncome } from "./columns"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DataTablePagination } from "@/components/data-table-pagination"

export default function FinancialsPage() {
  const { jobOrders, requests, users, currency } = useSettings()

  const incomeData = useMemo<Income[]>(() => {
    return jobOrders.flatMap(jo => 
      (jo.payments || []).map(p => ({
        id: `${jo.id}-${p.id}`,
        date: p.date,
        jobOrderNumber: jo.jobOrderNumber,
        customerName: jo.customerName,
        method: p.method,
        amount: p.amount,
      }))
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [jobOrders])

  const expenditureData = useMemo<Expenditure[]>(() => {
    return requests
      .filter(req => (req.status === 'Approved' || req.status === 'Completed'))
      .map(req => ({
        id: req.id,
        date: req.date,
        description: req.description || "No description",
        requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
        jobOrderNumber: req.jobOrderId ? jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber : 'For Stock',
        totalCost: req.totalCost,
      }))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [requests, users, jobOrders])

  const expectedIncomeData = useMemo<ExpectedIncome[]>(() => {
    return jobOrders
      .filter(jo => jo.paymentStatus === 'Unpaid' || jo.paymentStatus === 'Partially Paid')
      .map(jo => {
        const totalBilled = jo.finalCost || jo.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
        const amountPaid = (jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
        return {
          id: jo.id,
          date: jo.date,
          jobOrderNumber: jo.jobOrderNumber,
          customerName: jo.customerName,
          jobStatus: jo.status,
          paymentStatus: jo.paymentStatus,
          totalBilled: totalBilled,
          amountPaid: amountPaid,
          balanceDue: totalBilled - amountPaid,
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [jobOrders]);

  const incomeTable = useReactTable({
    data: incomeData,
    columns: incomeColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getGlobalFilter,
  })

  const expenditureTable = useReactTable({
    data: expenditureData,
    columns: expenditureColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getGlobalFilter,
  })

  const expectedIncomeTable = useReactTable({
    data: expectedIncomeData,
    columns: expectedIncomeColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    getGlobalFilter,
  });

  const filteredIncomeRows = incomeTable.getFilteredRowModel().rows;
  const filteredExpenditureRows = expenditureTable.getFilteredRowModel().rows;
  const filteredExpectedIncomeRows = expectedIncomeTable.getFilteredRowModel().rows;

  const totalFilteredIncome = useMemo(() => {
    return filteredIncomeRows.reduce((acc, row) => acc + row.original.amount, 0);
  }, [filteredIncomeRows]);
  
  const totalFilteredExpenditure = useMemo(() => {
    return filteredExpenditureRows.reduce((acc, row) => acc + row.original.totalCost, 0);
  }, [filteredExpenditureRows]);

  const totalFilteredExpectedIncome = useMemo(() => {
    return filteredExpectedIncomeRows.reduce((acc, row) => acc + row.original.balanceDue, 0);
  }, [filteredExpectedIncomeRows]);

  const netFilteredResult = totalFilteredIncome - totalFilteredExpenditure;


  return (
    <div className="space-y-8">
      <PageHeader title="Financials" description="An overview of your company's income and expenditures." />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalFilteredIncome.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenditures</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalFilteredExpenditure.toFixed(2)}</div>
          </CardContent>
        </Card>
         <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accounts Receivable</CardTitle>
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{currency}{totalFilteredExpectedIncome.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netFilteredResult >= 0 ? 'text-green-600' : 'text-red-600'}`}>{currency}{netFilteredResult.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Income / Revenue</CardTitle>
            <CardDescription>All payments received from customers.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
                <DataTableToolbar table={incomeTable} />
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {incomeTable.getHeaderGroups().map((headerGroup) => (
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
                            {incomeTable.getRowModel().rows?.length ? (
                            incomeTable.getRowModel().rows.map((row) => (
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
                                <TableCell colSpan={incomeColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={incomeTable} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Expenditures</CardTitle>
            <CardDescription>All approved purchase requisitions.</CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-4">
                <DataTableToolbar table={expenditureTable} />
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {expenditureTable.getHeaderGroups().map((headerGroup) => (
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
                            {expenditureTable.getRowModel().rows?.length ? (
                            expenditureTable.getRowModel().rows.map((row) => (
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
                                <TableCell colSpan={expenditureColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={expenditureTable} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Expected Income (Accounts Receivable)</CardTitle>
            <CardDescription>All unpaid and partially paid job orders.</CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-4">
                <DataTableToolbar table={expectedIncomeTable} />
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {expectedIncomeTable.getHeaderGroups().map((headerGroup) => (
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
                            {expectedIncomeTable.getRowModel().rows?.length ? (
                            expectedIncomeTable.getRowModel().rows.map((row) => (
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
                                <TableCell colSpan={expectedIncomeColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={expectedIncomeTable} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
