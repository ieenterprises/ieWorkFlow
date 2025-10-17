
"use client"

import { useMemo } from "react"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import { DataTable } from "@/components/data-table"
import { DataTableToolbar } from "@/components/data-table-toolbar"
import { incomeColumns, expenditureColumns, type Income, type Expenditure } from "./columns"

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
      .filter(req => (req.status === 'Approved' || req.status === 'Completed') && req.items.some(item => item.inventoryItemId === null)) // Filter for requisitions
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

  const totalIncome = useMemo(() => incomeData.reduce((acc, item) => acc + item.amount, 0), [incomeData])
  const totalExpenditure = useMemo(() => expenditureData.reduce((acc, item) => acc + item.totalCost, 0), [expenditureData])
  const netResult = totalIncome - totalExpenditure

  return (
    <div className="space-y-8">
      <PageHeader title="Financials" description="An overview of your company's income and expenditures." />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalIncome.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Expenditures</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{currency}{totalExpenditure.toFixed(2)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Profit</CardTitle>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netResult >= 0 ? 'text-green-600' : 'text-red-600'}`}>{currency}{netResult.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-8 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Income / Revenue</CardTitle>
            <CardDescription>All payments received from customers.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable columns={incomeColumns} data={incomeData}>
                <DataTableToolbar filterColumn="customerName" />
            </DataTable>
          </CardContent>
        </Card>

        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Expenditures</CardTitle>
            <CardDescription>All approved purchase requisitions.</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable columns={expenditureColumns} data={expenditureData}>
                <DataTableToolbar filterColumn="description" />
            </DataTable>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
