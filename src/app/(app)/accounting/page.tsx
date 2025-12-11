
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
import { Calendar as CalendarIcon, PlusCircle, Trash2, Edit } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";

type ManualAdjustment = {
    id: string;
    description: string;
    amount: number;
};

type AdjustmentCategory = 
    | 'cash' 
    | 'assets' 
    | 'capital' 
    | 'drawings' 
    | 'operating' 
    | 'costOfSales'
    // Current Liabilities
    | 'accruedExpenses'
    | 'taxPayable'
    | 'shortTermLoans'
    // Non-Current Liabilities
    | 'longTermLoans'
    | 'leaseLiabilities'
    | 'deferredTaxes';

export default function AccountingPage() {
    const { jobOrders, requests, inventory, currency, expenseCategories } = useSettings();
    const [date, setDate] = useState<DateRange | undefined>({
        from: startOfYear(new Date()),
        to: endOfYear(new Date()),
    });
    
    // State for manual adjustments
    const [manualCash, setManualCash] = useState<ManualAdjustment[]>([]);
    const [manualAssets, setManualAssets] = useState<ManualAdjustment[]>([]);
    const [manualCapital, setManualCapital] = useState<ManualAdjustment[]>([]);
    const [manualDrawings, setManualDrawings] = useState<ManualAdjustment[]>([]);
    const [manualOperatingExpenses, setManualOperatingExpenses] = useState<ManualAdjustment[]>([]);
    const [manualCostOfSales, setManualCostOfSales] = useState<ManualAdjustment[]>([]);
    
    // New Liability States
    const [manualAccruedExpenses, setManualAccruedExpenses] = useState<ManualAdjustment[]>([]);
    const [manualTaxPayable, setManualTaxPayable] = useState<ManualAdjustment[]>([]);
    const [manualShortTermLoans, setManualShortTermLoans] = useState<ManualAdjustment[]>([]);
    const [manualLongTermLoans, setManualLongTermLoans] = useState<ManualAdjustment[]>([]);
    const [manualLeaseLiabilities, setManualLeaseLiabilities] = useState<ManualAdjustment[]>([]);
    const [manualDeferredTaxes, setManualDeferredTaxes] = useState<ManualAdjustment[]>([]);


    // Dialog state
    const [isAdjustmentDialogOpen, setIsAdjustmentDialogOpen] = useState(false);
    const [editingAdjustment, setEditingAdjustment] = useState<Partial<ManualAdjustment> | null>(null);
    const [editingCategory, setEditingCategory] = useState<AdjustmentCategory | null>(null);


    const handleOpenAdjustmentDialog = (category: AdjustmentCategory, item: ManualAdjustment | null) => {
        setEditingCategory(category);
        setEditingAdjustment(item ? { ...item } : { id: `manual_${Date.now()}`, description: '', amount: 0 });
        setIsAdjustmentDialogOpen(true);
    };

    const handleSaveAdjustment = () => {
        if (!editingAdjustment || !editingCategory) return;
        
        const setters: Record<AdjustmentCategory, React.Dispatch<React.SetStateAction<ManualAdjustment[]>>> = {
            cash: setManualCash,
            assets: setManualAssets,
            capital: setManualCapital,
            drawings: setManualDrawings,
            operating: setManualOperatingExpenses,
            costOfSales: setManualCostOfSales,
            accruedExpenses: setManualAccruedExpenses,
            taxPayable: setManualTaxPayable,
            shortTermLoans: setManualShortTermLoans,
            longTermLoans: setManualLongTermLoans,
            leaseLiabilities: setManualLeaseLiabilities,
            deferredTaxes: setManualDeferredTaxes,
        };

        const setter = setters[editingCategory];
        setter(prev => {
            const existingIndex = prev.findIndex(i => i.id === editingAdjustment.id);
            if (existingIndex > -1) {
                const updated = [...prev];
                updated[existingIndex] = editingAdjustment as ManualAdjustment;
                return updated;
            }
            return [...prev, editingAdjustment as ManualAdjustment];
        });
        
        setIsAdjustmentDialogOpen(false);
    };

    const handleDeleteAdjustment = (category: AdjustmentCategory, id: string) => {
         const setters: Record<AdjustmentCategory, React.Dispatch<React.SetStateAction<ManualAdjustment[]>>> = {
            cash: setManualCash,
            assets: setManualAssets,
            capital: setManualCapital,
            drawings: setManualDrawings,
            operating: setManualOperatingExpenses,
            costOfSales: setManualCostOfSales,
            accruedExpenses: setManualAccruedExpenses,
            taxPayable: setManualTaxPayable,
            shortTermLoans: setManualShortTermLoans,
            longTermLoans: setManualLongTermLoans,
            leaseLiabilities: setManualLeaseLiabilities,
            deferredTaxes: setManualDeferredTaxes,
        };
        const setter = setters[category];
        setter(prev => prev.filter(i => i.id !== id));
    };

    const totalManualCash = useMemo(() => manualCash.reduce((sum, item) => sum + item.amount, 0), [manualCash]);
    const totalManualAssets = useMemo(() => manualAssets.reduce((sum, item) => sum + item.amount, 0), [manualAssets]);
    const totalManualCapital = useMemo(() => manualCapital.reduce((sum, item) => sum + item.amount, 0), [manualCapital]);
    const totalManualDrawings = useMemo(() => manualDrawings.reduce((sum, item) => sum + item.amount, 0), [manualDrawings]);
    const totalManualOperatingExpenses = useMemo(() => manualOperatingExpenses.reduce((sum, item) => sum + item.amount, 0), [manualOperatingExpenses]);
    const totalManualCostOfSales = useMemo(() => manualCostOfSales.reduce((sum, item) => sum + item.amount, 0), [manualCostOfSales]);
    
    const totalManualAccruedExpenses = useMemo(() => manualAccruedExpenses.reduce((sum, item) => sum + item.amount, 0), [manualAccruedExpenses]);
    const totalManualTaxPayable = useMemo(() => manualTaxPayable.reduce((sum, item) => sum + item.amount, 0), [manualTaxPayable]);
    const totalManualShortTermLoans = useMemo(() => manualShortTermLoans.reduce((sum, item) => sum + item.amount, 0), [manualShortTermLoans]);
    const totalManualLongTermLoans = useMemo(() => manualLongTermLoans.reduce((sum, item) => sum + item.amount, 0), [manualLongTermLoans]);
    const totalManualLeaseLiabilities = useMemo(() => manualLeaseLiabilities.reduce((sum, item) => sum + item.amount, 0), [manualLeaseLiabilities]);
    const totalManualDeferredTaxes = useMemo(() => manualDeferredTaxes.reduce((sum, item) => sum + item.amount, 0), [manualDeferredTaxes]);


    const { 
        financialSummary, 
        revenueData, 
        costOfSalesByCategory, 
        operatingExpensesByCategory,
        nonCurrentAssetsByCategory,
        accountsReceivableDetails,
        inventoryDetails,
        accountsPayableDetails,
        cashFlowData,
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
        
        manualCostOfSales.forEach(expense => {
            const categoryKey = `${expense.description}`;
            if (!costOfSalesByCategory[categoryKey]) {
                costOfSalesByCategory[categoryKey] = { total: 0, items: [] };
            }
            costOfSalesByCategory[categoryKey].total += expense.amount;
        });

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
        
        // Add manual operating expenses to the category list
        manualOperatingExpenses.forEach(expense => {
            const categoryKey = `${expense.description}`;
            if (!operatingExpensesByCategory[categoryKey]) {
                operatingExpensesByCategory[categoryKey] = { total: 0, items: [] };
            }
            operatingExpensesByCategory[categoryKey].total += expense.amount;
        });
        
        const depreciationData = approvedRequests
            .filter(req => {
                const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
                return category?.type === 'Non-Current Asset (for Balance Sheet)';
            })
            .flatMap(req => 
                (req.depreciationEntries || [])
                    .filter(entry => isWithinInterval(new Date(entry.date), { start: fromDate, end: endOfToDate }))
                    .map(entry => ({
                        description: `Depreciation on ${req.description}`,
                        amount: entry.amount,
                        vendorName: 'N/A', // Placeholder for details table
                        date: entry.date,
                    }))
            );
        
        const depreciationByCategory: Record<string, { total: number; items: any[] }> = {};
        depreciationData.forEach(dep => {
            const categoryKey = dep.description;
             if (!depreciationByCategory[categoryKey]) {
                depreciationByCategory[categoryKey] = { total: 0, items: [] };
            }
            depreciationByCategory[categoryKey].total += dep.amount;
            depreciationByCategory[categoryKey].items.push(dep);
        });

        const allOperatingExpenses = { ...operatingExpensesByCategory, ...depreciationByCategory };
        const totalDepreciation = depreciationData.reduce((sum, item) => sum + item.amount, 0);

        const totalRevenue = revenueData.reduce((acc, item) => acc + item.amount, 0);
        const costOfSales = costOfSalesData.reduce((acc, item) => acc + item.amount, 0) + totalManualCostOfSales;
        const grossProfit = totalRevenue - costOfSales;
        const operatingExpenses = operatingExpensesData.reduce((acc, item) => acc + item.amount, 0) + totalDepreciation + totalManualOperatingExpenses;
        const operatingProfit = grossProfit - operatingExpenses;

        // Balance Sheet Calculations (using all-time data for balances)
        const allJobOrders = jobOrders; 
        const allRequests = requests.filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status));
        
        const allTimeCashIn = allJobOrders.flatMap(jo => jo.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const allTimeCashOutFromRequests = allRequests.flatMap(req => req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const allTimeManualCashOut = manualOperatingExpenses.reduce((s,i)=>s+i.amount,0) + manualCostOfSales.reduce((s,i)=>s+i.amount,0) + manualDrawings.reduce((s,i)=>s+i.amount,0);
        const allTimeManualCashIn = manualCapital.reduce((s,i)=>s+i.amount,0);

        const cashBalance = (allTimeCashIn + allTimeManualCashIn) - (allTimeCashOutFromRequests + allTimeManualCashOut);
        const cashAndBank = cashBalance + totalManualCash;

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
        const totalNonCurrentAssets = totalManualAssets + capexNBV;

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
        
        const manualCurrentLiabilities = totalManualAccruedExpenses + totalManualTaxPayable + totalManualShortTermLoans;
        const currentLiabilities = accountsPayable + manualCurrentLiabilities;
        const manualNonCurrentLiabilities = totalManualLongTermLoans + totalManualLeaseLiabilities + totalManualDeferredTaxes;
        const nonCurrentLiabilities = manualNonCurrentLiabilities;

        const totalLiabilities = currentLiabilities + nonCurrentLiabilities;
        
        const retainedEarnings = operatingProfit;
        const totalEquity = totalManualCapital + retainedEarnings - totalManualDrawings;
        
        const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
        
        // --- Cash Flow Statement Calculation (Direct Method) ---
        const periodPaymentsIn = filteredJobOrders.flatMap(jo => jo.payments || []).filter(p => isWithinInterval(new Date(p.date), { start: fromDate, end: endOfToDate }));
        const cashInflowsByCategory = periodPaymentsIn.reduce((acc, p) => {
            if (!acc[p.method]) {
                acc[p.method] = 0;
            }
            acc[p.method] += p.amount;
            return acc;
        }, {} as Record<string, number>);

        const periodPaymentsOut = filteredRequests.flatMap(req => req.payments || []).filter(p => isWithinInterval(new Date(p.date), { start: fromDate, end: endOfToDate }));
        
        const cashOutflowsCostOfSalesData = periodPaymentsOut
            .filter(p => {
                const request = requests.find(r => r.id === p.requestId);
                const category = expenseCategories.find(c => c.id === request?.expenseCategoryId);
                return category?.type === 'Cost of Sales (for Income Statement)';
            });
            
        const cashOutflowsOperatingData = periodPaymentsOut
            .filter(p => {
                const request = requests.find(r => r.id === p.requestId);
                const category = expenseCategories.find(c => c.id === request?.expenseCategoryId);
                return category?.type === 'Operating Expense (for Income Statement)';
            });

        const cashOutflowsCostOfSales = cashOutflowsCostOfSalesData.reduce((sum, p) => sum + p.amount, 0);
        const cashOutflowsOperating = cashOutflowsOperatingData.reduce((sum, p) => sum + p.amount, 0);
            
        const totalCashIn = Object.values(cashInflowsByCategory).reduce((sum, amount) => sum + amount, 0);
        const totalCashOut = cashOutflowsCostOfSales + cashOutflowsOperating + totalManualOperatingExpenses + totalManualCostOfSales; // Assuming manual entries are cash
        const netCashFromOperations = totalCashIn - totalCashOut;
        
        // Combine cash outflows for detailed view, ensuring no depreciation
        const cashOutflowsForDisplay = {
             ...costOfSalesByCategory,
            ...operatingExpensesByCategory
        };

        const cashFlowData = {
            inflows: cashInflowsByCategory,
            outflows: cashOutflowsForDisplay,
            totalInflows: totalCashIn,
            totalOutflows: totalCashOut,
            netFromOperations: netCashFromOperations,
            openingBalance: cashAndBank - netCashFromOperations,
            closingBalance: cashAndBank,
        };

        const financialSummary = {
            totalRevenue, costOfSales, grossProfit, operatingExpenses, operatingProfit,
            accountsReceivable, inventoryValue, cashBalance: cashAndBank, nonCurrentAssets: totalNonCurrentAssets, totalAssets,
            accountsPayable, 
            totalCurrentLiabilities: currentLiabilities,
            totalNonCurrentLiabilities: nonCurrentLiabilities,
            totalLiabilities, 
            ownersCapital: totalManualCapital, drawings: totalManualDrawings, retainedEarnings, totalEquity,
            totalLiabilitiesAndEquity, 
        };

        return { financialSummary, revenueData, costOfSalesByCategory, operatingExpensesByCategory: allOperatingExpenses, nonCurrentAssetsByCategory, accountsReceivableDetails, inventoryDetails, accountsPayableDetails, cashFlowData };

    }, [jobOrders, requests, inventory, date, manualCash, manualAssets, manualCapital, manualDrawings, manualOperatingExpenses, manualCostOfSales, expenseCategories, manualAccruedExpenses, manualTaxPayable, manualShortTermLoans, manualLongTermLoans, manualLeaseLiabilities, manualDeferredTaxes]);
    
    const currencyFormatter = (amount: number) => {
        try {
            return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).format(amount);
        } catch (e) {
            return `${currency}${amount.toFixed(2)}`;
        }
    };

    const displayDate = date?.to ? `${format(date.from!, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : date?.from ? format(date.from, "LLL dd, y") : format(new Date(), "MMMM dd, yyyy");
    
    const renderAdjustmentCategory = (
        title: string,
        category: AdjustmentCategory,
        items: ManualAdjustment[],
        total: number
    ) => {
        return (
            <div>
                <div className="flex justify-between items-center mb-2">
                    <h4 className="font-semibold">{title}</h4>
                    <Button size="sm" variant="outline" onClick={() => handleOpenAdjustmentDialog(category, null)}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Add
                    </Button>
                </div>
                <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                    {items.length > 0 ? (
                        items.map(item => (
                            <div key={item.id} className="flex items-center justify-between text-sm p-1">
                                <span className="flex-1 truncate pr-2">{item.description}</span>
                                <span className="font-mono w-24 text-right">{currencyFormatter(item.amount)}</span>
                                <div className="flex">
                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenAdjustmentDialog(category, item)}><Edit className="h-4 w-4" /></Button>
                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteAdjustment(category, item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="text-xs text-muted-foreground text-center p-2">No items added.</p>
                    )}
                </div>
                <div className="flex justify-end font-semibold text-sm pr-2 mt-1">Total: {currencyFormatter(total)}</div>
            </div>
        );
    };

    return (
        <div className="space-y-8">
            <PageHeader title="Financial Statements" description="Prepare financial statements based on your sales and purchase records." />
            
            <div className="grid grid-cols-1 gap-6">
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
                                    "w-full max-w-sm justify-start text-left font-normal",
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
                        <Accordion type="single" collapsible className="w-full">
                            <AccordionItem value="item-1">
                                <AccordionTrigger>
                                    <span className="text-lg font-semibold">Balance Sheet Adjustments</span>
                                </AccordionTrigger>
                                <AccordionContent className="pt-4 space-y-4">
                                    {renderAdjustmentCategory("Cash or Funds in Bank", 'cash', manualCash, totalManualCash)}
                                    <Separator />
                                    {renderAdjustmentCategory("Manual Non-Current Assets", 'assets', manualAssets, totalManualAssets)}
                                    <Separator />
                                    <p className="font-bold text-md pt-2">Current Liabilities</p>
                                    {renderAdjustmentCategory("Accrued Expenses", 'accruedExpenses', manualAccruedExpenses, totalManualAccruedExpenses)}
                                    {renderAdjustmentCategory("VAT/WHT/PAYE Payable", 'taxPayable', manualTaxPayable, totalManualTaxPayable)}
                                    {renderAdjustmentCategory("Short-term Loans", 'shortTermLoans', manualShortTermLoans, totalManualShortTermLoans)}
                                    <Separator />
                                    <p className="font-bold text-md pt-2">Non-Current Liabilities</p>
                                    {renderAdjustmentCategory("Long-term Loans", 'longTermLoans', manualLongTermLoans, totalManualLongTermLoans)}
                                    {renderAdjustmentCategory("Lease Liabilities", 'leaseLiabilities', manualLeaseLiabilities, totalManualLeaseLiabilities)}
                                    {renderAdjustmentCategory("Deferred Taxes", 'deferredTaxes', manualDeferredTaxes, totalManualDeferredTaxes)}
                                    <Separator />
                                    <p className="font-bold text-md pt-2">Equity</p>
                                    {renderAdjustmentCategory("Owner's Capital", 'capital', manualCapital, totalManualCapital)}
                                    <Separator />
                                    {renderAdjustmentCategory("Drawings", 'drawings', manualDrawings, totalManualDrawings)}
                                </AccordionContent>
                            </AccordionItem>
                             <AccordionItem value="item-2">
                                <AccordionTrigger>
                                    <span className="text-lg font-semibold">Profit or Loss Adjustments</span>
                                </AccordionTrigger>
                                <AccordionContent className="pt-4 space-y-4">
                                    {renderAdjustmentCategory("Manual Cost of Sales", 'costOfSales', manualCostOfSales, totalManualCostOfSales)}
                                    <Separator />
                                    {renderAdjustmentCategory("Manual Operating Expenses", 'operating', manualOperatingExpenses, totalManualOperatingExpenses)}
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
                                            <TableRow className="bg-muted/50 font-bold"><TableCell colSpan={3}>ASSETS</TableCell></TableRow>
                                            <TableRow><TableCell className="font-semibold pl-8">Current Assets</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Cash and Bank</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                            {manualCash.map((item) => (
                                                <TableRow key={item.id} className="text-muted-foreground">
                                                    <TableCell className="pl-16 italic">{item.description}</TableCell>
                                                    <TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow><TableCell className="pl-12">Accounts Receivable</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Inventory</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Assets</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance + financialSummary.accountsReceivable + financialSummary.inventoryValue)}</TableCell></TableRow>
                                            
                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Non-Current Assets</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            {Object.entries(nonCurrentAssetsByCategory).map(([category, total]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-12">{category}</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(total)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            {manualAssets.map((item) => (
                                                <TableRow key={item.id}>
                                                    <TableCell className="pl-12 italic">{item.description}</TableCell>
                                                    <TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Non-Current Assets</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.nonCurrentAssets)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Assets</TableCell><TableCell></TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalAssets)}</TableCell></TableRow>
                                            
                                            <TableRow className="bg-muted/50 font-bold mt-4"><TableCell colSpan={3}>LIABILITIES AND EQUITY</TableCell></TableRow>
                                            
                                            {/* Current Liabilities */}
                                            <TableRow><TableCell className="font-semibold pl-8">Current Liabilities</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Accounts Payable</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow>
                                            {manualAccruedExpenses.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            {manualTaxPayable.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            {manualShortTermLoans.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalCurrentLiabilities)}</TableCell></TableRow>

                                            {/* Non-Current Liabilities */}
                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Non-Current Liabilities</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            {manualLongTermLoans.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            {manualLeaseLiabilities.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            {manualDeferredTaxes.map(item => (<TableRow key={item.id}><TableCell className="pl-12 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Non-Current Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalNonCurrentLiabilities)}</TableCell></TableRow>

                                            <TableRow className="font-bold border-t"><TableCell>Total Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilities)}</TableCell></TableRow>

                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Equity</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                             {manualCapital.map((item) => (
                                                <TableRow key={item.id} className="text-muted-foreground">
                                                    <TableCell className="pl-12 italic">{item.description}</TableCell>
                                                    <TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow><TableCell className="pl-12">Retained Earnings (Profit for Period)</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.retainedEarnings)}</TableCell></TableRow>
                                            {manualDrawings.map((item) => (
                                                <TableRow key={item.id} className="text-muted-foreground">
                                                    <TableCell className="pl-12 italic">{item.description} (Drawings)</TableCell>
                                                    <TableCell className="text-right italic">({currencyFormatter(item.amount)})</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Equity</TableCell><TableCell></TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalEquity)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Liabilities and Equity</TableCell><TableCell></TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilitiesAndEquity)}</TableCell></TableRow>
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
                            <CardTitle>Cash Flow Statement (Direct Method)</CardTitle>
                            <CardDescription>For the period {displayDate}</CardDescription>
                        </CardHeader>
                        <CardContent>
                             <Table>
                                <TableBody>
                                    <TableRow className="font-semibold"><TableCell colSpan={2}>Cash Flow from Operating Activities</TableCell></TableRow>
                                    
                                    <TableRow><TableCell className="pl-8 font-medium">Cash and bank Inflows:</TableCell><TableCell className="text-right"></TableCell></TableRow>
                                    {Object.entries(cashFlowData.inflows).map(([method, amount]) => (
                                        <TableRow key={method}><TableCell className="pl-12">{method}</TableCell><TableCell className="text-right">{currencyFormatter(amount)}</TableCell></TableRow>
                                    ))}
                                    <TableRow className="border-t"><TableCell className="pl-8 font-semibold">Total Cash &amp; Bank Inflows</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(cashFlowData.totalInflows)}</TableCell></TableRow>

                                    <TableRow className="pt-4"><TableCell className="pl-8 font-medium">Cash and Bank Outflows:</TableCell><TableCell className="text-right"></TableCell></TableRow>
                                    {Object.entries(cashFlowData.outflows).map(([category, { total }]) => (
                                        <TableRow key={category}><TableCell className="pl-12">{category}</TableCell><TableCell className="text-right">{currencyFormatter(total)}</TableCell></TableRow>
                                    ))}
                                    <TableRow className="border-t"><TableCell className="pl-8 font-semibold">Total Cash &amp; Bank Outflows</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(cashFlowData.totalOutflows)}</TableCell></TableRow>

                                    <TableRow className="border-t-2 border-black font-bold"><TableCell>Net Cash from Operating Activities</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.netFromOperations)}</TableCell></TableRow>
                                    
                                    <TableRow className="pt-4"><TableCell className="font-semibold">Cash flow from investing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>
                                    <TableRow><TableCell className="font-semibold">Cash flow from financing activities</TableCell><TableCell className="text-right">{currencyFormatter(0)}</TableCell></TableRow>

                                    <TableRow className="border-t"><TableCell className="font-semibold">Net increase in cash for the period</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(cashFlowData.netFromOperations)}</TableCell></TableRow>
                                    <TableRow><TableCell className="">Cash and Bank at beginning of period</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.openingBalance)}</TableCell></TableRow>
                                    <TableRow className="font-bold border-t-2 border-b-2 border-black"><TableCell>Cash and Bank at end of period</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.closingBalance)}</TableCell></TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
            
            <Dialog open={isAdjustmentDialogOpen} onOpenChange={setIsAdjustmentDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingAdjustment?.id.startsWith('manual_') ? 'Add' : 'Edit'} Manual Entry
                        </DialogTitle>
                         <DialogDescription>
                            Manually add or edit an item for your financial statements.
                        </DialogDescription>
                    </DialogHeader>
                    {editingAdjustment && (
                        <div className="py-4 space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="adj-description">Description</Label>
                                <Input
                                    id="adj-description"
                                    value={editingAdjustment.description}
                                    onChange={(e) => setEditingAdjustment(prev => ({...prev!, description: e.target.value}))}
                                    placeholder="e.g., Bank Loan, Vehicle, Salary"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="adj-amount">Amount</Label>
                                <Input
                                    id="adj-amount"
                                    type="number"
                                    value={editingAdjustment.amount}
                                    onChange={(e) => setEditingAdjustment(prev => ({...prev!, amount: parseFloat(e.target.value) || 0}))}
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAdjustmentDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveAdjustment}>Save Entry</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
    
    
