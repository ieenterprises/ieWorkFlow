"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { format } from "date-fns";

export default function AccountingPage() {
    const { jobOrders, requests, inventory, currency } = useSettings();

    const financialSummary = useMemo(() => {
        // --- Income Statement Data ---
        const totalRevenue = jobOrders.reduce((acc, jo) => acc + (jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0)), 0);
        
        const costOfSales = requests
            .filter(req => req.jobOrderId && req.jobOrderId !== 'FOR_STOCK' && req.jobOrderId !== 'GENERAL_EXPENSE')
            .reduce((acc, req) => acc + req.totalCost, 0);

        const grossProfit = totalRevenue - costOfSales;

        const operatingExpenses = requests
            .filter(req => req.jobOrderId === 'GENERAL_EXPENSE')
            .reduce((acc, req) => acc + req.totalCost, 0);
        
        const operatingProfit = grossProfit - operatingExpenses;

        // --- Balance Sheet Data ---
        // Assets
        const accountsReceivable = jobOrders.reduce((acc, jo) => {
            const totalBilled = jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0);
            const totalPaid = (jo.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
            return acc + (totalBilled - totalPaid);
        }, 0);

        const inventoryValue = inventory.reduce((acc, item) => acc + (item.price * item.quantity), 0);
        
        const totalPaymentsIn = jobOrders.flatMap(jo => jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const totalPaymentsOut = requests.flatMap(req => req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const cashBalance = totalPaymentsIn - totalPaymentsOut;

        const currentAssets = cashBalance + accountsReceivable + inventoryValue;
        
        // Liabilities
        const accountsPayable = requests.reduce((acc, req) => {
            const totalPaid = (req.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
            return acc + (req.totalCost - totalPaid);
        }, 0);

        const totalLiabilities = accountsPayable;

        // Equity
        const retainedEarnings = operatingProfit; // Simplified for this context
        const totalEquity = retainedEarnings;
        
        const totalAssets = currentAssets; // Assuming no non-current assets for now
        const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

        // --- Cash Flow Data ---
        const cashFromOperations = cashBalance; // Simplified
        const cashFromInvesting = 0; // Not tracked
        const cashFromFinancing = 0; // Not tracked
        const netCashFlow = cashFromOperations + cashFromInvesting + cashFromFinancing;

        return {
            totalRevenue,
            costOfSales,
            grossProfit,
            operatingExpenses,
            operatingProfit,
            accountsReceivable,
            inventoryValue,
            cashBalance,
            totalAssets,
            accountsPayable,
            totalLiabilities,
            retainedEarnings,
            totalEquity,
            totalLiabilitiesAndEquity,
            cashFromOperations,
            netCashFlow,
        };
    }, [jobOrders, requests, inventory]);
    
    const currencyFormatter = (amount: number) => {
        try {
            return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).format(amount);
        } catch (e) {
            return `${currency}${amount.toFixed(2)}`;
        }
    };


    return (
        <div className="space-y-8">
            <PageHeader title="Financial Statements" description="Prepare financial statements based on your sales and purchase records." />
            
            <Tabs defaultValue="income-statement">
                <TabsList className="mb-4 grid w-full grid-cols-3">
                    <TabsTrigger value="income-statement">Income Statement</TabsTrigger>
                    <TabsTrigger value="balance-sheet">Statement of Financial Position</TabsTrigger>
                    <TabsTrigger value="cash-flow">Cash Flow Statement</TabsTrigger>
                </TabsList>
                
                <TabsContent value="income-statement">
                    <Card>
                        <CardHeader>
                            <CardTitle>Income Statement (Profit or Loss)</CardTitle>
                            <CardDescription>For the period ending {format(new Date(), "MMMM dd, yyyy")}</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <Table>
                                <TableBody>
                                    <TableRow>
                                        <TableCell className="font-semibold">Revenue</TableCell>
                                        <TableCell></TableCell>
                                        <TableCell className="text-right">{currencyFormatter(financialSummary.totalRevenue)}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell className="pl-8">Cost of Sales</TableCell>
                                        <TableCell className="text-right">({currencyFormatter(financialSummary.costOfSales)})</TableCell>
                                        <TableCell></TableCell>
                                    </TableRow>
                                    <TableRow className="font-bold border-t">
                                        <TableCell>Gross Profit</TableCell>
                                        <TableCell></TableCell>
                                        <TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.grossProfit)}</TableCell>
                                    </TableRow>
                                     <TableRow>
                                        <TableCell className="font-semibold pt-4">Operating Expenses</TableCell>
                                        <TableCell></TableCell>
                                        <TableCell></TableCell>
                                    </TableRow>
                                     <TableRow>
                                        <TableCell className="pl-8">General & Administrative</TableCell>
                                        <TableCell className="text-right">({currencyFormatter(financialSummary.operatingExpenses)})</TableCell>
                                        <TableCell></TableCell>
                                    </TableRow>
                                     <TableRow className="font-bold border-t">
                                        <TableCell>Operating Profit</TableCell>
                                        <TableCell></TableCell>
                                        <TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.operatingProfit)}</TableCell>
                                    </TableRow>
                                     <TableRow className="font-bold">
                                        <TableCell>Net Profit</TableCell>
                                        <TableCell></TableCell>
                                        <TableCell className="text-right">{currencyFormatter(financialSummary.operatingProfit)}</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="balance-sheet">
                     <Card>
                        <CardHeader>
                            <CardTitle>Statement of Financial Position (Balance Sheet)</CardTitle>
                            <CardDescription>As at {format(new Date(), "MMMM dd, yyyy")}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableBody>
                                    <TableRow className="bg-muted/50 font-bold"><TableCell colSpan={2}>ASSETS</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold pl-8">Current Assets</TableCell><TableCell></TableCell></TableRow>
                                    <TableRow><TableCell className="pl-12">Cash and Bank</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                    <TableRow><TableCell className="pl-12">Accounts Receivable</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow>
                                    <TableRow><TableCell className="pl-12">Inventory</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow>
                                    <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Assets</TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalAssets)}</TableCell></TableRow>
                                    <TableRow className="font-bold"><TableCell>Total Assets</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalAssets)}</TableCell></TableRow>
                                    
                                    <TableRow className="bg-muted/50 font-bold mt-4"><TableCell colSpan={2}>LIABILITIES AND EQUITY</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold pl-8">Liabilities</TableCell><TableCell></TableCell></TableRow>
                                    <TableRow><TableCell className="pl-12">Accounts Payable</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow>
                                    <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Liabilities</TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilities)}</TableCell></TableRow>
                                    
                                    <TableRow><TableCell className="font-semibold pl-8 pt-4">Equity</TableCell><TableCell></TableCell></TableRow>
                                    <TableRow><TableCell className="pl-12">Retained Earnings</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.retainedEarnings)}</TableCell></TableRow>
                                    <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Equity</TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalEquity)}</TableCell></TableRow>

                                    <TableRow className="font-bold"><TableCell>Total Liabilities and Equity</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalLiabilitiesAndEquity)}</TableCell></TableRow>

                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="cash-flow">
                     <Card>
                        <CardHeader>
                            <CardTitle>Cash Flow Statement</CardTitle>
                            <CardDescription>For the period ending {format(new Date(), "MMMM dd, yyyy")}</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <Table>
                                <TableBody>
                                    <TableRow><TableCell className="font-semibold">Cash flow from operating activities</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashFromOperations)}</TableCell></TableRow>
                                    <TableRow><TableCell className="pl-8">Net Profit</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.operatingProfit)}</TableCell></TableRow>
                                    <TableRow className="border-t"><TableCell className="font-semibold">Net cash provided by operating activities</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.cashFromOperations)}</TableCell></TableRow>
                                    
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from investing activities</TableCell><TableCell className="text-right">0.00</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from financing activities</TableCell><TableCell className="text-right">0.00</TableCell></TableRow>

                                    <TableRow className="border-t"><TableCell className="font-semibold">Net increase in cash</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.netCashFlow)}</TableCell></TableRow>
                                    <TableRow><TableCell className="">Cash at beginning of period</TableCell><TableCell className="text-right">0.00</TableCell></TableRow>
                                    <TableRow className="font-bold border-t-2 border-b-2 border-black"><TableCell>Cash at end of period</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
