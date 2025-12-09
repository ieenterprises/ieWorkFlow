"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { format, startOfYear, endOfYear, isWithinInterval } from "date-fns";
import { DateRange } from "react-day-picker";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export default function AccountingPage() {
    const { jobOrders, requests, inventory, currency } = useSettings();
    const [date, setDate] = useState<DateRange | undefined>({
        from: startOfYear(new Date()),
        to: endOfYear(new Date()),
    });

    const financialSummary = useMemo(() => {
        if (!date?.from) {
            // Return zeroed-out summary if no date range is selected
            return { totalRevenue: 0, costOfSales: 0, grossProfit: 0, operatingExpenses: 0, operatingProfit: 0, accountsReceivable: 0, inventoryValue: 0, cashBalance: 0, totalAssets: 0, accountsPayable: 0, totalLiabilities: 0, retainedEarnings: 0, totalEquity: 0, totalLiabilitiesAndEquity: 0, cashFromOperations: 0, netCashFlow: 0 };
        }
        
        const fromDate = date.from;
        const toDate = date.to ? date.to : date.from;
        // Ensure the 'to' date includes the entire day
        const endOfToDate = new Date(toDate.setHours(23, 59, 59, 999));

        const filteredJobOrders = jobOrders.filter(jo => isWithinInterval(new Date(jo.date), { start: fromDate, end: endOfToDate }));
        const filteredRequests = requests.filter(req => isWithinInterval(new Date(req.date), { start: fromDate, end: endOfToDate }));

        // --- Income Statement Data ---
        const totalRevenue = filteredJobOrders.reduce((acc, jo) => acc + (jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0)), 0);
        
        const costOfSales = filteredRequests
            .filter(req => req.jobOrderId && req.jobOrderId !== 'FOR_STOCK' && req.jobOrderId !== 'GENERAL_EXPENSE')
            .reduce((acc, req) => acc + req.totalCost, 0);

        const grossProfit = totalRevenue - costOfSales;

        const operatingExpenses = filteredRequests
            .filter(req => req.jobOrderId === 'GENERAL_EXPENSE')
            .reduce((acc, req) => acc + req.totalCost, 0);
        
        const operatingProfit = grossProfit - operatingExpenses;

        // --- Balance Sheet Data ---
        // These calculations should ideally consider all records up to the end date, not just within the range
        // For simplicity in this implementation, we will calculate based on all historical data available.
        const allJobOrders = jobOrders; // Use all job orders for balance sheet items
        const allRequests = requests;   // Use all requests for balance sheet items

        const accountsReceivable = allJobOrders.reduce((acc, jo) => {
            const totalBilled = jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0);
            const totalPaid = (jo.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
            return acc + (totalBilled - totalPaid);
        }, 0);

        const inventoryValue = inventory.reduce((acc, item) => acc + (item.price * item.quantity), 0);
        
        const totalPaymentsIn = allJobOrders.flatMap(jo => jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const totalPaymentsOut = allRequests.flatMap(req => req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const cashBalance = totalPaymentsIn - totalPaymentsOut;

        const currentAssets = cashBalance + accountsReceivable + inventoryValue;
        
        // Liabilities
        const accountsPayable = allRequests.reduce((acc, req) => {
            const totalPaid = (req.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
            return acc + (req.totalCost - totalPaid);
        }, 0);

        const totalLiabilities = accountsPayable;

        // Equity
        const retainedEarnings = operatingProfit; // Simplified for this context: it's the profit from the selected period
        const totalEquity = retainedEarnings;
        
        const totalAssets = currentAssets; // Assuming no non-current assets for now
        const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

        // --- Cash Flow Data (for the selected period) ---
        const cashFromOperations = filteredJobOrders.flatMap(jo => jo.payments || []).reduce((acc, p) => acc + p.amount, 0) - filteredRequests.flatMap(req => req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const netCashFlow = cashFromOperations;

        return {
            totalRevenue, costOfSales, grossProfit, operatingExpenses, operatingProfit,
            accountsReceivable, inventoryValue, cashBalance, totalAssets,
            accountsPayable, totalLiabilities, retainedEarnings, totalEquity,
            totalLiabilitiesAndEquity, cashFromOperations, netCashFlow,
        };
    }, [jobOrders, requests, inventory, date]);
    
    const currencyFormatter = (amount: number) => {
        try {
            return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).format(amount);
        } catch (e) {
            return `${currency}${amount.toFixed(2)}`;
        }
    };

    const displayDate = date?.to ? `${format(date.from!, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : date?.from ? format(date.from, "LLL dd, y") : format(new Date(), "MMMM dd, yyyy");

    return (
        <div className="space-y-8">
            <PageHeader title="Financial Statements" description="Prepare financial statements based on your sales and purchase records." />
            
            <div className="flex items-center gap-4">
                <Label>Select Period:</Label>
                <Popover>
                    <PopoverTrigger asChild>
                    <Button
                        id="date"
                        variant={"outline"}
                        className={cn(
                            "w-[300px] justify-start text-left font-normal",
                            !date && "text-muted-foreground"
                        )}
                    >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date?.from ? (
                            date.to ? (
                                <>
                                {format(date.from, "LLL dd, y")} -{" "}
                                {format(date.to, "LLL dd, y")}
                                </>
                            ) : (
                                format(date.from, "LLL dd, y")
                            )
                            ) : (
                            <span>Pick a date</span>
                            )}
                    </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                        initialFocus
                        mode="range"
                        defaultMonth={date?.from}
                        selected={date}
                        onSelect={setDate}
                        numberOfMonths={2}
                    />
                    </PopoverContent>
                </Popover>
            </div>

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
                            <CardDescription>For the period {displayDate}</CardDescription>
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
                            <CardDescription>As at {format(date?.to || new Date(), "MMMM dd, yyyy")}</CardDescription>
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
                                    <TableRow><TableCell className="pl-12">Retained Earnings (Profit for Period)</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.retainedEarnings)}</TableCell></TableRow>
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
                            <CardDescription>For the period {displayDate}</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <Table>
                                <TableBody>
                                    <TableRow><TableCell className="font-semibold">Cash flow from operating activities</TableCell><TableCell className="text-right"></TableCell></TableRow>
                                    <TableRow><TableCell className="pl-8">Net Profit for the period</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.operatingProfit)}</TableCell></TableRow>
                                    <TableRow className="border-t"><TableCell className="font-semibold">Net cash provided by operating activities</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.cashFromOperations)}</TableCell></TableRow>
                                    
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from investing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from financing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>

                                    <TableRow className="border-t"><TableCell className="font-semibold">Net increase in cash for the period</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.netCashFlow)}</TableCell></TableRow>
                                    <TableRow><TableCell className="">Cash at beginning of period</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance - financialSummary.netCashFlow)}</TableCell></TableRow>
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
    