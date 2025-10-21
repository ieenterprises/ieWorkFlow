
"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getJobColumns, getExpenseColumns, type JobOrderRow, type ExpenseRow } from "./columns";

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
              <DataTable columns={jobColumns} data={unpaidJobs}>
                <DataTableToolbar 
                    filterColumn="jobOrderNumber" 
                    statusesFilterColumn="paymentStatus"
                    statuses={[
                        { value: 'Unpaid', label: 'Unpaid' },
                        { value: 'Partially Paid', label: 'Partially Paid' },
                    ]}
                />
              </DataTable>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Accounts Payable (Unpaid Expenses)</CardTitle>
              <CardDescription>All requisitions and expenses awaiting full payment.</CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable columns={expenseColumns} data={unpaidExpenses}>
                <DataTableToolbar 
                    filterColumn="description"
                    statusesFilterColumn="paymentStatus"
                    statuses={[
                        { value: 'Unpaid', label: 'Unpaid' },
                        { value: 'Partially Paid', label: 'Partially Paid' },
                    ]}
                />
              </DataTable>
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
              <DataTable columns={jobColumns} data={paidJobs}>
                <DataTableToolbar
                    filterColumn="jobOrderNumber"
                    statusesFilterColumn="paymentStatus"
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                />
              </DataTable>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Cleared Expenses</CardTitle>
              <CardDescription>All requisitions and expenses that have been fully paid.</CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable columns={expenseColumns} data={paidExpenses}>
                <DataTableToolbar 
                    filterColumn="description"
                    statusesFilterColumn="paymentStatus"
                    statuses={[{ value: 'Fully Paid', label: 'Fully Paid' }]}
                />
              </DataTable>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </div>
  );
}
