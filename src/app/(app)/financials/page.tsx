

"use client";

import { useMemo, useState } from "react"
import {
  useReactTable,
} from "@tanstack/react-table"
import { writeBatch, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import { DataTableToolbar } from "@/components/data-table-toolbar"
import { getIncomeColumns, getExpenditureColumns, getExpectedIncomeColumns, getAccountsPayableColumns, type Income, type Expenditure, type ExpectedIncome } from "./columns"
import { DataTable } from "@/components/data-table"
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";

export default function FinancialsPage() {
  const { jobOrders, requests, users, currency, loggedInUser } = useSettings()
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState("overview");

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
      .filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status))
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
          expenditureType: req.expenditureType || 'Expense',
        } as Expenditure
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

  const handleUpdateExpenditureType = async (id: string, type: 'Expense' | 'CAPEX') => {
    try {
        await updateDoc(doc(db, "requests", id), { expenditureType: type });
        toast({ title: "Expenditure Classified", description: `Requisition has been marked as ${type}.` });
    } catch (error: any) {
        toast({ title: "Classification Error", description: error.message, variant: "destructive" });
    }
  };

  const incomeColumns = useMemo(() => getIncomeColumns(currency), [currency]);
  const expenditureColumns = useMemo(() => getExpenditureColumns(currency), [currency]);
  const expectedIncomeColumns = useMemo(() => getExpectedIncomeColumns(currency), [currency]);
  const accountsPayableColumns = useMemo(() => getAccountsPayableColumns(currency), [currency]);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  const totalAccrualRevenue = useMemo(() => {
    return jobOrders.reduce((acc, job) => acc + (job.finalCost || job.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0)), 0);
  }, [jobOrders]);
  
  const totalAccrualExpenditure = useMemo(() => {
    return expenditureData.reduce((acc, req) => acc + req.totalCost, 0);
  }, [expenditureData]);

  const totalFilteredExpectedIncome = useMemo(() => {
    return accountsReceivableData.reduce((acc, row) => acc + row.balanceDue, 0);
  }, [accountsReceivableData]);
  
  const totalFilteredAccountsPayable = useMemo(() => {
    return accountsPayableData.reduce((acc, row) => {
        const amountPaid = (row.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
        return acc + (row.totalCost - amountPaid);
    }, 0);
  }, [accountsPayableData]);

  const netFilteredResult = totalAccrualRevenue - totalAccrualExpenditure;

  return (
    <div className="space-y-8">
      <PageHeader title="Financials" description="An overview of your company's income and expenditures." />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4 grid w-full grid-cols-2">
            <TabsTrigger value="overview">Financial Overview</TabsTrigger>
            <TabsTrigger value="classification">Expenditure Classification</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
             <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5 mb-8">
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
                    <DataTable columns={incomeColumns} data={cashReceiptsData}>
                        <DataTableToolbar filterColumn="customerName" />
                    </DataTable>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Expenditures</CardTitle>
                    <CardDescription>All approved purchase requisitions, representing incurred expenses.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DataTable columns={expenditureColumns} data={expenditureData}>
                        <DataTableToolbar filterColumn="description" onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined} />
                    </DataTable>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Accounts Receivable</CardTitle>
                    <CardDescription>All unpaid and partially paid job orders.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DataTable columns={expectedIncomeColumns} data={accountsReceivableData}>
                        <DataTableToolbar filterColumn="customerName" />
                    </DataTable>
                  </CardContent>
                </Card>

                 <Card>
                  <CardHeader>
                    <CardTitle>Accounts Payable</CardTitle>
                    <CardDescription>All unpaid and partially paid requisitions.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DataTable columns={accountsPayableColumns} data={accountsPayableData}>
                        <DataTableToolbar filterColumn="vendorName" onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined} />
                    </DataTable>
                  </CardContent>
                </Card>
            </div>
        </TabsContent>
        <TabsContent value="classification">
            <Card>
                <CardHeader>
                    <CardTitle>Expenditure Classification</CardTitle>
                    <CardDescription>
                        Review all approved requisitions and classify them as an operational expense (for the Income Statement) or a capital expenditure (for the Balance Sheet).
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable columns={expenditureColumns} data={expenditureData}>
                         <DataTableToolbar>
                             <div className="flex items-center gap-2">
                                {expenditureData.length > 0 && (
                                    <span className="text-sm text-muted-foreground">Select a row to classify.</span>
                                )}
                            </div>
                         </DataTableToolbar>
                    </DataTable>
                </CardContent>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
