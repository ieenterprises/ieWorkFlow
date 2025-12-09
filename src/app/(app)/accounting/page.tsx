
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
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ExpenseCategory } from "@/lib/types";


export default function AccountingPage() {
    const { jobOrders, requests, inventory, currency, expenseCategories } = useSettings();
    const [date, setDate] = useState<DateRange | undefined>({
        from: startOfYear(new Date()),
        to: endOfYear(new Date()),
    });
    
    const [bankBalance, setBankBalance] = useState(0);
    const [nonCurrentAssets, setNonCurrentAssets] = useState(0);
    const [otherLiabilities, setOtherLiabilities] = useState(0);
    const [ownersCapital, setOwnersCapital] = useState(0);
    const [drawings, setDrawings] = useState(0);

    const { 
        financialSummary, 
        revenueData, 
        costOfSalesByCategory, 
        operatingExpensesByCategory,
        nonCurrentAssetsByCategory,
        accountsReceivableDetails,
        inventoryDetails,
        accountsPayableDetails
    } = useMemo(() => {
        const fromDate = date?.from || startOfYear(new Date());
        const toDate = date?.to ? date.to : endOfYear(new Date());
        const endOfToDate = new Date(new Date(toDate).setHours(23, 59, 59, 999));

        const filteredJobOrders = jobOrders.filter(jo => isWithinInterval(new Date(jo.date), { start: fromDate, end: endOfToDate }));
        
        const approvedRequests = requests.filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status));
        
        const filteredRequests = approvedRequests.filter(req => 
            isWithinInterval(new Date(req.date), { start: fromDate, end: endOfToDate })
        );
        
        const revenueData = filteredJobOrders.map(jo => ({
            date: jo.date,
            description: jo.description,
            customerName: jo.customerName,
            amount: jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0)
        }));

        const costOfSalesData = filteredRequests
            .filter(req => {
                const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
                return category?.type === 'Cost of Sales (for Income Statement)';
            })
            .map(req => ({
                date: req.date,
                description: req.description,
                vendorName: req.vendorName || 'N/A',
                amount: req.totalCost,
                category: req.expenseCategoryName || 'Uncategorized Direct Costs'
            }));

        const costOfSalesByCategory = costOfSalesData.reduce((acc, expense) => {
            const categoryKey = `${expense.category} (${expense.description})`;
            if (!acc[categoryKey]) {
                acc[categoryKey] = { total: 0, items: [] };
            }
            acc[categoryKey].total += expense.amount;
            acc[categoryKey].items.push(expense);
            return acc;
        }, {} as Record<string, { total: number, items: typeof costOfSalesData }>);

        const operatingExpensesData = filteredRequests
            .filter(req => {
                 const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
                 return category?.type === 'Operating Expense (for Income Statement)';
            })
            .map(req => ({
                date: req.date,
                description: req.description,
                vendorName: req.vendorName || 'N/A',
                amount: req.totalCost,
                category: req.expenseCategoryName || 'Uncategorized Operating'
            }));

        const operatingExpensesByCategory = operatingExpensesData.reduce((acc, expense) => {
            const categoryKey = `${expense.category} (${expense.description})`;
            if (!acc[categoryKey]) {
                acc[categoryKey] = { total: 0, items: [] };
            }
            acc[categoryKey].total += expense.amount;
            acc[categoryKey].items.push(expense);
            return acc;
        }, {} as Record<string, { total: number, items: typeof operatingExpensesData }>);
        
        const depreciationData = approvedRequests
            .filter(req => {
                const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
                return category?.type === 'Non-Current Asset (for Balance Sheet)';
            })
            .flatMap(req => 
                (req.depreciationEntries || [])
                    .filter(entry => isWithinInterval(new Date(entry.date), { start: fromDate, end: endOfToDate }))
                    .map(entry => ({
                        description: req.description,
                        amount: entry.amount
                    }))
            );
        
        let totalDepreciation = 0;
        depreciationData.forEach(dep => {
            const categoryName = `Depreciation (${dep.description})`;
            if (!operatingExpensesByCategory[categoryName]) {
                operatingExpensesByCategory[categoryName] = { total: 0, items: [] };
            }
            operatingExpensesByCategory[categoryName].total += dep.amount;
            totalDepreciation += dep.amount;
        });
            
        const totalRevenue = revenueData.reduce((acc, item) => acc + item.amount, 0);
        const costOfSales = costOfSalesData.reduce((acc, item) => acc + item.amount, 0);
        const grossProfit = totalRevenue - costOfSales;
        const operatingExpenses = operatingExpensesData.reduce((acc, item) => acc + item.amount, 0) + totalDepreciation;
        const operatingProfit = grossProfit - operatingExpenses;

        // Balance Sheet Calculations (using all-time data for balances)
        const allJobOrders = jobOrders; 
        const allRequests = requests.filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status));
        
        const allTimeCashIn = allJobOrders.flatMap(jo => jo.payments || []).filter(p => p.method === 'Cash').reduce((acc, p) => acc + p.amount, 0);
        const allTimeCashOut = allRequests.flatMap(req => req.payments || []).filter(p => p.method === 'Cash').reduce((acc, p) => acc + p.amount, 0);
        const cashAtHand = allTimeCashIn - allTimeCashOut;
        const cashAndBank = cashAtHand + bankBalance;

        const capexData = allRequests
            .filter(req => {
                const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
                return category?.type === 'Non-Current Asset (for Balance Sheet)';
            })
            .map(req => {
                const accumulatedDepreciation = (req.depreciationEntries || []).reduce((acc, entry) => acc + entry.amount, 0);
                return {
                    cost: req.totalCost,
                    netBookValue: req.totalCost - accumulatedDepreciation,
                    category: req.expenseCategoryName || 'Uncategorized Assets',
                    description: req.description,
                };
            });
            
        const nonCurrentAssetsByCategory = capexData.reduce((acc, asset) => {
            const key = `${asset.category} (${asset.description})`;
            if (!acc[key]) {
                acc[key] = 0;
            }
            acc[key] += asset.netBookValue;
            return acc;
        }, {} as Record<string, number>);

        const capexNBV = capexData.reduce((acc, req) => acc + req.netBookValue, 0);
        const totalNonCurrentAssets = nonCurrentAssets + capexNBV;

        const accountsReceivableDetails = allJobOrders.map(jo => {
            const totalBilled = jo.finalCost || jo.items.reduce((itemAcc, item) => itemAcc + (item.price || 0) * item.quantity, 0);
            const totalPaid = (jo.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
            return {
                id: jo.id,
                date: jo.date,
                jobOrderNumber: jo.jobOrderNumber,
                customerName: jo.customerName,
                totalBilled,
                totalPaid,
                balanceDue: totalBilled - totalPaid,
            }
        }).filter(item => item.balanceDue > 0);
        const accountsReceivable = accountsReceivableDetails.reduce((acc, item) => acc + item.balanceDue, 0);


        const inventoryDetails = inventory.map(item => ({
            ...item,
            totalValue: item.price * item.quantity
        }));
        const inventoryValue = inventoryDetails.reduce((acc, item) => acc + item.totalValue, 0);
        
        const currentAssets = cashAndBank + accountsReceivable + inventoryValue;
        const totalAssets = currentAssets + totalNonCurrentAssets;
        
        const accountsPayableDetails = allRequests.map(req => {
             const totalPaid = (req.payments || []).reduce((pAcc, p) => pAcc + p.amount, 0);
             return {
                 id: req.id,
                 date: req.date,
                 vendorName: req.vendorName || 'N/A',
                 description: req.description,
                 totalCost: req.totalCost,
                 totalPaid,
                 balanceDue: req.totalCost - totalPaid,
             }
        }).filter(item => item.balanceDue > 0);
        const accountsPayable = accountsPayableDetails.reduce((acc, item) => acc + item.balanceDue, 0);
        const currentLiabilities = accountsPayable;

        const totalLiabilities = currentLiabilities + otherLiabilities;
        
        const retainedEarnings = operatingProfit;
        const totalEquity = ownersCapital + retainedEarnings - drawings;
        
        const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

        // Cash flow statement calculation
        const periodCashIn = filteredJobOrders.flatMap(jo => jo.payments || []).filter(p => isWithinInterval(new Date(p.date), { start: fromDate, end: endOfToDate })).reduce((acc, p) => acc + p.amount, 0);
        const periodCashOut = filteredRequests.flatMap(req => req.payments || []).filter(p => isWithinInterval(new Date(p.date), { start: fromDate, end: endOfToDate })).reduce((acc, p) => acc + p.amount, 0);
        const cashFromOperations = periodCashIn - periodCashOut;

        const openingCashAndBank = cashAndBank - cashFromOperations;
        
        const financialSummary = {
            totalRevenue, costOfSales, grossProfit, operatingExpenses, operatingProfit,
            accountsReceivable, inventoryValue, cashBalance: cashAndBank, nonCurrentAssets: totalNonCurrentAssets, totalAssets,
            accountsPayable, otherLiabilities, totalLiabilities, 
            ownersCapital, drawings, retainedEarnings, totalEquity,
            totalLiabilitiesAndEquity, 
            cashFromOperations,
            openingCashBalance: openingCashAndBank
        };

        return { financialSummary, revenueData, costOfSalesByCategory, operatingExpensesByCategory, nonCurrentAssetsByCategory, accountsReceivableDetails, inventoryDetails, accountsPayableDetails };

    }, [jobOrders, requests, inventory, date, nonCurrentAssets, otherLiabilities, ownersCapital, drawings, expenseCategories, bankBalance]);
    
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
            
            <div className="grid md:grid-cols-2 gap-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Reporting Period</CardTitle>
                        <CardDescription>Select the period for your financial statements.</CardDescription>
                    </CardHeader>
                     <CardContent>
                        <Popover>
                            <PopoverTrigger asChild>
                            <Button
                                id="date"
                                variant={"outline"}
                                className={cn(
                                    "w-full justify-start text-left font-normal",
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
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader>
                        <Accordion type="single" collapsible>
                            <AccordionItem value="item-1">
                                <AccordionTrigger>
                                    <span className="text-lg font-semibold">Balance Sheet Adjustments</span>
                                </AccordionTrigger>
                                <AccordionContent className="pt-4">
                                     <div className="space-y-4">
                                        <div className="grid grid-cols-2 gap-4">
                                             <div className="space-y-2">
                                                <Label htmlFor="cash-bank">Cash or Funds in Bank</Label>
                                                <Input id="cash-bank" type="number" value={bankBalance} onChange={(e) => setBankBalance(parseFloat(e.target.value) || 0)} placeholder="e.g., 50000" />
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="non-current-assets">Non-Current Assets (Manual)</Label>
                                                <Input id="non-current-assets" type="number" value={nonCurrentAssets} onChange={(e) => setNonCurrentAssets(parseFloat(e.target.value) || 0)} placeholder="e.g., Vehicles, Equipment" />
                                            </div>
                                        </div>
                                         <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="other-liabilities">Other Liabilities</Label>
                                                <Input id="other-liabilities" type="number" value={otherLiabilities} onChange={(e) => setOtherLiabilities(parseFloat(e.target.value) || 0)} placeholder="e.g., Loans, Taxes Payable"/>
                                            </div>
                                            <div className="space-y-2">
                                                <Label htmlFor="owners-capital">Owner's Capital</Label>
                                                <Input id="owners-capital" type="number" value={ownersCapital} onChange={(e) => setOwnersCapital(parseFloat(e.target.value) || 0)} placeholder="e.g., Opening capital"/>
                                            </div>
                                        </div>
                                         <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2">
                                                <Label htmlFor="drawings">Drawings</Label>
                                                <Input id="drawings" type="number" value={drawings} onChange={(e) => setDrawings(parseFloat(e.target.value) || 0)} placeholder="e.g., Owner withdrawals"/>
                                            </div>
                                        </div>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        </Accordion>
                    </CardHeader>
                </Card>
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
                            <Tabs defaultValue="summary">
                                <TabsList className="mb-4">
                                    <TabsTrigger value="summary">Summary</TabsTrigger>
                                    <TabsTrigger value="details">Details</TabsTrigger>
                                </TabsList>
                                <TabsContent value="summary">
                                     <Table>
                                        <TableBody>
                                            <TableRow>
                                                <TableCell className="font-semibold">Revenue</TableCell>
                                                <TableCell></TableCell>
                                                <TableCell className="text-right">{currencyFormatter(financialSummary.totalRevenue)}</TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell className="font-semibold pt-4">Cost of Sales</TableCell>
                                                <TableCell></TableCell>
                                                <TableCell></TableCell>
                                            </TableRow>
                                            {Object.entries(costOfSalesByCategory).map(([category, { total }]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-8">{category}</TableCell>
                                                    <TableCell className="text-right">({currencyFormatter(total)})</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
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
                                            {Object.entries(operatingExpensesByCategory).map(([category, { total }]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-8">{category}</TableCell>
                                                    <TableCell className="text-right">({currencyFormatter(total)})</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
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
                                </TabsContent>
                                <TabsContent value="details" className="space-y-6">
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Revenue Details</h3>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {revenueData.map((item, index) => <TableRow key={index}><TableCell>{format(new Date(item.date), "PPP")}</TableCell><TableCell>{item.customerName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}
                                            </TableBody>
                                            <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Revenue</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.totalRevenue)}</TableCell></TableRow></TableFooter>
                                        </Table>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Cost of Sales Details</h3>
                                        {Object.entries(costOfSalesByCategory).map(([category, { items, total }]) => (
                                            <div key={category} className="mb-6">
                                                <h4 className="text-md font-semibold mb-2">{category}</h4>
                                                <Table>
                                                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                                                    <TableBody>
                                                        {items.map((item, index) => <TableRow key={index}><TableCell>{format(new Date(item.date), "PPP")}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}
                                                    </TableBody>
                                                    <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total for {category}</TableCell><TableCell className="text-right font-bold">{currencyFormatter(total)}</TableCell></TableRow></TableFooter>
                                                </Table>
                                            </div>
                                        ))}
                                         <div className="font-bold text-right pt-4 border-t-2">
                                            Total Cost of Sales: {currencyFormatter(financialSummary.costOfSales)}
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Operating Expenses Details</h3>
                                        {Object.entries(operatingExpensesByCategory).map(([category, { items, total }]) => (
                                            <div key={category} className="mb-6">
                                                <h4 className="text-md font-semibold mb-2">{category}</h4>
                                                <Table>
                                                    <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader>
                                                    <TableBody>
                                                        {items.map((item, index) => <TableRow key={index}><TableCell>{format(new Date(item.date), "PPP")}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}
                                                    </TableBody>
                                                    <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total for {category}</TableCell><TableCell className="text-right font-bold">{currencyFormatter(total)}</TableCell></TableRow></TableFooter>
                                                </Table>
                                            </div>
                                        ))}
                                        <div className="font-bold text-right pt-4 border-t-2">
                                            Total Operating Expenses: {currencyFormatter(financialSummary.operatingExpenses)}
                                        </div>
                                    </div>
                                </TabsContent>
                            </Tabs>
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
                            <Tabs defaultValue="summary">
                                <TabsList className="mb-4">
                                    <TabsTrigger value="summary">Summary</TabsTrigger>
                                    <TabsTrigger value="details">Details</TabsTrigger>
                                </TabsList>
                                <TabsContent value="summary">
                                    <Table>
                                        <TableBody>
                                            <TableRow className="bg-muted/50 font-bold"><TableCell colSpan={2}>ASSETS</TableCell></TableRow>
                                            <TableRow><TableCell className="font-semibold pl-8">Current Assets</TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Cash and Bank</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Accounts Receivable</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Inventory</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Assets</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance + financialSummary.accountsReceivable + financialSummary.inventoryValue)}</TableCell></TableRow>
                                            
                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Non-Current Assets</TableCell><TableCell></TableCell></TableRow>
                                            {Object.entries(nonCurrentAssetsByCategory).map(([category, total]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-12">{category}</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(total)}</TableCell>
                                                </TableRow>
                                            ))}
                                            {nonCurrentAssets > 0 && (
                                                <TableRow>
                                                    <TableCell className="pl-12">Manually Added Assets</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(nonCurrentAssets)}</TableCell>
                                                </TableRow>
                                            )}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Non-Current Assets</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.nonCurrentAssets)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Assets</TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalAssets)}</TableCell></TableRow>
                                            
                                            <TableRow className="bg-muted/50 font-bold mt-4"><TableCell colSpan={2}>LIABILITIES AND EQUITY</TableCell></TableRow>
                                            <TableRow><TableCell className="font-semibold pl-8">Liabilities</TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Accounts Payable</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Other Liabilities</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.otherLiabilities)}</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Liabilities</TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilities)}</TableCell></TableRow>
                                            
                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Equity</TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Owner's Capital</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.ownersCapital)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Retained Earnings (Profit for Period)</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.retainedEarnings)}</TableCell></TableRow>
                                             <TableRow><TableCell className="pl-12">Drawings</TableCell><TableCell className="text-right">({currencyFormatter(financialSummary.drawings)})</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Equity</TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalEquity)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Liabilities and Equity</TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilitiesAndEquity)}</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                </TabsContent>
                                <TabsContent value="details" className="space-y-6">
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Accounts Receivable Details</h3>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Job Order #</TableHead><TableHead className="text-right">Balance Due</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {accountsReceivableDetails.map(item => <TableRow key={item.id}><TableCell>{format(new Date(item.date), "PPP")}</TableCell><TableCell>{item.customerName}</TableCell><TableCell>{item.jobOrderNumber}</TableCell><TableCell className="text-right">{currencyFormatter(item.balanceDue)}</TableCell></TableRow>)}
                                            </TableBody>
                                            <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Accounts Receivable</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow></TableFooter>
                                        </Table>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Inventory Details</h3>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Item Name</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit Price</TableHead><TableHead className="text-right">Total Value</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {inventoryDetails.map(item => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{currencyFormatter(item.price)}</TableCell><TableCell className="text-right">{currencyFormatter(item.totalValue)}</TableCell></TableRow>)}
                                            </TableBody>
                                            <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Inventory Value</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow></TableFooter>
                                        </Table>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Accounts Payable Details</h3>
                                        <Table>
                                            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Balance Due</TableHead></TableRow></TableHeader>
                                            <TableBody>
                                                {accountsPayableDetails.map(item => <TableRow key={item.id}><TableCell>{format(new Date(item.date), "PPP")}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.balanceDue)}</TableCell></TableRow>)}
                                            </TableBody>
                                            <TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Accounts Payable</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow></TableFooter>
                                        </Table>
                                    </div>
                                </TabsContent>
                            </Tabs>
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
                                    <TableRow><TableCell className="pl-8">Net cash provided by operating activities</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.cashFromOperations)}</TableCell></TableRow>
                                    
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from investing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold pt-4">Cash flow from financing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>

                                    <TableRow className="border-t"><TableCell className="font-semibold">Net increase in cash for the period</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(financialSummary.cashFromOperations)}</TableCell></TableRow>
                                    <TableRow><TableCell className="">Cash at beginning of period</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.openingCashBalance)}</TableCell></TableRow>
                                    <TableRow className="font-bold border-t-2 border-b-2 border-black"><TableCell>Cash at end of period</TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );

    

