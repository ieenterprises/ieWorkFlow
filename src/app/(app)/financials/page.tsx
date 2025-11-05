
"use client";

import { useMemo, useState } from "react"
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
import { writeBatch, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import { DataTableToolbar } from "@/components/data-table-toolbar"
import { getIncomeColumns, getExpenditureColumns, getExpectedIncomeColumns, getAccountsPayableColumns, type Income, type Expenditure, type ExpectedIncome } from "./columns"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DataTablePagination } from "@/components/data-table-pagination"
import { useToast } from "@/hooks/use-toast";

export default function FinancialsPage() {
  const { jobOrders, requests, users, currency, loggedInUser } = useSettings()
  const { toast } = useToast();

  const cashReceiptsData = useMemo<Income[]>(() => {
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
      .map(req => {
        let jobAssociation = 'For Stock';
        if (req.jobOrderId && req.jobOrderId === 'GENERAL_EXPENSE') {
            jobAssociation = 'General Expense';
        } else if (req.jobOrderId) {
            jobAssociation = jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber || 'N/A';
        }
        return {
          id: req.id,
          date: req.date,
          description: req.description || "No description",
          requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
          jobOrderNumber: jobAssociation,
          totalCost: req.totalCost,
          vendorName: req.vendorName || "N/A",
          paymentStatus: req.paymentStatus,
          payments: req.payments || [],
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [requests, users, jobOrders])

  const accountsReceivableData = useMemo<ExpectedIncome[]>(() => {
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

  const accountsPayableData = useMemo<Expenditure[]>(() => {
      return expenditureData.filter(e => e.paymentStatus !== 'Fully Paid');
  }, [expenditureData]);

    const handleBulkDeleteExpenditures = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "requests", id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} expenditure(s) deleted`, variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting expenditures", description: error.message, variant: "destructive" });
    }
  };

  const incomeColumns = useMemo(() => getIncomeColumns(currency), [currency]);
  const expenditureColumns = useMemo(() => getExpenditureColumns(currency), [currency]);
  const expectedIncomeColumns = useMemo(() => getExpectedIncomeColumns(currency), [currency]);
  const accountsPayableColumns = useMemo(() => getAccountsPayableColumns(currency), [currency]);

  const incomeTable = useReactTable({
    data: cashReceiptsData,
    columns: incomeColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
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
  })

  const expectedIncomeTable = useReactTable({
    data: accountsReceivableData,
    columns: expectedIncomeColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });
  
  const accountsPayableTable = useReactTable({
    data: accountsPayableData,
    columns: accountsPayableColumns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  });

  const filteredExpenditureRows = expenditureTable.getFilteredRowModel().rows;
  const filteredExpectedIncomeRows = expectedIncomeTable.getFilteredRowModel().rows;
  const filteredAccountsPayableRows = accountsPayableTable.getFilteredRowModel().rows;

  const totalAccrualRevenue = useMemo(() => {
    return jobOrders.reduce((acc, job) => acc + (job.finalCost || job.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0)), 0);
  }, [jobOrders]);
  
  const totalAccrualExpenditure = useMemo(() => {
    return expenditureData.reduce((acc, req) => acc + req.totalCost, 0);
  }, [expenditureData]);

  const totalFilteredExpectedIncome = useMemo(() => {
    return filteredExpectedIncomeRows.reduce((acc, row) => acc + row.original.balanceDue, 0);
  }, [filteredExpectedIncomeRows]);
  
  const totalFilteredAccountsPayable = useMemo(() => {
    return filteredAccountsPayableRows.reduce((acc, row) => {
        const amountPaid = (row.original.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
        return acc + (row.original.totalCost - amountPaid);
    }, 0);
  }, [filteredAccountsPayableRows]);


  const netFilteredResult = totalAccrualRevenue - totalAccrualExpenditure;

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');


  return (
    <div className="space-y-8">
      <PageHeader title="Financials" description="An overview of your company's income and expenditures based on accrual accounting." />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue Earned</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalAccrualRevenue.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Sum of all job order costs</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenditures Incurred</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalAccrualExpenditure.toFixed(2)}</div>
             <p className="text-xs text-muted-foreground">Sum of all requisition costs</p>
          </CardContent>
        </Card>
         <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accounts Receivable</CardTitle>
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{currency}{totalFilteredExpectedIncome.toFixed(2)}</div>
             <p className="text-xs text-muted-foreground">Total balance due from customers</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accounts Payable</CardTitle>
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{currency}{totalFilteredAccountsPayable.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">Total balance due to vendors</p>
          </CardContent>
        </Card>
         <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netFilteredResult >= 0 ? 'text-green-600' : 'text-red-600'}`}>{currency}{netFilteredResult.toFixed(2)}</div>
             <p className="text-xs text-muted-foreground">Revenue minus expenditures</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Cash Receipts</CardTitle>
            <CardDescription>All payments actually received from customers.</CardDescription>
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
            <CardDescription>All approved purchase requisitions, representing incurred expenses.</CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-4">
                <DataTableToolbar table={expenditureTable} onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined} />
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
            <CardTitle>Accounts Receivable</CardTitle>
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

         <Card>
          <CardHeader>
            <CardTitle>Accounts Payable</CardTitle>
            <CardDescription>All unpaid and partially paid requisitions.</CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-4">
                <DataTableToolbar table={accountsPayableTable} onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined} />
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            {accountsPayableTable.getHeaderGroups().map((headerGroup) => (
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
                            {accountsPayableTable.getRowModel().rows?.length ? (
                            accountsPayableTable.getRowModel().rows.map((row) => (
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
                                <TableCell colSpan={accountsPayableColumns.length} className="h-24 text-center">
                                No results.
                                </TableCell>
                            </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <DataTablePagination table={accountsPayableTable} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

    