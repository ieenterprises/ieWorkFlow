
"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import Papa from "papaparse";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/hooks/use-settings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { format, startOfYear, endOfYear, isWithinInterval } from "date-fns";
import { DateRange } from "react-day-picker";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar as CalendarIcon, PlusCircle, Trash2, Edit, BookOpen, Check, Building, MoreHorizontal, FileDown, Loader2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Request, GeneralJournalLedgerEntry } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns as getJournalColumns } from '../general-journal-ledger/columns';
import { getFixedAssetsColumns } from '../financials/columns';
import { ColumnDef } from "@tanstack/react-table";
import { useRouter, usePathname } from 'next/navigation';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { convertToBaseCurrency, getCurrencySymbol, getJobOrderTrueFinancials } from '@/lib/currency';


type ManualAdjustment = {
    id: string;
    description: string;
    amount: number;
    date: string; // Add date for proper record creation
};

type AdjustmentCategory = 
    // Balance Sheet
    | 'cash' 
    | 'assets' 
    | 'capital' 
    | 'drawings'
    | 'dividends' // New
    | 'accruedExpenses'
    | 'taxPayable'
    | 'shortTermLoans'
    | 'longTermLoans'
    | 'leaseLiabilities'
    | 'deferredTaxes'
    // Income Statement
    | 'costOfSales' 
    | 'operating' 
    | 'investmentIncome'
    | 'interestExpense' // New
    // Cash Flow (No longer needed as they are derived from other adjustments)
    | 'operatingInflow'
    | 'operatingOutflow'
    | 'investingInflow'
    | 'investingOutflow'
    | 'financingInflow'
    | 'financingOutflow';


const formatSafeDate = (dateVal: any, fmt: string = "PPP"): string => {
    if (!dateVal) return "N/A";
    try {
        const d = new Date(dateVal);
        return isNaN(d.getTime()) ? "N/A" : format(d, fmt);
    } catch {
        return "N/A";
    }
};

const isDateInPeriod = (dateVal: any, interval: { start: Date; end: Date }): boolean => {
    if (!dateVal) return false;
    try {
        const d = new Date(dateVal);
        return !isNaN(d.getTime()) && isWithinInterval(d, interval);
    } catch {
        return false;
    }
};

export default function AccountingPage() {
    const { 
        jobOrders, 
        requests, 
        inventory, 
        inventoryCategories,
        currency, 
        exchangeRates,
        expenseCategories, 
        addRequest, 
        deleteRequest, 
        loggedInUser,
        generalJournalLedgerEntries,
        addGeneralJournalLedgerEntry,
        updateGeneralJournalLedgerEntry,
        deleteGeneralJournalLedgerEntry,
        businessProfile,
    } = useSettings();

    const [date, setDate] = useState<DateRange | undefined>({
        from: startOfYear(new Date()),
        to: endOfYear(new Date()),
    });
    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();
    
    // State for manual adjustments
    const [manualCash, setManualCash] = useState<ManualAdjustment[]>([]);
    const [manualCapital, setManualCapital] = useState<ManualAdjustment[]>([]);
    const [manualDrawings, setManualDrawings] = useState<ManualAdjustment[]>([]);
    const [manualDividends, setManualDividends] = useState<ManualAdjustment[]>([]);
    const [manualOperatingExpenses, setManualOperatingExpenses] = useState<ManualAdjustment[]>([]);
    const [manualCostOfSales, setManualCostOfSales] = useState<ManualAdjustment[]>([]);
    const [manualInterestExpense, setManualInterestExpense] = useState<ManualAdjustment[]>([]);
    
    // New Liability States
    const [manualAccruedExpenses, setManualAccruedExpenses] = useState<ManualAdjustment[]>([]);
    const [manualTaxPayable, setManualTaxPayable] = useState<ManualAdjustment[]>([]);
    const [manualShortTermLoans, setManualShortTermLoans] = useState<ManualAdjustment[]>([]);
    const [manualLongTermLoans, setManualLongTermLoans] = useState<ManualAdjustment[]>([]);
    const [manualLeaseLiabilities, setManualLeaseLiabilities] = useState<ManualAdjustment[]>([]);
    const [manualDeferredTaxes, setManualDeferredTaxes] = useState<ManualAdjustment[]>([]);
    
    // New Investing States
    const [manualInvestmentIncome, setManualInvestmentIncome] = useState<ManualAdjustment[]>([]);

    // Dialog state
    const [isAdjustmentDialogOpen, setIsAdjustmentDialogOpen] = useState(false);
    const [editingAdjustment, setEditingAdjustment] = useState<Partial<ManualAdjustment> | null>(null);
    const [editingCategory, setEditingCategory] = useState<AdjustmentCategory | null>(null);
    const [isJournalSelectOpen, setIsJournalSelectOpen] = useState(false);
    const [isAssetSelectOpen, setIsAssetSelectOpen] = useState(false);
    
    const [isExporting, setIsExporting] = useState(false);
    
    // Refs for all report sections
    const incomeStatementRef = useRef<HTMLDivElement>(null);
    const balanceSheetRef = useRef<HTMLDivElement>(null);
    const cashFlowRef = useRef<HTMLDivElement>(null);

    const incomeStatementDetailsRef = useRef<HTMLDivElement>(null);
    const balanceSheetDetailsRef = useRef<HTMLDivElement>(null);
    const cashFlowDetailsRef = useRef<HTMLDivElement>(null);


    useEffect(() => {
        const manualEntries = generalJournalLedgerEntries.filter(
            (entry) => entry.manualEntryCategory && !entry.isDismissedFromAccounting
        );

        const categoryMap: Record<string, ManualAdjustment[]> = {
            cash: [], assets: [], capital: [], drawings: [], dividends: [], accruedExpenses: [], taxPayable: [],
            shortTermLoans: [], longTermLoans: [], leaseLiabilities: [], deferredTaxes: [],
            costOfSales: [], operating: [], investmentIncome: [], interestExpense: [],
        };

        manualEntries.forEach(entry => {
            const adjustment: ManualAdjustment = {
                id: entry.id,
                description: entry.description || '',
                amount: entry.totalCost,
                date: new Date(entry.date).toISOString().split('T')[0],
            };
            const category = entry.manualEntryCategory as AdjustmentCategory;
            if (category && categoryMap[category]) {
                categoryMap[category].push(adjustment);
            }
        });

        setManualCash(categoryMap.cash);
        setManualCapital(categoryMap.capital);
        setManualDrawings(categoryMap.drawings);
        setManualDividends(categoryMap.dividends);
        setManualOperatingExpenses(categoryMap.operating);
        setManualCostOfSales(categoryMap.costOfSales);
        setManualInterestExpense(categoryMap.interestExpense);
        setManualAccruedExpenses(categoryMap.accruedExpenses);
        setManualTaxPayable(categoryMap.taxPayable);
        setManualShortTermLoans(categoryMap.shortTermLoans);
        setManualLongTermLoans(categoryMap.longTermLoans);
        setManualLeaseLiabilities(categoryMap.leaseLiabilities);
        setManualDeferredTaxes(categoryMap.deferredTaxes);
        setManualInvestmentIncome(categoryMap.investmentIncome);

    }, [generalJournalLedgerEntries]);


    const handleOpenAdjustmentDialog = (category: AdjustmentCategory, item: ManualAdjustment | null) => {
        setEditingCategory(category);
        setEditingAdjustment(item ? { ...item } : { id: `manual_${Date.now()}`, description: '', amount: 0, date: new Date().toISOString().split('T')[0] });
        setIsAdjustmentDialogOpen(true);
    };

    const handleSelectJournalEntry = (selectedEntry: GeneralJournalLedgerEntry | null) => {
        if (!selectedEntry) return;
        setEditingAdjustment({
            id: selectedEntry.id, // Use the journal entry id
            description: selectedEntry.description,
            amount: selectedEntry.totalCost,
            date: new Date(selectedEntry.date).toISOString().split('T')[0],
        });
        setIsJournalSelectOpen(false);
    };

    const handleSelectAsset = (selectedAsset: Request | null) => {
        if (!selectedAsset) return;
        setEditingAdjustment({
            id: selectedAsset.id,
            description: selectedAsset.description || 'Asset',
            amount: selectedAsset.totalCost,
            date: new Date(selectedAsset.date).toISOString().split('T')[0],
        });
        setIsAssetSelectOpen(false);
    };

    const handleSaveAdjustment = async () => {
        if (!editingAdjustment?.id || !editingCategory || !loggedInUser) return;
    
        const adjustment = editingAdjustment as ManualAdjustment;
        const isNewManualEntry = adjustment.id.startsWith('manual_');
        
        let existingEntry = generalJournalLedgerEntries.find(e => e.id === adjustment.id);

        if (isNewManualEntry || (existingEntry && existingEntry.isDismissedFromAccounting)) {
            const entryData = {
                date: new Date(adjustment.date).toISOString(),
                description: adjustment.description,
                totalCost: adjustment.amount,
                items: [{ id: 'manual_item', name: adjustment.description, quantity: 1, price: adjustment.amount, inventoryItemId: null }],
                status: 'Completed' as const,
                paymentStatus: 'Fully Paid' as const,
                payments: [],
                requestedById: loggedInUser.id,
                manualEntryCategory: editingCategory,
                isDismissedFromAccounting: false,
            };

            if (isNewManualEntry) {
                await addGeneralJournalLedgerEntry(entryData);
            } else if (existingEntry) {
                await updateGeneralJournalLedgerEntry(existingEntry.id, entryData);
            }
        }
        
        setIsAdjustmentDialogOpen(false);
    };

    const handleDeleteAdjustment = async (category: AdjustmentCategory, id: string) => {
        const entryToDismiss = generalJournalLedgerEntries.find(entry => entry.id === id && entry.manualEntryCategory === category);
        
        if (entryToDismiss) {
            try {
                await updateGeneralJournalLedgerEntry(id, { isDismissedFromAccounting: true });
                toast({ title: 'Adjustment Hidden', description: 'The item has been removed from this view but remains in the General Journal.', variant: 'destructive' });
            } catch (error: any) {
                  console.error("Application error:", error);
                toast({ title: 'Error Hiding Adjustment', description: error.message, variant: 'destructive' });
            }
        } else if (category === 'assets') {
             try {
                await deleteRequest(id);
                toast({ title: 'Asset Deleted', description: 'The manually added asset has been removed.', variant: 'destructive' });
            } catch (error: any) {
                  console.error("Application error:", error);
                toast({ title: 'Error Deleting Asset', description: error.message, variant: 'destructive' });
            }
        } else {
            await deleteGeneralJournalLedgerEntry(id);
        }
    };

    const totalManualCash = useMemo(() => manualCash.reduce((sum, item) => sum + item.amount, 0), [manualCash]);
    const totalManualCapital = useMemo(() => manualCapital.reduce((sum, item) => sum + item.amount, 0), [manualCapital]);
    const totalManualDrawings = useMemo(() => manualDrawings.reduce((sum, item) => sum + item.amount, 0), [manualDrawings]);
    const totalManualDividends = useMemo(() => manualDividends.reduce((sum, item) => sum + item.amount, 0), [manualDividends]);
    const totalManualOperatingExpenses = useMemo(() => manualOperatingExpenses.reduce((sum, item) => sum + item.amount, 0), [manualOperatingExpenses]);
    const totalManualCostOfSales = useMemo(() => manualCostOfSales.reduce((sum, item) => sum + item.amount, 0), [manualCostOfSales]);
    const totalManualInterestExpense = useMemo(() => manualInterestExpense.reduce((sum, item) => sum + item.amount, 0), [manualInterestExpense]);
    
    const totalManualAccruedExpenses = useMemo(() => manualAccruedExpenses.reduce((sum, item) => sum + item.amount, 0), [manualAccruedExpenses]);
    const totalManualTaxPayable = useMemo(() => manualTaxPayable.reduce((sum, item) => sum + item.amount, 0), [manualTaxPayable]);
    const totalManualShortTermLoans = useMemo(() => manualShortTermLoans.reduce((sum, item) => sum + item.amount, 0), [manualShortTermLoans]);
    const totalManualLongTermLoans = useMemo(() => manualLongTermLoans.reduce((sum, item) => sum + item.amount, 0), [manualLongTermLoans]);
    const totalManualLeaseLiabilities = useMemo(() => manualLeaseLiabilities.reduce((sum, item) => sum + item.amount, 0), [manualLeaseLiabilities]);
    const totalManualDeferredTaxes = useMemo(() => manualDeferredTaxes.reduce((sum, item) => sum + item.amount, 0), [manualDeferredTaxes]);
    
    const totalManualInvestmentIncome = useMemo(() => manualInvestmentIncome.reduce((sum, item) => sum + item.amount, 0), [manualInvestmentIncome]);


    const { 
        financialSummary, 
        revenueData, 
        costOfSalesByCategory, 
        operatingExpensesByCategory,
        otherIncomeAndExpenses,
        nonCurrentAssetsByCategory,
        accountsReceivableDetails,
        inventoryDetails,
        accountsPayableDetails,
        otherCurrentLiabilitiesDetails,
        nonCurrentLiabilitiesDetails,
        equityDetails,
        cashFlowData,
        manualAssetItems,
        fixedAssetsData,
    } = useMemo(() => {
        const fromDate = date?.from || startOfYear(new Date());
        const toDate = date?.to ? date.to : endOfYear(new Date());
        const endOfToDate = new Date(new Date(toDate).setHours(23, 59, 59, 999));
        
        const periodInterval = { start: fromDate, end: endOfToDate };

        const allRequests = requests.filter(req => ['Approved', 'Completed', 'For Review'].includes((req as any).status));
        const filteredJobOrders = jobOrders.filter(jo => isDateInPeriod(jo?.date, periodInterval));
        const filteredRequests = allRequests.filter(req => isDateInPeriod(req?.date, periodInterval));
        
        const isCapexRequest = (req: any) => 
            req.requestAssociation === 'NON_CURRENT_ASSET' ||
            req.expenditureType === 'CAPEX' ||
            req.expenseCategoryId === 'MANUAL_ASSET' ||
            expenseCategories.find(c => c.id === req.expenseCategoryId)?.type === 'Non-Current Asset (for Balance Sheet)';

        const isForStockPurchase = (req: any) =>
            req.requestAssociation === 'FOR_STOCK' ||
            Boolean(req.isPurchaseForStock) ||
            req.jobOrderId === 'FOR_STOCK';

        const isFromStockIssue = (req: any) =>
            Boolean(req.isStockRequisition) ||
            Boolean(req.isInitialStockIssue) ||
            req.requestAssociation === 'FROM_STOCK' ||
            req.jobOrderId === 'FROM_STOCK';

        const isLinkedToJobOrder = (req: any) => Boolean(
            req.jobOrderId && 
            req.jobOrderId !== 'GENERAL_EXPENSE' && 
            req.jobOrderId !== 'GENERAL' && 
            req.jobOrderId !== 'FOR_STOCK' && 
            req.jobOrderId !== 'FROM_STOCK' &&
            jobOrders.some(jo => jo.id === req.jobOrderId)
        );

        const inventoryPriceMap = new Map<string, number>();
        const inventoryNamePriceMap = new Map<string, number>();
        inventory.forEach(item => {
            if (item.id) inventoryPriceMap.set(item.id, Number(item.price) || 0);
            if (item.name) inventoryNamePriceMap.set(item.name.trim().toLowerCase(), Number(item.price) || 0);
        });

        const getRequestItemUnitCost = (it: any) => {
            if (Number(it.price) > 0) return Number(it.price);
            if (it.inventoryItemId && inventoryPriceMap.has(it.inventoryItemId)) {
                return inventoryPriceMap.get(it.inventoryItemId) || 0;
            }
            if (it.name && inventoryNamePriceMap.has(it.name.trim().toLowerCase())) {
                return inventoryNamePriceMap.get(it.name.trim().toLowerCase()) || 0;
            }
            return 0;
        };

        const getRequestTotalCostOrValuation = (req: any) => {
            const isFromStock = isFromStockIssue(req);
            if (!isFromStock && Number(req.totalCost) > 0) return Number(req.totalCost);
            const itemsVal = (req.items || []).reduce((acc: number, it: any) => acc + getRequestItemUnitCost(it) * (Number(it.quantity) || 1), 0);
            if (itemsVal > 0) return itemsVal;
            return Number(req.totalCost) || 0;
        };

        const isCostOfSalesRequest = (req: any) => {
            if (isCapexRequest(req) || isForStockPurchase(req)) return false;
            const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
            if (category?.type === 'Cost of Sales (for Income Statement)') return true;
            if (category?.type === 'Operating Expense (for Income Statement)') return false;

            // Direct purchase linked to job OR From Stock items issued to job
            if (isFromStockIssue(req)) {
                return isLinkedToJobOrder(req);
            }
            return isLinkedToJobOrder(req);
        };

        const isOperatingExpenseRequest = (req: any) => {
            if (isCapexRequest(req) || isForStockPurchase(req)) return false;
            if (isFromStockIssue(req)) {
                // If it's a store issue NOT linked to a job order, it is an Internal Operating Expense (Store Consumables / Maintenance)!
                return !isLinkedToJobOrder(req);
            }
            if (isCostOfSalesRequest(req)) return false;
            return true;
        };
        
        const fixedAssetsData = allRequests.filter(req => isCapexRequest(req) && !req.saleDetails);

        // --- INCOME STATEMENT (Period Specific) ---
        const revenueData = filteredJobOrders.map(jo => {
            const fin = getJobOrderTrueFinancials(jo);
            const conv = convertToBaseCurrency(fin.net, jo.currency, currency, exchangeRates, jo.exchangeRate);
            return {
                date: jo.date,
                description: jo.description,
                customerName: jo.customerName,
                amount: conv.baseAmount,
                originalAmount: conv.originalAmount,
                originalCurrency: conv.originalCurrency,
                isConverted: conv.isConverted,
            };
        });

        const costOfSalesData = filteredRequests
            .filter(req => isCostOfSalesRequest(req))
            .map(req => {
                const isFromStock = isFromStockIssue(req);
                const rawCost = getRequestTotalCostOrValuation(req);
                const conv = convertToBaseCurrency(rawCost, req.currency, currency, exchangeRates, req.exchangeRate);
                return {
                    date: req.date, 
                    description: isFromStock ? `Store Issue: ${req.description}` : req.description, 
                    vendorName: isFromStock ? 'Internal Store' : ((req as any).vendorName || 'N/A'),
                    amount: conv.baseAmount, 
                    originalAmount: conv.originalAmount,
                    originalCurrency: conv.originalCurrency,
                    isConverted: conv.isConverted,
                    category: req.expenseCategoryName || (isFromStock ? 'Direct Materials (From Stock)' : 'Direct Job Costs'),
                    originalData: req
                };
            });

        const costOfSalesByCategory: Record<string, { total: number; items: any[] }> = costOfSalesData.reduce((acc, expense) => {
            const categoryKey = `${expense.category} (${expense.description})`;
            if (!acc[categoryKey]) { acc[categoryKey] = { total: 0, items: [] }; }
            acc[categoryKey].total += expense.amount;
            acc[categoryKey].items.push(expense as any);
            return acc;
        }, {} as Record<string, { total: number; items: any[] }>);
        
        manualCostOfSales.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).forEach(expense => {
            const alreadyInReqs = costOfSalesData.some(r => 
                r.originalData?.purchaseOrderNumber && expense.description?.includes(r.originalData.purchaseOrderNumber)
            );
            if (alreadyInReqs) return;

            const categoryKey = `Manual: ${expense.description}`;
            if (!costOfSalesByCategory[categoryKey]) { costOfSalesByCategory[categoryKey] = { total: 0, items: [] }; }
            costOfSalesByCategory[categoryKey].total += expense.amount;
             costOfSalesByCategory[categoryKey].items.push({ ...expense, vendorName: 'Manual' });
        });

        const cashOperatingExpensesData = filteredRequests
            .filter(req => isOperatingExpenseRequest(req))
            .map(req => {
                const isFromStock = isFromStockIssue(req);
                const rawCost = getRequestTotalCostOrValuation(req);
                const conv = convertToBaseCurrency(rawCost, req.currency, currency, exchangeRates, req.exchangeRate);
                return {
                    date: req.date, 
                    description: isFromStock ? `Store Consumables: ${req.description}` : req.description, 
                    vendorName: isFromStock ? 'Internal Store' : ((req as any).vendorName || 'N/A'),
                    amount: conv.baseAmount, 
                    originalAmount: conv.originalAmount,
                    originalCurrency: conv.originalCurrency,
                    isConverted: conv.isConverted,
                    category: req.expenseCategoryName || (isFromStock ? 'Store Supplies & Consumables (From Stock)' : (req.requestAssociation === 'FOR_STOCK' ? 'Inventory Restock Supplies' : 'General Operating Expenses')),
                    originalData: req
                };
            });
        
        const cashOperatingExpensesByCategory: Record<string, { total: number; items: any[] }> = cashOperatingExpensesData.reduce((acc, expense) => {
            const categoryKey = `${expense.category} (${expense.description})`;
            if (!acc[categoryKey]) { acc[categoryKey] = { total: 0, items: [] }; }
            acc[categoryKey].total += expense.amount;
            acc[categoryKey].items.push(expense as any);
            return acc;
        }, {} as Record<string, { total: number; items: any[] }>);
        
        manualOperatingExpenses.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).forEach(expense => {
            const alreadyInReqs = cashOperatingExpensesData.some(r => 
                r.originalData?.purchaseOrderNumber && expense.description?.includes(r.originalData.purchaseOrderNumber)
            );
            if (alreadyInReqs) return;

            const categoryKey = `Manual: ${expense.description}`;
            if (!cashOperatingExpensesByCategory[categoryKey]) { cashOperatingExpensesByCategory[categoryKey] = { total: 0, items: [] }; }
            cashOperatingExpensesByCategory[categoryKey].total += expense.amount;
            cashOperatingExpensesByCategory[categoryKey].items.push({ ...expense, vendorName: 'Manual' });
        });
        
        manualAccruedExpenses.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).forEach(expense => {
            const categoryKey = `Accrued Expense: ${expense.description}`;
            if (!cashOperatingExpensesByCategory[categoryKey]) { cashOperatingExpensesByCategory[categoryKey] = { total: 0, items: [] }; }
            cashOperatingExpensesByCategory[categoryKey].total += expense.amount;
             cashOperatingExpensesByCategory[categoryKey].items.push({ ...expense, vendorName: 'Accrual' });
        });
        
        
        const depreciationData = allRequests
            .filter(req => isCapexRequest(req))
            .flatMap(req => ((req as any).depreciationEntries || []).filter((entry: any) => 
                isWithinInterval(new Date(entry.date), periodInterval) &&
                (!(req as any).saleDetails || new Date(entry.date) <= new Date((req as any).saleDetails.saleDate))
            ).map((entry: any) => {
                const conv = convertToBaseCurrency(entry.amount, req.currency, currency, exchangeRates, req.exchangeRate);
                return { description: `Depreciation`, amount: conv.baseAmount, date: entry.date, vendorName: 'N/A' };
            }));

        const depreciationByCategory: Record<string, { total: number; items: any[] }> = {};
        if (depreciationData.length > 0) {
            depreciationByCategory['Depreciation'] = { total: 0, items: depreciationData };
            depreciationData.forEach(dep => { depreciationByCategory['Depreciation'].total += dep.amount; });
        }
        
        const gainLossOnDisposal = allRequests
            .filter(req => (req as any).saleDetails && isWithinInterval(new Date((req as any).saleDetails.saleDate), periodInterval))
            .reduce((sum, req) => {
                const convCost = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
                const accumulatedDepreciation = ((req as any).depreciationEntries || []).reduce((acc: number, entry: any) => {
                    return acc + convertToBaseCurrency(entry.amount, (entry as any).currency || req.currency, currency, exchangeRates).baseAmount;
                }, 0);
                const nbv = convCost.baseAmount - accumulatedDepreciation;
                const salePriceRaw = (req as any).saleDetails?.salePrice || 0;
                const convSale = convertToBaseCurrency(salePriceRaw, (req as any).saleDetails?.currency || req.currency, currency, exchangeRates, req.exchangeRate);
                const gainLoss = convSale.baseAmount - nbv;
                return sum + gainLoss;
            }, 0);

        const periodManualCostOfSales = manualCostOfSales.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).reduce((s,i)=>s+i.amount,0);
        const periodManualOpEx = manualOperatingExpenses.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).reduce((s,i)=>s+i.amount,0);
        const periodManualAccruedEx = manualAccruedExpenses.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).reduce((s,i)=>s+i.amount,0);
        const periodManualInterestEx = manualInterestExpense.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).reduce((s,i)=>s+i.amount,0);
        const periodManualTaxPayable = manualTaxPayable.filter(item => isWithinInterval(new Date(item.date), periodInterval)).reduce((sum, item) => sum + item.amount, 0);
        const periodManualDeferredTaxes = manualDeferredTaxes.filter(item => isWithinInterval(new Date(item.date), periodInterval)).reduce((sum, item) => sum + item.amount, 0);
        const periodManualInvestmentIncome = manualInvestmentIncome.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).reduce((s,i)=>s+i.amount,0);
        
        const interestExpenseByCategory: Record<string, { total: number; items: any[] }> = {};
        manualInterestExpense.filter(exp => isWithinInterval(new Date(exp.date), periodInterval)).forEach(expense => {
            const key = expense.description;
            if(!interestExpenseByCategory[key]) interestExpenseByCategory[key] = {total: 0, items: []};
            interestExpenseByCategory[key].total += expense.amount;
        });

        const taxExpense = periodManualTaxPayable + periodManualDeferredTaxes;
        
        const operatingExpensesByCategory = { ...cashOperatingExpensesByCategory, ...depreciationByCategory };
        const totalDepreciation = depreciationData.reduce((sum, item) => sum + item.amount, 0);
        
        const totalRevenue = revenueData.reduce((acc, item) => acc + item.amount, 0);
        const costOfSales = costOfSalesData.reduce((acc, item) => acc + item.amount, 0) + periodManualCostOfSales;
        const grossProfit = totalRevenue - costOfSales;
        const operatingExpenses = cashOperatingExpensesData.reduce((acc, item) => acc + item.amount, 0) + periodManualOpEx + periodManualAccruedEx + totalDepreciation;
        const operatingProfit = grossProfit - operatingExpenses;
        const profitBeforeTax = operatingProfit + gainLossOnDisposal + periodManualInvestmentIncome - periodManualInterestEx;
        const netProfit = profitBeforeTax - taxExpense;

        const otherIncomeAndExpenses = {
            investmentIncome: {
                total: periodManualInvestmentIncome,
                items: manualInvestmentIncome.filter(i => isWithinInterval(new Date(i.date), periodInterval))
            },
            interestExpense: {
                total: periodManualInterestEx,
                items: manualInterestExpense.filter(i => isWithinInterval(new Date(i.date), periodInterval))
            },
            gainLossOnDisposal: {
                total: gainLossOnDisposal,
                items: allRequests
                    .filter(req => (req as any).saleDetails && isWithinInterval(new Date((req as any).saleDetails.saleDate), periodInterval))
                    .map(req => {
                        const accumulatedDepreciation = ((req as any).depreciationEntries || []).reduce((acc: number, entry: any) => acc + entry.amount, 0);
                        const nbv = req.totalCost - accumulatedDepreciation;
                        const gainLoss = ((req as any).saleDetails?.salePrice || 0) - nbv;
                        return { date: (req as any).saleDetails.saleDate, description: `Disposal of ${req.description}`, amount: gainLoss };
                    })
            },
            taxExpense: {
                total: taxExpense,
                items: [
                     ...manualTaxPayable.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Tax: ${i.description}`})),
                     ...manualDeferredTaxes.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Deferred Tax: ${i.description}`}))
                ]
            }
        };

        
        // --- BALANCE SHEET (All Time) ---
        const allTimeProceedsFromSale = allRequests
            .filter(req => (req as any).saleDetails)
            .reduce((sum, req) => {
                const rawSale = (req as any).saleDetails?.salePrice || 0;
                const conv = convertToBaseCurrency(rawSale, (req as any).saleDetails?.currency || req.currency, currency, exchangeRates, req.exchangeRate);
                return sum + conv.baseAmount;
            }, 0);

        const allTimeCashInFromOps = jobOrders.reduce((totalAcc, jo) => {
            const joPaymentsSum = (jo.payments || []).reduce((acc, p) => {
                const conv = convertToBaseCurrency(p.amount, (p as any).currency || jo.currency, currency, exchangeRates, (p as any).exchangeRate || jo.exchangeRate);
                return acc + conv.baseAmount;
            }, 0);
            return totalAcc + joPaymentsSum;
        }, 0);

        const allTimeCashOutFromReqs = allRequests.reduce((totalAcc, req) => {
            const reqPaymentsSum = ((req as any).payments || []).reduce((acc: number, p: any) => {
                const conv = convertToBaseCurrency(p.amount, p.currency || req.currency, currency, exchangeRates, p.exchangeRate || req.exchangeRate);
                return acc + conv.baseAmount;
            }, 0);
            return totalAcc + reqPaymentsSum;
        }, 0);
        
        const allTimeManualCash = totalManualCash;
        const allTimeManualCapital = totalManualCapital;
        const allTimeManualDrawings = totalManualDrawings;
        const allTimeManualDividends = totalManualDividends;
        
        const allTimeLoanInflows = manualShortTermLoans.filter(i => i.amount > 0).reduce((s,i)=>s+i.amount,0) + manualLongTermLoans.filter(i => i.amount > 0).reduce((s,i)=>s+i.amount,0);
        const allTimeLoanPrincipalRepayments = manualShortTermLoans.filter(i => i.amount < 0).reduce((s,i)=>s+i.amount,0) + manualLongTermLoans.filter(i => i.amount < 0).reduce((s,i)=>s+i.amount,0);

        const allTimeManualFinancingIn = allTimeManualCapital + allTimeLoanInflows;
        const allTimeManualFinancingOut = allTimeManualDrawings + allTimeManualDividends + Math.abs(allTimeLoanPrincipalRepayments);
        
        const cashBalance = (allTimeCashInFromOps + allTimeProceedsFromSale + allTimeManualFinancingIn) - (allTimeCashOutFromReqs + allTimeManualFinancingOut);
        
        const bankOverdraft = cashBalance < 0 ? Math.abs(cashBalance) : 0;
        const cashAndBank = cashBalance > 0 ? cashBalance + allTimeManualCash : allTimeManualCash;
        
        const manualAssetItems = allRequests
            .filter(req => isCapexRequest(req) && (req.description || '').startsWith('Manually Added Asset:'))
            .map(req => {
                const conv = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
                return {
                    id: req.id,
                    description: (req.description || '').replace('Manually Added Asset: ', ''),
                    amount: conv.baseAmount,
                    date: req.date,
                };
            });
            
        const nonCurrentCategoryIds = new Set(
            (inventoryCategories || [])
                .filter(c => {
                    const n = (c.name || '').trim().toLowerCase();
                    return n.includes('non-current') || n.includes('fixed asset') || n.includes('company asset');
                })
                .map(c => c.id)
        );

        const capexRequests = allRequests.filter(req => isCapexRequest(req) && !(req as any).saleDetails);
        const capexAssetNames = new Set(
            capexRequests
                .flatMap(req => [
                    req.description?.trim().toLowerCase(),
                    ...(req.items || []).map((it: any) => it.name?.trim().toLowerCase())
                ])
                .filter(Boolean) as string[]
        );

        const capexFromRequests = capexRequests.map(req => {
            const convCost = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
            const accumulatedDepreciationRaw = ((req as any).depreciationEntries || []).reduce((acc: number, entry: any) => acc + entry.amount, 0);
            const convDep = convertToBaseCurrency(accumulatedDepreciationRaw, req.currency, currency, exchangeRates, req.exchangeRate);
            return {
                cost: convCost.baseAmount,
                netBookValue: convCost.baseAmount - convDep.baseAmount,
                category: req.expenseCategoryName || 'Non-Current Assets',
                description: req.description,
                date: req.date,
                originalAmount: convCost.originalAmount,
                originalCurrency: convCost.originalCurrency,
                isConverted: convCost.isConverted,
            };
        });

        const standaloneFixedAssetsFromInventory = inventory
            .filter(item => {
                const isExplicitAsset = Boolean(item.isNonCurrentAsset) || (item.inventoryCategoryId && nonCurrentCategoryIds.has(item.inventoryCategoryId));
                if (!isExplicitAsset) return false;
                const lowerName = (item.name || '').trim().toLowerCase();
                if (lowerName && capexAssetNames.has(lowerName)) return false;
                return (item.price || 0) * (item.quantity || 1) > 0;
            })
            .map(item => {
                const totalVal = (item.price || 0) * (item.quantity || 1);
                return {
                    cost: totalVal,
                    netBookValue: totalVal,
                    category: 'Non-Current Assets',
                    description: item.name,
                    date: item.createdAt || new Date().toISOString(),
                };
            });

        const capexData = [...capexFromRequests, ...standaloneFixedAssetsFromInventory];
            
        const nonCurrentAssetsByCategory: Record<string, {total: number, items: any[]}> = capexData.reduce((acc, asset) => {
            const key = `${asset.category}`;
            if (!acc[key]) { acc[key] = {total: 0, items: []}; }
            acc[key].total += asset.netBookValue;
            acc[key].items.push(asset);
            return acc;
        }, {} as Record<string, {total: number, items: any[]}>);
        
        if (totalManualLeaseLiabilities > 0) {
            if(!nonCurrentAssetsByCategory['Lease Assets']) nonCurrentAssetsByCategory['Lease Assets'] = {total: 0, items: []};
            nonCurrentAssetsByCategory['Lease Assets'].total += totalManualLeaseLiabilities;
            nonCurrentAssetsByCategory['Lease Assets'].items.push(...manualLeaseLiabilities.map(item => ({...item, description: `Lease: ${item.description}`})));
        }

        const capexNBV = capexData.reduce((acc, req) => acc + req.netBookValue, 0);
        const totalNonCurrentAssets = capexNBV + totalManualLeaseLiabilities;

        const accountsReceivableDetails = jobOrders.map(jo => {
            const fin = getJobOrderTrueFinancials(jo);
            const convBilled = convertToBaseCurrency(fin.net, jo.currency, currency, exchangeRates, jo.exchangeRate);
            const totalPaid = (jo.payments || []).reduce((pAcc, p) => {
                const conv = convertToBaseCurrency(p.amount, (p as any).currency || jo.currency, currency, exchangeRates, (p as any).exchangeRate || jo.exchangeRate);
                return pAcc + conv.baseAmount;
            }, 0);
            return {
                id: jo.id,
                date: jo.date,
                jobOrderNumber: jo.jobOrderNumber,
                customerName: jo.customerName,
                totalBilled: convBilled.baseAmount,
                totalPaid,
                balanceDue: Math.max(0, convBilled.baseAmount - totalPaid),
                originalBilled: convBilled.originalAmount,
                originalBalanceDue: Math.max(0, fin.balance),
                originalCurrency: convBilled.originalCurrency,
                isConverted: convBilled.isConverted,
            };
        }).filter(item => item.balanceDue > 0);
        const accountsReceivable = accountsReceivableDetails.reduce((acc, item) => acc + item.balanceDue, 0);

        const storeInventoryOnly = inventory.filter(item => {
            if (item.isNonCurrentAsset === true) return false;
            if (item.inventoryCategoryId && nonCurrentCategoryIds.has(item.inventoryCategoryId)) return false;
            if (item.isNonCurrentAsset === false) return true;
            if (item.name && capexAssetNames.has(item.name.trim().toLowerCase())) return false;
            return true;
        });

        const inventoryDetails = storeInventoryOnly.map(item => ({ ...item, totalValue: item.price * item.quantity }));
        const inventoryValue = inventoryDetails.reduce((acc, item) => acc + item.totalValue, 0);
        
        const currentAssets = cashAndBank + accountsReceivable + inventoryValue;
        const totalAssets = currentAssets + totalNonCurrentAssets;
        
        const accountsPayableDetails = allRequests
            .filter(req => !req.isStockRequisition)
            .map(req => {
                const convCost = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
                const totalPaid = ((req as any).payments || []).reduce((pAcc: number, p: any) => {
                    const conv = convertToBaseCurrency(p.amount, p.currency || req.currency, currency, exchangeRates, p.exchangeRate || req.exchangeRate);
                    return pAcc + conv.baseAmount;
                }, 0);
                return {
                    id: req.id,
                    date: req.date,
                    vendorName: (req as any).vendorName || 'N/A',
                    description: req.description,
                    totalCost: convCost.baseAmount,
                    totalPaid,
                    balanceDue: Math.max(0, convCost.baseAmount - totalPaid),
                    originalCost: convCost.originalAmount,
                    originalCurrency: convCost.originalCurrency,
                    isConverted: convCost.isConverted,
                };
            }).filter(item => item.balanceDue > 0);
        const accountsPayable = accountsPayableDetails.reduce((acc, item) => acc + item.balanceDue, 0);
        
        const allTimeManualAccruedEx = totalManualAccruedExpenses;
        const allTimeTaxPayable = totalManualTaxPayable;
        const allTimeShortTermLoans = totalManualShortTermLoans;
        const manualCurrentLiabilities = allTimeManualAccruedEx + allTimeTaxPayable + allTimeShortTermLoans + bankOverdraft;
        const currentLiabilities = accountsPayable + manualCurrentLiabilities;

        const otherCurrentLiabilitiesDetails = {
            'Accrued Expenses': manualAccruedExpenses,
            'Taxes Payable': manualTaxPayable,
            'Short-term Loans': manualShortTermLoans.map(l => ({...l, description: `${l.amount > 0 ? 'Proceeds from' : 'Repayment of'} ${l.description}`})),
            ...(bankOverdraft > 0 && { 'Bank Overdraft': [{ id: 'overdraft', description: 'Bank Overdraft', amount: bankOverdraft, date: new Date().toISOString() }] }),
        };

        const allTimeLongTermLoans = totalManualLongTermLoans;
        const allTimeLeaseLiabilities = totalManualLeaseLiabilities;
        const allTimeDeferredTaxes = totalManualDeferredTaxes;
        const manualNonCurrentLiabilities = allTimeLongTermLoans + allTimeLeaseLiabilities + allTimeDeferredTaxes;
        const nonCurrentLiabilities = manualNonCurrentLiabilities;
        
        const nonCurrentLiabilitiesDetails = {
            'Long-term Loans': manualLongTermLoans.map(l => ({...l, description: `${l.amount > 0 ? 'Proceeds from' : 'Repayment of'} ${l.description}`})),
            'Lease Liabilities': manualLeaseLiabilities,
            'Deferred Taxes': manualDeferredTaxes,
        };

        const totalLiabilities = currentLiabilities + nonCurrentLiabilities;
        
        // --- All-time Retained Earnings Calculation ---
        const allTimeRevenueTotal = jobOrders.reduce((acc, jo) => {
            const fin = getJobOrderTrueFinancials(jo);
            return acc + convertToBaseCurrency(fin.net, jo.currency, currency, exchangeRates, jo.exchangeRate).baseAmount;
        }, 0);
        const allTimeCosTotal = allRequests.filter(req => isCostOfSalesRequest(req)).reduce((acc, req) => {
            return acc + convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate).baseAmount;
        }, 0) + totalManualCostOfSales;
        const allTimeOpExTotal = allRequests.filter(req => isOperatingExpenseRequest(req)).reduce((acc, req) => {
            return acc + convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate).baseAmount;
        }, 0) + totalManualOperatingExpenses;
        const allTimeDepreciationTotal = allRequests.filter(req => isCapexRequest(req)).flatMap(req => (req as any).depreciationEntries || []).reduce((acc: number, entry: any) => {
            return acc + convertToBaseCurrency(entry.amount, (entry as any).currency || currency, currency, exchangeRates).baseAmount;
        }, 0);
        const allTimeGainLossOnDisposal = allRequests.filter(req => (req as any).saleDetails).reduce((sum, req) => {
            const convCost = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
            const accumulatedDepreciation = ((req as any).depreciationEntries || []).reduce((acc: number, entry: any) => {
                return acc + convertToBaseCurrency(entry.amount, (entry as any).currency || req.currency, currency, exchangeRates).baseAmount;
            }, 0);
            const nbv = convCost.baseAmount - accumulatedDepreciation;
            const salePriceRaw = (req as any).saleDetails?.salePrice || 0;
            const convSale = convertToBaseCurrency(salePriceRaw, (req as any).saleDetails?.currency || req.currency, currency, exchangeRates, req.exchangeRate);
            return sum + (convSale.baseAmount - nbv);
        }, 0);
        const allTimeTaxExpense = totalManualTaxPayable + totalManualDeferredTaxes;

        const retainedEarnings = allTimeRevenueTotal 
            - allTimeCosTotal 
            - allTimeOpExTotal 
            - allTimeDepreciationTotal 
            - totalManualAccruedExpenses 
            + allTimeGainLossOnDisposal 
            + totalManualInvestmentIncome 
            - totalManualInterestExpense 
            - totalManualDividends 
            - allTimeTaxExpense;
        
        // --- Opening Stock / Direct Inventory Equity Reconciliation ---
        // Identify store inventory items not funded by an approved FOR_STOCK purchase order (e.g. Opening Stock / Direct Stock additions)
        const forStockItemIds = new Set<string>();
        const forStockItemNames = new Set<string>();
        allRequests.filter(req => isForStockPurchase(req)).forEach(req => {
            (req.items || []).forEach((it: any) => {
                if (it.inventoryItemId) forStockItemIds.add(it.inventoryItemId);
                if (it.name) forStockItemNames.add(it.name.trim().toLowerCase());
            });
        });

        const openingStockEquityItems = storeInventoryOnly.filter(item => {
            if (item.stockAcquisitionType === 'OPENING_STOCK') return true;
            if (item.stockAcquisitionType === 'DIRECT_PURCHASE_PAID' || item.stockAcquisitionType === 'DIRECT_PURCHASE_UNPAID') return false;
            // Legacy / historical items added directly without an approved FOR_STOCK PO:
            const isBackedByPO = forStockItemIds.has(item.id) || (item.name && forStockItemNames.has(item.name.trim().toLowerCase()));
            return !isBackedByPO;
        });

        const openingStockEquityValue = openingStockEquityItems.reduce(
            (acc, item) => acc + (item.price || 0) * (item.quantity || 0),
            0
        );

        const totalOwnersCapital = allTimeManualCapital + openingStockEquityValue;
        const totalEquity = retainedEarnings + totalOwnersCapital - allTimeManualDrawings;
        const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;

        const openingStockEquityDetails = openingStockEquityItems.map(item => ({
            id: `opening_stock_${item.id}`,
            description: `Opening Stock: ${item.name} (${item.quantity} units @ ${item.price})`,
            amount: (item.price || 0) * (item.quantity || 0),
            date: item.createdAt ? new Date(item.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        }));

        const equityDetails = {
            "Owner's Capital (Cash Injections)": manualCapital,
            ...(openingStockEquityValue > 0 ? { "Owner's Capital (Opening Stock Equity)": openingStockEquityDetails } : {}),
            "Owner's Drawings": manualDrawings,
            "Dividends Paid": manualDividends,
        };

        
        // --- CASH FLOW STATEMENT (Period Specific) ---
        const periodPaymentsIn = filteredJobOrders.flatMap(jo => (jo.payments || []).map(p => {
            const conv = convertToBaseCurrency(p.amount, (p as any).currency || jo.currency, currency, exchangeRates, (p as any).exchangeRate || jo.exchangeRate);
            return {
                ...p,
                amount: conv.baseAmount,
                originalAmount: conv.originalAmount,
                originalCurrency: conv.originalCurrency,
                isConverted: conv.isConverted,
            };
        })).filter(p => isDateInPeriod(p.date, periodInterval));

        const cashInflowsByCategory = periodPaymentsIn.reduce((acc, p) => {
            if (!acc[p.method]) { acc[p.method] = 0; }
            acc[p.method] += p.amount;
            return acc;
        }, {} as Record<string, number>);

        const totalCashInFromOps = Object.values(cashInflowsByCategory).reduce((sum, amount) => sum + amount, 0);

        // Period Cash Outflows for Stock Purchases (Paid FOR_STOCK Requisitions)
        const forStockPurchaseRequests = filteredRequests.filter(req => isForStockPurchase(req));
        const periodForStockItems: any[] = [];
        let periodForStockCashOut = 0;

        forStockPurchaseRequests.forEach(req => {
            const payments = (req as any).payments || [];
            if (payments.length > 0) {
                const paidInPeriod = payments.filter((p: any) => isDateInPeriod(p.date, periodInterval));
                paidInPeriod.forEach((p: any) => {
                    const conv = convertToBaseCurrency(p.amount, p.currency || req.currency, currency, exchangeRates, p.exchangeRate || req.exchangeRate);
                    periodForStockCashOut += conv.baseAmount;
                    periodForStockItems.push({
                        date: p.date,
                        description: `Stock Purchase: ${req.description || req.purchaseOrderNumber || 'Inventory Restock'}`,
                        amount: conv.baseAmount,
                        vendorName: (req as any).vendorName || 'Supplier'
                    });
                });
            } else if (req.paymentStatus === 'Fully Paid' && isDateInPeriod(req.date, periodInterval)) {
                const conv = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
                periodForStockCashOut += conv.baseAmount;
                periodForStockItems.push({
                    date: req.date,
                    description: `Stock Purchase: ${req.description || req.purchaseOrderNumber || 'Inventory Restock'}`,
                    amount: conv.baseAmount,
                    vendorName: (req as any).vendorName || 'Supplier'
                });
            }
        });

        const totalCashOutFromOps = 
            filteredRequests
                .filter(req => !isFromStockIssue(req) && (isOperatingExpenseRequest(req) || isCostOfSalesRequest(req)))
                .reduce((acc, item) => acc + convertToBaseCurrency(item.totalCost, item.currency, currency, exchangeRates, item.exchangeRate).baseAmount, 0) +
            periodForStockCashOut +
            periodManualCostOfSales + 
            periodManualOpEx;
            
        const netCashFromOperations = totalCashInFromOps - totalCashOutFromOps - periodManualTaxPayable; // Tax is a cash outflow from operations

        // Cash Flow from Investing Activities
        const purchaseOfPPE = filteredRequests
            .filter(req => isCapexRequest(req) && !(req as any).saleDetails)
            .reduce((sum, req) => sum + convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate).baseAmount, 0);
            
        const proceedsFromSaleOfAssets = allRequests
            .filter(req => (req as any).saleDetails && isDateInPeriod((req as any).saleDetails.saleDate, periodInterval))
            .reduce((sum, req) => {
                const rawSale = (req as any).saleDetails?.salePrice || 0;
                const conv = convertToBaseCurrency(rawSale, (req as any).saleDetails?.currency || req.currency, currency, exchangeRates, req.exchangeRate);
                return sum + conv.baseAmount;
            }, 0);
        
        const cashFlowInvesting = {
            outflows: { 'Purchase of Property, Plant & Equipment': purchaseOfPPE },
            inflows: { 'Proceeds from Sale of Assets': proceedsFromSaleOfAssets, 'Investment Income': periodManualInvestmentIncome }
        };

        const totalInvestingInflows = Object.values(cashFlowInvesting.inflows).reduce((s, a) => s + a, 0);
        const totalInvestingOutflows = Object.values(cashFlowInvesting.outflows).reduce((s, a) => s + a, 0);
        const netCashFromInvesting = totalInvestingInflows - totalInvestingOutflows;
        
        // Cash Flow from Financing Activities
        const periodLoanInflows = manualShortTermLoans.filter(l => l.amount > 0 && isDateInPeriod(l.date, periodInterval)).reduce((s,i) => s + i.amount, 0) + manualLongTermLoans.filter(l => l.amount > 0 && isDateInPeriod(l.date, periodInterval)).reduce((s,i) => s + i.amount, 0);
        const periodCapitalInflows = manualCapital.filter(c => isDateInPeriod(c.date, periodInterval)).reduce((s,i) => s + i.amount, 0);
        const periodLoanRepayments = manualShortTermLoans.filter(l => l.amount < 0 && isDateInPeriod(l.date, periodInterval)).reduce((s,i) => s + i.amount, 0) + manualLongTermLoans.filter(l => l.amount < 0 && isDateInPeriod(l.date, periodInterval)).reduce((s,i) => s + i.amount, 0);
        const periodDrawingsOutflows = manualDrawings.filter(d => isDateInPeriod(d.date, periodInterval)).reduce((s,i) => s + i.amount, 0);
        const periodDividendsOutflows = manualDividends.filter(d => isDateInPeriod(d.date, periodInterval)).reduce((s,i) => s + i.amount, 0);
        
        const cashFlowFinancing = {
            inflows: {
                'Proceeds from Loans': periodLoanInflows,
                "Owner's Capital Injection": periodCapitalInflows,
            },
            outflows: {
                'Repayment of Loan Principal': Math.abs(periodLoanRepayments),
                'Interest Paid': periodManualInterestEx,
                "Owner's Drawings": periodDrawingsOutflows,
                'Dividends Paid': periodDividendsOutflows,
            }
        };

        const totalFinancingInflows = Object.values(cashFlowFinancing.inflows).reduce((s, a) => s + a, 0);
        const totalFinancingOutflows = Object.values(cashFlowFinancing.outflows).reduce((s, a) => s + a, 0);
        const netCashFromFinancing = totalFinancingInflows - totalFinancingOutflows;
        
        const netIncreaseInCash = netCashFromOperations + netCashFromInvesting + netCashFromFinancing;

        const cashCostOfSalesByCategory: Record<string, { total: number; items: any[] }> = {};
        Object.entries(costOfSalesByCategory).forEach(([k, v]) => {
            const cashItems = v.items.filter((it: any) => !isFromStockIssue(it.originalData || it));
            if (cashItems.length > 0) {
                const total = cashItems.reduce((s, it) => s + (it.amount || 0), 0);
                cashCostOfSalesByCategory[k] = { total, items: cashItems };
            }
        });

        const cashOnlyOperatingExpensesByCategory: Record<string, { total: number; items: any[] }> = {};
        Object.entries(cashOperatingExpensesByCategory).forEach(([k, v]) => {
            const cashItems = v.items.filter((it: any) => !isFromStockIssue(it.originalData || it));
            if (cashItems.length > 0) {
                const total = cashItems.reduce((s, it) => s + (it.amount || 0), 0);
                cashOnlyOperatingExpensesByCategory[k] = { total, items: cashItems };
            }
        });
        
        const allOperatingOutflows = { 
            ...cashCostOfSalesByCategory, 
            ...cashOnlyOperatingExpensesByCategory, 
            ...(periodForStockCashOut > 0 ? {
                'Inventory & Stock Purchases': {
                    total: periodForStockCashOut,
                    items: periodForStockItems
                }
            } : {}),
            'Taxes Paid': { total: periodManualTaxPayable, items: [] } 
        };

        const cashFlowData = {
            operatingInflows: cashInflowsByCategory,
            operatingInflowItems: periodPaymentsIn.map(p => ({ date: p.date, description: `Payment for Job #${jobOrders.find(jo => jo.payments?.some(payment => payment.id === p.id))?.jobOrderNumber}`, amount: p.amount })),
            operatingOutflows: allOperatingOutflows,
            totalOperatingInflows: totalCashInFromOps,
            totalOperatingOutflows: totalCashOutFromOps + periodManualTaxPayable,
            netFromOperations: netCashFromOperations,
            investing: cashFlowInvesting,
            investingOutflowItems: filteredRequests.filter(req => isCapexRequest(req) && !(req as any).saleDetails).map(req => ({ date: req.date, description: req.description, amount: req.totalCost })),
            investingInflowItems: [
                ...allRequests.filter(req => (req as any).saleDetails && isWithinInterval(new Date((req as any).saleDetails.saleDate), periodInterval)).map(req => ({ date: (req as any).saleDetails.saleDate, description: `Sale of ${req.description}`, amount: (req as any).saleDetails.salePrice })),
                ...manualInvestmentIncome.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({ date: i.date, description: i.description, amount: i.amount })),
            ],
            netFromInvesting: netCashFromInvesting,
            financing: cashFlowFinancing,
            financingInflowItems: [
                ...manualCapital.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Capital: ${i.description}`})),
                ...manualShortTermLoans.filter(l => l.amount > 0 && isWithinInterval(new Date(l.date), periodInterval)).map(i => ({...i, description: `Loan: ${i.description}`})),
                ...manualLongTermLoans.filter(l => l.amount > 0 && isWithinInterval(new Date(l.date), periodInterval)).map(i => ({...i, description: `Loan: ${i.description}`})),
            ],
             financingOutflowItems: [
                ...manualDrawings.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Drawings: ${i.description}`})),
                ...manualDividends.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Dividend: ${i.description}`})),
                ...manualInterestExpense.filter(i => isWithinInterval(new Date(i.date), periodInterval)).map(i => ({...i, description: `Interest: ${i.description}`})),
                ...manualShortTermLoans.filter(l => l.amount < 0 && isWithinInterval(new Date(l.date), periodInterval)).map(i => ({...i, description: `Repayment: ${i.description}`, amount: Math.abs(i.amount)})),
                ...manualLongTermLoans.filter(l => l.amount < 0 && isWithinInterval(new Date(l.date), periodInterval)).map(i => ({...i, description: `Repayment: ${i.description}`, amount: Math.abs(i.amount)})),
            ],
            netFromFinancing: netCashFromFinancing,
            netIncreaseInCash: netIncreaseInCash,
            openingBalance: cashAndBank - netIncreaseInCash,
            closingBalance: cashAndBank,
        };

        const financialSummary = {
            totalRevenue, costOfSales, grossProfit, operatingExpenses, operatingProfit, netProfit, gainLossOnDisposal,
            accountsReceivable, inventoryValue, cashBalance: cashAndBank, nonCurrentAssets: totalNonCurrentAssets, totalAssets,
            accountsPayable, 
            totalCurrentLiabilities: currentLiabilities,
            totalNonCurrentLiabilities: nonCurrentLiabilities,
            totalLiabilities, 
            ownersCapital: totalOwnersCapital,
            ownersCapitalCash: allTimeManualCapital,
            openingStockEquity: openingStockEquityValue,
            drawings: allTimeManualDrawings,
            retainedEarnings,
            totalEquity,
            totalLiabilitiesAndEquity, 
            taxExpense,
            profitBeforeTax,
            interestExpense: periodManualInterestEx,
            bankOverdraft
        };

        return { 
            financialSummary, revenueData, costOfSalesByCategory, operatingExpensesByCategory, 
            otherIncomeAndExpenses,
            nonCurrentAssetsByCategory, accountsReceivableDetails, inventoryDetails, accountsPayableDetails, 
            otherCurrentLiabilitiesDetails, nonCurrentLiabilitiesDetails, equityDetails,
            cashFlowData, manualAssetItems, fixedAssetsData
        };

    }, [jobOrders, requests, inventory, inventoryCategories, date, expenseCategories, manualCash, manualCapital, manualDrawings, manualOperatingExpenses, manualCostOfSales, manualAccruedExpenses, manualTaxPayable, manualShortTermLoans, manualLongTermLoans, manualLeaseLiabilities, manualDeferredTaxes, manualInvestmentIncome, manualInterestExpense, manualDividends, currency, exchangeRates]);
    
    const currencyFormatter = (amount: number) => {
        try {
            return new Intl.NumberFormat("en-US", { style: "currency", currency: currency }).format(amount);
        } catch (e) {
              console.error("Application error:", e);
            return `${currency}${amount.toFixed(2)}`;
        }
    };

    const displayDate = date?.to ? `${format(date.from!, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : date?.from ? format(date.from, "LLL dd, y") : format(new Date(), "MMMM dd, yyyy");
    
    const handleExport = async (type: 'pdf' | 'csv' | 'word', report: 'income' | 'balance' | 'cashflow') => {
        if (!loggedInUser?.businessId) {
            toast({ title: 'Error', description: 'Could not identify business to save the export.', variant: 'destructive' });
            return;
        }
    
        setIsExporting(true);
    
        const reportTitleMap = {
            income: 'Income Statement (Profit or Loss)',
            balance: 'Statement of Financial Position (Balance Sheet)',
            cashflow: 'Cash Flow Statement (Direct Method)'
        };
        const reportTitle = reportTitleMap[report];
        const fileName = `${reportTitle.split(' ')[0]}-${new Date().toISOString().split('T')[0]}`;
    
        try {
            let blob;
            let mimeType;
            let fileExtension;
    
            if (type === 'pdf') {
                const headerHtml = `
                    <div style="text-align: center; margin-bottom: 20px; padding: 0 20px;">
                        <h1 style="font-size: 24px; font-weight: bold;">${businessProfile?.name || 'Your Company'}</h1>
                        <p style="font-size: 12px;">${businessProfile?.address || ''}</p>
                        <h2 style="font-size: 18px; font-weight: bold; margin-top: 20px;">${reportTitle}</h2>
                        <p style="font-size: 14px;">For the period ${displayDate}</p>
                    </div>
                `;
    
                const reportMap = {
                    income: { summary: incomeStatementRef, details: incomeStatementDetailsRef },
                    balance: { summary: balanceSheetRef, details: balanceSheetDetailsRef },
                    cashflow: { summary: cashFlowRef, details: cashFlowDetailsRef },
                };
    
                const summaryRef = reportMap[report].summary;
                const detailsRef = reportMap[report].details;
    
                if (summaryRef.current && detailsRef.current) {
                    const tempContainer = document.createElement('div');
                    tempContainer.innerHTML = `
                        ${headerHtml}
                        <h3 style="font-size: 16px; font-weight: bold; margin-top: 20px; padding: 0 20px;">Summary</h3>
                        ${summaryRef.current.innerHTML}
                        <hr style="margin: 20px 0;" />
                        <h3 style="font-size: 16px; font-weight: bold; padding: 0 20px;">Details</h3>
                        ${detailsRef.current.innerHTML}
                    `;
                    document.body.appendChild(tempContainer);
    
                    const canvas = await html2canvas(tempContainer, { scale: 2 });
                    document.body.removeChild(tempContainer);
    
                    const imgData = canvas.toDataURL('image/png');
                    const pdf = new jsPDF('p', 'mm', 'a4');
                    const pdfWidth = pdf.internal.pageSize.getWidth();
                    const imgProps = pdf.getImageProperties(imgData);
                    const imgHeight = (imgProps.height * pdfWidth) / imgProps.width;
                    
                    let heightLeft = imgHeight;
                    let position = 0;
                    
                    pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                    heightLeft -= pdf.internal.pageSize.getHeight();
    
                    while (heightLeft > 0) {
                        position = heightLeft - imgHeight;
                        pdf.addPage();
                        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
                        heightLeft -= pdf.internal.pageSize.getHeight();
                    }
    
                    blob = pdf.output('blob');
                    mimeType = 'application/pdf';
                    fileExtension = 'pdf';
                }
            } else { // CSV or Word
                let data: (string | number)[][] = [];
                const headerRows: (string | number)[][] = [
                    [businessProfile?.name || 'Your Company'],
                    [reportTitle],
                    [`For the period ${displayDate}`],
                    [] // Empty row for spacing
                ];
                
                const formatForExcel = (value: number) => value.toFixed(2);
                
                if (report === 'income') {
                     data = [
                        ["SUMMARY"],
                        ["Descriptions", `Amount (${currency})`, `Amount (${currency})`],
                        ["Revenue", "", financialSummary.totalRevenue.toFixed(2)],
                        ["Cost of Sales", `(${financialSummary.costOfSales.toFixed(2)})`, ""],
                        ["Gross Profit", "", financialSummary.grossProfit.toFixed(2)],
                        ["Operating Expenses", `(${financialSummary.operatingExpenses.toFixed(2)})`, ""],
                        ["Operating Profit", "", financialSummary.operatingProfit.toFixed(2)],
                    ];
                    if (financialSummary.gainLossOnDisposal !== 0) {
                        data.push([
                            financialSummary.gainLossOnDisposal > 0 ? 'Gain on Asset Disposal' : 'Loss on Asset Disposal',
                            "",
                            financialSummary.gainLossOnDisposal.toFixed(2)
                        ]);
                    }
                    if (totalManualInvestmentIncome > 0) {
                        data.push(["Investment Income/Interest", "", totalManualInvestmentIncome.toFixed(2)]);
                    }
                     if (financialSummary.interestExpense > 0) {
                        data.push(["Interest Expense", `(${financialSummary.interestExpense.toFixed(2)})`, ""]);
                    }
                    data.push(["Profit Before Tax", "", financialSummary.profitBeforeTax.toFixed(2)]);
                    if (financialSummary.taxExpense > 0) {
                        data.push(["Tax Expense", `(${financialSummary.taxExpense.toFixed(2)})`, ""]);
                    }
                    data.push(["Net Profit", "", financialSummary.netProfit.toFixed(2)]);
                    
                    data.push([]); // Spacer
                    data.push(["DETAILS"]);
                    data.push(["Revenue Details"]);
                    data.push(["Date", "Customer", "Description", "Amount"]);
                    revenueData.forEach(item => data.push([formatSafeDate(item.date), item.customerName, item.description || '', item.amount.toFixed(2)]));
                    data.push([]);

                    data.push(["Cost of Sales Details"]);
                    Object.entries(costOfSalesByCategory).forEach(([category, { items }]) => {
                        data.push([category]);
                        data.push(["Date", "Vendor", "Description", "Amount"]);
                        items.forEach(item => data.push([formatSafeDate(item.date), item.vendorName, item.description, item.amount.toFixed(2)]));
                    });
                    data.push([]);
                    
                    data.push(["Operating Expenses Details"]);
                    Object.entries(operatingExpensesByCategory).forEach(([category, { items }]) => {
                        data.push([category]);
                        data.push(["Date", "Vendor", "Description", "Amount"]);
                        items.forEach(item => data.push([formatSafeDate(item.date), item.vendorName, item.description, item.amount.toFixed(2)]));
                    });
                    data.push([]);

                    data.push(["Other Income & Expenses Details"]);
                     Object.entries(otherIncomeAndExpenses).forEach(([key, detailData]) => {
                        if (detailData.items.length > 0) {
                            data.push([key.replace(/([A-Z])/g, ' $1').trim()]);
                            data.push(["Date", "Description", "Amount"]);
                            (detailData.items as any[]).forEach(item => data.push([formatSafeDate(item.date), item.description, item.amount.toFixed(2)]));
                        }
                    });

                } else if (report === 'balance') {
                     data = [
                        ["SUMMARY"],
                        ["ASSETS"],
                        ["Current Assets"],
                        ["Cash and Bank", financialSummary.cashBalance.toFixed(2)],
                        ["Accounts Receivable", financialSummary.accountsReceivable.toFixed(2)],
                        ["Inventory", financialSummary.inventoryValue.toFixed(2)],
                        ["Total Current Assets", (financialSummary.cashBalance + financialSummary.accountsReceivable + financialSummary.inventoryValue).toFixed(2)],
                        [],
                        ["Non-Current Assets"],
                        ...Object.entries(nonCurrentAssetsByCategory).map(([category, {total}]) => [category, total.toFixed(2)]),
                        ["Total Non-Current Assets", financialSummary.nonCurrentAssets.toFixed(2)],
                        ["TOTAL ASSETS", financialSummary.totalAssets.toFixed(2)],
                        [],
                        ["LIABILITIES & EQUITY"],
                        ["Current Liabilities"],
                        ["Accounts Payable", financialSummary.accountsPayable.toFixed(2)],
                         ...Object.entries(otherCurrentLiabilitiesDetails).flatMap(([key, items]) => items.length > 0 ? [[key, items.reduce((s,i)=>s+i.amount,0).toFixed(2)]] : []),
                        ["Total Current Liabilities", financialSummary.totalCurrentLiabilities.toFixed(2)],
                        [],
                        ["Non-Current Liabilities"],
                         ...Object.entries(nonCurrentLiabilitiesDetails).flatMap(([key, items]) => items.length > 0 ? [[key, items.reduce((s,i)=>s+i.amount,0).toFixed(2)]] : []),
                        ["Total Non-Current Liabilities", financialSummary.totalNonCurrentLiabilities.toFixed(2)],
                        ["TOTAL LIABILITIES", financialSummary.totalLiabilities.toFixed(2)],
                        [],
                        ["Equity"],
                        ["Owner's Capital (Cash Injections)", financialSummary.ownersCapitalCash.toFixed(2)],
                        ...(financialSummary.openingStockEquity > 0 ? [["Owner's Capital (Opening Stock Equity)", financialSummary.openingStockEquity.toFixed(2)]] : []),
                        ["Owner's Capital (Total)", financialSummary.ownersCapital.toFixed(2)],
                        ["Owner's Drawings", `(${financialSummary.drawings.toFixed(2)})`],
                        ["Retained Earnings", financialSummary.retainedEarnings.toFixed(2)],
                        ["TOTAL EQUITY", financialSummary.totalEquity.toFixed(2)],
                        ["TOTAL LIABILITIES & EQUITY", financialSummary.totalLiabilitiesAndEquity.toFixed(2)],
                    ];
                     data.push([]);
                    data.push(["DETAILS"]);
                    data.push(["Accounts Receivable Details"]);
                    data.push(["Date", "Customer", "Job Order #", "Balance Due"]);
                    accountsReceivableDetails.forEach(item => data.push([formatSafeDate(item.date), item.customerName, item.jobOrderNumber, item.balanceDue.toFixed(2)]));
                    data.push([]);

                    data.push(["Inventory Details"]);
                    data.push(["Item Name", "Quantity", "Unit Price", "Total Value"]);
                    inventoryDetails.forEach(item => data.push([item.name, item.quantity, item.price.toFixed(2), item.totalValue.toFixed(2)]));
                    data.push([]);

                    data.push(["Non-Current Asset Details"]);
                     Object.entries(nonCurrentAssetsByCategory).forEach(([category, { items }]) => {
                        data.push([category]);
                        data.push(["Date", "Description", "Net Book Value"]);
                        items.forEach(item => data.push([formatSafeDate(item.date), item.description, (item.netBookValue || item.amount).toFixed(2)]));
                    });
                    data.push([]);

                    data.push(["Accounts Payable Details"]);
                    data.push(["Date", "Vendor", "Description", "Balance Due"]);
                    accountsPayableDetails.forEach(item => data.push([formatSafeDate(item.date), item.vendorName, item.description, item.balanceDue.toFixed(2)]));
                    data.push([]);

                    data.push(["Other Liability Details"]);
                    Object.entries(otherCurrentLiabilitiesDetails).concat(Object.entries(nonCurrentLiabilitiesDetails)).forEach(([key, items]) => {
                        if (items.length > 0) {
                            data.push([key]);
                            data.push(["Date", "Description", "Amount"]);
                            items.forEach(item => data.push([formatSafeDate(item.date), item.description, item.amount.toFixed(2)]));
                        }
                    });
                     data.push([]);

                    data.push(["Equity Movement Details"]);
                     Object.entries(equityDetails).forEach(([key, items]) => {
                        if (items.length > 0) {
                            data.push([key]);
                            data.push(["Date", "Description", "Amount"]);
                            items.forEach(item => data.push([formatSafeDate(item.date), item.description, item.amount.toFixed(2)]));
                        }
                    });

                } else if (report === 'cashflow') {
                     data = [
                        ["SUMMARY"],
                        ["Cash Flow from Operating Activities"],
                        ["Cash received from customers", cashFlowData.totalOperatingInflows.toFixed(2)],
                        ["Cash paid to suppliers and employees", `(${cashFlowData.totalOperatingOutflows.toFixed(2)})`],
                        ["Net cash from operating activities", "", cashFlowData.netFromOperations.toFixed(2)],
                        [],
                        ["Cash Flow from Investing Activities"],
                        ...Object.entries(cashFlowData.investing.inflows).map(([desc, amount]) => [desc, amount.toFixed(2)]),
                        ...Object.entries(cashFlowData.investing.outflows).map(([desc, amount]) => [desc, `(${(amount as number).toFixed(2)})`]),
                        ["Net cash from investing activities", "", cashFlowData.netFromInvesting.toFixed(2)],
                        [],
                        ["Cash Flow from Financing Activities"],
                        ...Object.entries(cashFlowData.financing.inflows).map(([desc, amount]) => [desc, amount.toFixed(2)]),
                        ...Object.entries(cashFlowData.financing.outflows).map(([desc, amount]) => [desc, `(${(amount as number).toFixed(2)})`]),
                        ["Net cash from financing activities", "", cashFlowData.netFromFinancing.toFixed(2)],
                        [],
                        ["Net increase in cash", "", cashFlowData.netIncreaseInCash.toFixed(2)],
                        ["Cash at beginning of period", "", cashFlowData.openingBalance.toFixed(2)],
                        ["Cash at end of period", "", cashFlowData.closingBalance.toFixed(2)],
                    ];
                    data.push([]);
                    data.push(["DETAILS"]);
                    data.push(["Operating Activities Details"]);
                    data.push(["Date", "Description", "Amount"]);
                    cashFlowData.operatingInflowItems.forEach(item => data.push([formatSafeDate(item.date), item.description, item.amount.toFixed(2)]));
                    Object.entries(cashFlowData.operatingOutflows).forEach(([category, { total }]) => data.push([format(new Date(), "PPP"), category, `(${total.toFixed(2)})`]));
                    data.push([]);
                    
                    data.push(["Investing Activities Details"]);
                    data.push(["Date", "Description", "Amount"]);
                    cashFlowData.investingInflowItems.forEach(item => data.push([formatSafeDate(item.date), item.description || '', item.amount.toFixed(2)]));
                    cashFlowData.investingOutflowItems.forEach(item => data.push([formatSafeDate(item.date), item.description || '', `(${item.amount.toFixed(2)})`]));
                    data.push([]);

                    data.push(["Financing Activities Details"]);
                    data.push(["Date", "Description", "Amount"]);
                    cashFlowData.financingInflowItems.forEach(item => data.push([formatSafeDate(item.date), item.description || '', item.amount.toFixed(2)]));
                    cashFlowData.financingOutflowItems.forEach(item => data.push([formatSafeDate(item.date), item.description || '', `(${item.amount.toFixed(2)})`]));
                }

                if (type === 'csv') {
                    const csvContent = Papa.unparse(headerRows.concat(data));
                    blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                    mimeType = 'text/csv';
                    fileExtension = 'csv';
                } else { // Word
                    const tableHtml = Papa.unparse(data, { header: false });
                    let htmlContent = `<html><head><title>${reportTitle}</title></head><body>`;
                    htmlContent += `
                        <div style="text-align: center; margin-bottom: 20px;">
                            <h1 style="font-size: 24px; font-weight: bold;">${businessProfile?.name || 'Your Company'}</h1>
                            <h2 style="font-size: 18px; font-weight: bold; margin-top: 20px;">${reportTitle}</h2>
                            <p style="font-size: 14px;">For the period ${displayDate}</p>
                        </div>
                    `;
                    htmlContent += `<table border="1" style="border-collapse: collapse; width: 100%;">`;
                    const rows = Papa.parse(tableHtml).data as string[][];
                    rows.forEach(row => {
                        htmlContent += '<tr>';
                        row.forEach(cell => {
                            const isNumeric = !isNaN(parseFloat(cell)) || (cell.startsWith('(') && cell.endsWith(')'));
                            htmlContent += `<td style="padding: 5px; text-align: ${isNumeric ? 'right' : 'left'};">${cell}</td>`;
                        });
                        htmlContent += '</tr>';
                    });
                    htmlContent += `</table></body></html>`;

                    blob = new Blob([htmlContent], { type: 'application/msword' });
                    mimeType = 'application/msword';
                    fileExtension = 'doc';
                }
            }
    
            if (blob) {
                const file = new File([blob], `${fileName}.${fileExtension}`, { type: mimeType });
                const filePath = `generated_documents/${file.name}`;
                await uploadFile(loggedInUser.businessId, 'generated_documents', file, () => {});
                const url = await getPublicUrl(loggedInUser.businessId, filePath);
                sessionStorage.setItem('pdfUrl', url);
                sessionStorage.setItem('returnPath', pathname);
                router.push('/pdf-viewer');
            }
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsExporting(false);
        }
    };
    
    const renderAdjustmentCategory = (
        title: string,
        category: AdjustmentCategory,
        items: ManualAdjustment[],
        total: number,
        description?: string
    ) => {
        return (
            <div>
                <div className="flex justify-between items-center mb-2">
                    <h4 className="font-semibold">{title}</h4>
                    <Button size="sm" variant="outline" onClick={() => handleOpenAdjustmentDialog(category, null)}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Add
                    </Button>
                </div>
                 {description && <p className="text-xs text-muted-foreground mb-2">{description}</p>}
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
    
    const allManualIds = useMemo(() => {
        const ids = new Set<string>();
        [
            manualCash, manualCapital, manualDrawings, manualOperatingExpenses,
            manualCostOfSales, manualAccruedExpenses, manualTaxPayable,
            manualShortTermLoans, manualLongTermLoans, manualLeaseLiabilities,
            manualDeferredTaxes, manualInvestmentIncome, manualAssetItems,
            manualInterestExpense, manualDividends
        ].forEach(list => list.forEach(item => ids.add(item.id)));
        return Array.from(ids);
    }, [
        manualCash, manualCapital, manualDrawings, manualOperatingExpenses,
        manualCostOfSales, manualAccruedExpenses, manualTaxPayable,
        manualShortTermLoans, manualLongTermLoans, manualLeaseLiabilities,
        manualDeferredTaxes, manualInvestmentIncome, manualAssetItems,
        manualInterestExpense, manualDividends
    ]);

    const getSelectionColumns = useMemo(() => {
      const baseColumns = getJournalColumns({
        currency,
        loggedInUser,
        handleOpenEntryDialog: () => {},
        handleOpenPrintDialog: () => {},
        handleDeleteEntry: () => {},
        handlePreviewEntry: () => {},
        handleMoveToRequisitions: () => {},
        disabledIds: allManualIds,
      });
  
      return baseColumns.filter(col => col.id !== 'actions');
    }, [currency, loggedInUser, allManualIds]);

     const getAssetSelectionColumns = useMemo(() => {
        const baseColumns = getFixedAssetsColumns(currency, () => {}, () => {}, allManualIds);
        return baseColumns.filter(col => col.id !== 'actions');
    }, [currency, allManualIds]);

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
                                    <p className="font-bold text-md pt-2">Assets</p>
                                    {renderAdjustmentCategory("Cash or Funds in Bank", 'cash', manualCash, totalManualCash)}
                                    <Separator />
                                    <p className="font-bold text-md pt-2">Current Liabilities</p>
                                    {renderAdjustmentCategory("Accrued Expenses", 'accruedExpenses', manualAccruedExpenses, totalManualAccruedExpenses, "e.g., Salaries incurred but not yet paid.")}
                                    {renderAdjustmentCategory("VAT/WHT/PAYE Payable", 'taxPayable', manualTaxPayable, totalManualTaxPayable)}
                                    <Separator />
                                    <p className="font-bold text-md pt-2">Non-Current Liabilities</p>
                                    {renderAdjustmentCategory("Lease Liabilities", 'leaseLiabilities', manualLeaseLiabilities, totalManualLeaseLiabilities)}
                                    {renderAdjustmentCategory("Deferred Taxes", 'deferredTaxes', manualDeferredTaxes, totalManualDeferredTaxes)}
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
                                    <Separator/>
                                    {renderAdjustmentCategory("Investment Income/Interest", 'investmentIncome', manualInvestmentIncome, totalManualInvestmentIncome)}
                                    <Separator />
                                    {renderAdjustmentCategory("Interest Expense on Loans", 'interestExpense', manualInterestExpense, totalManualInterestExpense)}
                                </AccordionContent>
                            </AccordionItem>
                            <AccordionItem value="item-3">
                                <AccordionTrigger>
                                    <span className="text-lg font-semibold">Cashflow Adjustment</span>
                                </AccordionTrigger>
                                <AccordionContent className="pt-4 space-y-4">
                                    {renderAdjustmentCategory("Owner's Capital", 'capital', manualCapital, totalManualCapital, "Positive amounts for injections.")}
                                    <Separator />
                                    {renderAdjustmentCategory("Owner's Drawings", 'drawings', manualDrawings, totalManualDrawings, "Use positive numbers for withdrawals.")}
                                    <Separator />
                                    {renderAdjustmentCategory("Dividends Paid", 'dividends', manualDividends, totalManualDividends, "Record dividends paid to shareholders.")}
                                    <Separator />
                                    {renderAdjustmentCategory("Short-term Loans", 'shortTermLoans', manualShortTermLoans, totalManualShortTermLoans, "Positive for loans received, negative for principal repaid.")}
                                    <Separator />
                                    {renderAdjustmentCategory("Long-term Loans", 'longTermLoans', manualLongTermLoans, totalManualLongTermLoans, "Positive for loans received, negative for principal repaid.")}
                                </AccordionContent>
                            </AccordionItem>
                        </Accordion>
                    </CardHeader>
                </Card>
            </div>

            <Tabs defaultValue="income-statement">
                <TabsList className="mb-4 grid w-full grid-cols-3">
                    <TabsTrigger value="income-statement">
                        <span className="md:hidden">Profit/Loss</span>
                        <span className="hidden md:inline">Income Statement</span>
                    </TabsTrigger>
                    <TabsTrigger value="balance-sheet">
                        <span className="md:hidden">Balance Sheet</span>
                        <span className="hidden md:inline">Statement of Financial Position</span>
                    </TabsTrigger>
                    <TabsTrigger value="cash-flow">
                        <span className="md:hidden">Cashflow</span>
                        <span className="hidden md:inline">Cash Flow Statement</span>
                    </TabsTrigger>
                </TabsList>
                
                <TabsContent value="income-statement">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Income Statement (Profit or Loss)</CardTitle>
                                <CardDescription>For the period {displayDate}</CardDescription>
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" disabled={isExporting}>
                                        {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4" />}
                                        Export
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                    <DropdownMenuItem onSelect={() => handleExport('pdf', 'income')}>as PDF</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('csv', 'income')}>as Excel (CSV)</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('word', 'income')}>as Word</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </CardHeader>
                        <CardContent>
                            <Tabs defaultValue="summary">
                                <TabsList className="mb-4">
                                    <TabsTrigger value="summary">Summary</TabsTrigger>
                                    <TabsTrigger value="details">Details</TabsTrigger>
                                </TabsList>
                                <TabsContent value="summary" ref={incomeStatementRef}>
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
                                            {Object.entries(operatingExpensesByCategory).map(([category, { total }]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-8">{category}</TableCell>
                                                    <TableCell className="text-right">({currencyFormatter(total)})</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="font-bold border-t">
                                                <TableCell>Operating {financialSummary.operatingProfit >= 0 ? 'Profit' : 'Loss'}</TableCell>
                                                <TableCell></TableCell>
                                                <TableCell className={cn("text-right border-t-2 border-b-2 border-black", financialSummary.operatingProfit < 0 && 'text-destructive')}>{currencyFormatter(financialSummary.operatingProfit)}</TableCell>
                                            </TableRow>
                                            {(financialSummary.gainLossOnDisposal !== 0 || otherIncomeAndExpenses.investmentIncome.total > 0 || otherIncomeAndExpenses.interestExpense.total > 0) && (
                                                <TableRow><TableCell className="font-semibold pt-4">Other Income & Expenses</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            )}
                                            {otherIncomeAndExpenses.gainLossOnDisposal.total !== 0 && (
                                                <TableRow>
                                                    <TableCell className="pl-8">{otherIncomeAndExpenses.gainLossOnDisposal.total > 0 ? 'Gain' : 'Loss'} on Asset Disposal</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(otherIncomeAndExpenses.gainLossOnDisposal.total)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            )}
                                            {otherIncomeAndExpenses.investmentIncome.total > 0 && (
                                                <TableRow>
                                                    <TableCell className="pl-8">Investment Income/Interest</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(otherIncomeAndExpenses.investmentIncome.total)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            )}
                                            {otherIncomeAndExpenses.interestExpense.total > 0 && (
                                                <TableRow>
                                                    <TableCell className="pl-8">Interest Expense</TableCell>
                                                    <TableCell className="text-right">({currencyFormatter(otherIncomeAndExpenses.interestExpense.total)})</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            )}
                                            <TableRow className="font-bold border-t">
                                                <TableCell>{financialSummary.profitBeforeTax >= 0 ? 'Profit' : 'Loss'} Before Tax</TableCell>
                                                <TableCell></TableCell>
                                                <TableCell className={cn("text-right", financialSummary.profitBeforeTax < 0 && 'text-destructive')}>{currencyFormatter(financialSummary.profitBeforeTax)}</TableCell>
                                            </TableRow>
                                            {financialSummary.taxExpense > 0 && (
                                                 <TableRow>
                                                    <TableCell className="pl-8">Tax Expense</TableCell>
                                                    <TableCell className="text-right">({currencyFormatter(financialSummary.taxExpense)})</TableCell>
                                                    <TableCell></TableCell>
                                                 </TableRow>
                                            )}
                                             <TableRow className="font-bold border-t">
                                                <TableCell>Net {financialSummary.netProfit >= 0 ? 'Profit' : 'Loss'}</TableCell>
                                                <TableCell></TableCell>
                                                <TableCell className={cn("text-right border-t-2 border-b-2 border-black", financialSummary.netProfit < 0 && 'text-destructive')}>{currencyFormatter(financialSummary.netProfit)}</TableCell>
                                            </TableRow>
                                        </TableBody>
                                    </Table>
                                </TabsContent>
                                <TabsContent value="details" className="space-y-6" ref={incomeStatementDetailsRef}>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Revenue Details</h3>
                                         <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{revenueData.map((item, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.customerName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right"><div>{currencyFormatter(item.amount)}</div>{item.isConverted && typeof item.originalAmount === 'number' && !isNaN(item.originalAmount) && (<div className="text-[10px] text-muted-foreground">{getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}</div>)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Revenue</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.totalRevenue)}</TableCell></TableRow></TableFooter></Table>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Cost of Sales Details</h3>
                                         {Object.entries(costOfSalesByCategory).map(([category, { items, total }]) => (<div key={category} className="mb-6"><h4 className="text-md font-semibold mb-2">{category}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{items.map((item: any, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right"><div>{currencyFormatter(item.amount)}</div>{item.isConverted && typeof item.originalAmount === 'number' && !isNaN(item.originalAmount) && (<div className="text-[10px] text-muted-foreground">{getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}</div>)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total</TableCell><TableCell className="text-right font-bold">{currencyFormatter(total)}</TableCell></TableRow></TableFooter></Table></div>))}
                                         <div className="font-bold text-right pt-4 border-t-2">Total Cost of Sales: {currencyFormatter(financialSummary.costOfSales)}</div>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Operating Expenses Details</h3>
                                         {Object.entries(operatingExpensesByCategory).map(([category, { items, total }]) => (<div key={category} className="mb-6"><h4 className="text-md font-semibold mb-2">{category}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{items.map((item: any, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right"><div>{currencyFormatter(item.amount)}</div>{item.isConverted && typeof item.originalAmount === 'number' && !isNaN(item.originalAmount) && (<div className="text-[10px] text-muted-foreground">{getCurrencySymbol(item.originalCurrency)}{item.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}</div>)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total</TableCell><TableCell className="text-right font-bold">{currencyFormatter(total)}</TableCell></TableRow></TableFooter></Table></div>))}
                                        <div className="font-bold text-right pt-4 border-t-2">Total Operating Expenses: {currencyFormatter(financialSummary.operatingExpenses)}</div>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-semibold mb-2">Other Income & Expenses Details</h3>
                                        {Object.entries(otherIncomeAndExpenses).map(([key, data]) => (
                                            data.items.length > 0 && <div key={key} className="mb-6"><h4 className="text-md font-semibold mb-2 capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{(data.items as any[]).map((item, i) => (<TableRow key={i}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>))}</TableBody><TableFooter><TableRow><TableCell colSpan={2} className="font-bold text-right">Total</TableCell><TableCell className="font-bold text-right">{currencyFormatter(data.total)}</TableCell></TableRow></TableFooter></Table></div>
                                        ))}
                                    </div>
                                </TabsContent>
                            </Tabs>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="balance-sheet">
                     <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Statement of Financial Position (Balance Sheet)</CardTitle>
                                <CardDescription>As at {format(date?.to || new Date(), "MMMM dd, yyyy")}</CardDescription>
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" disabled={isExporting}>
                                        {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4" />}
                                        Export
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                    <DropdownMenuItem onSelect={() => handleExport('pdf', 'balance')}>as PDF</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('csv', 'balance')}>as Excel (CSV)</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('word', 'balance')}>as Word</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </CardHeader>
                        <CardContent>
                            <Tabs defaultValue="summary">
                                <TabsList className="mb-4">
                                    <TabsTrigger value="summary">Summary</TabsTrigger>
                                    <TabsTrigger value="details">Details</TabsTrigger>
                                </TabsList>
                                <TabsContent value="summary" ref={balanceSheetRef}>
                                    <Table>
                                        <TableBody>
                                            <TableRow className="bg-muted/50 font-bold"><TableCell colSpan={3}>ASSETS</TableCell></TableRow>
                                            <TableRow><TableCell className="font-semibold pl-8">Current Assets</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Cash and Bank</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance)}</TableCell></TableRow>
                                            {manualCash.map(item => (<TableRow key={item.id}><TableCell className="pl-16 italic">{item.description}</TableCell><TableCell className="text-right italic">{currencyFormatter(item.amount)}</TableCell><TableCell></TableCell></TableRow>))}
                                            <TableRow><TableCell className="pl-12">Accounts Receivable</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Inventory</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Assets</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.cashBalance + financialSummary.accountsReceivable + financialSummary.inventoryValue)}</TableCell></TableRow>
                                            
                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Non-Current Assets</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            {Object.entries(nonCurrentAssetsByCategory).map(([category, {total}]) => (
                                                <TableRow key={category}>
                                                    <TableCell className="pl-12">{category}</TableCell>
                                                    <TableCell className="text-right">{currencyFormatter(total)}</TableCell>
                                                    <TableCell></TableCell>
                                                </TableRow>
                                            ))}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Non-Current Assets</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.nonCurrentAssets)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Assets</TableCell><TableCell></TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalAssets)}</TableCell></TableRow>
                                            
                                            <TableRow className="bg-muted/50 font-bold mt-4"><TableCell colSpan={3}>LIABILITIES AND EQUITY</TableCell></TableRow>
                                            
                                            <TableRow><TableCell className="font-semibold pl-8">Current Liabilities</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Accounts Payable</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow>
                                            {Object.entries(otherCurrentLiabilitiesDetails).map(([key, items]) => items.length > 0 && <TableRow key={key}><TableCell className="pl-12 italic">{key}</TableCell><TableCell></TableCell><TableCell className="text-right italic">{currencyFormatter(items.reduce((s, i) => s + i.amount, 0))}</TableCell></TableRow>)}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Current Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalCurrentLiabilities)}</TableCell></TableRow>

                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Non-Current Liabilities</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            {Object.entries(nonCurrentLiabilitiesDetails).map(([key, items]) => items.length > 0 && <TableRow key={key}><TableCell className="pl-12 italic">{key}</TableCell><TableCell></TableCell><TableCell className="text-right italic">{currencyFormatter(items.reduce((s, i) => s + i.amount, 0))}</TableCell></TableRow>)}
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Non-Current Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.totalNonCurrentLiabilities)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Liabilities</TableCell><TableCell></TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilities)}</TableCell></TableRow>

                                            <TableRow><TableCell className="font-semibold pl-8 pt-4">Equity</TableCell><TableCell></TableCell><TableCell></TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Owner's Capital</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.ownersCapital)}</TableCell></TableRow>
                                            {financialSummary.openingStockEquity > 0 && (
                                                <TableRow><TableCell className="pl-16 italic text-muted-foreground text-xs">↳ Opening Stock Equity</TableCell><TableCell></TableCell><TableCell className="text-right italic text-muted-foreground text-xs">{currencyFormatter(financialSummary.openingStockEquity)}</TableCell></TableRow>
                                            )}
                                            <TableRow><TableCell className="pl-12">Retained Earnings</TableCell><TableCell></TableCell><TableCell className="text-right">{currencyFormatter(financialSummary.retainedEarnings)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-12">Drawings</TableCell><TableCell></TableCell><TableCell className="text-right">({currencyFormatter(financialSummary.drawings)})</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell className="pl-8">Total Equity</TableCell><TableCell></TableCell><TableCell className="text-right border-b-2 border-black">{currencyFormatter(financialSummary.totalEquity)}</TableCell></TableRow>

                                            <TableRow className="font-bold"><TableCell>Total Liabilities and Equity</TableCell><TableCell></TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(financialSummary.totalLiabilitiesAndEquity)}</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                </TabsContent>
                                <TabsContent value="details" className="space-y-6" ref={balanceSheetDetailsRef}>
                                     <div><h3 className="text-lg font-semibold mb-2">Accounts Receivable Details</h3><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Customer</TableHead><TableHead>Job Order #</TableHead><TableHead className="text-right">Balance Due</TableHead></TableRow></TableHeader><TableBody>{accountsReceivableDetails.map(item => <TableRow key={item.id}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.customerName}</TableCell><TableCell>{item.jobOrderNumber}</TableCell><TableCell className="text-right"><div>{currencyFormatter(item.balanceDue)}</div>{item.isConverted && typeof item.originalBilled === 'number' && !isNaN(item.originalBilled) && (<div className="text-[10px] text-muted-foreground">{getCurrencySymbol(item.originalCurrency)}{((item as any).originalBalanceDue ?? item.originalBilled).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}</div>)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Accounts Receivable</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.accountsReceivable)}</TableCell></TableRow></TableFooter></Table></div>
                                    <div><h3 className="text-lg font-semibold mb-2">Inventory Details</h3><Table><TableHeader><TableRow><TableHead>Item Name</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit Price</TableHead><TableHead className="text-right">Total Value</TableHead></TableRow></TableHeader><TableBody>{inventoryDetails.map(item => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell className="text-right">{item.quantity}</TableCell><TableCell className="text-right">{currencyFormatter(item.price)}</TableCell><TableCell className="text-right">{currencyFormatter(item.totalValue)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Inventory Value</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.inventoryValue)}</TableCell></TableRow></TableFooter></Table></div>
                                     <div><h3 className="text-lg font-semibold mb-2">Non-Current Asset Details</h3>{Object.entries(nonCurrentAssetsByCategory).map(([category, { items, total }]) => (<div key={category} className="mb-4"><h4 className="text-md font-semibold mb-2">{category}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Net Book Value</TableHead></TableRow></TableHeader><TableBody>{items.map((item: any, index: number) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.netBookValue || item.amount)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={2} className="text-right font-bold">Total</TableCell><TableCell className="text-right font-bold">{currencyFormatter(total)}</TableCell></TableRow></TableFooter></Table></div>))}</div>
                                     <div><h3 className="text-lg font-semibold mb-2">Accounts Payable Details</h3><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Vendor</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Balance Due</TableHead></TableRow></TableHeader><TableBody>{accountsPayableDetails.map(item => <TableRow key={item.id}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.vendorName}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right"><div>{currencyFormatter(item.balanceDue)}</div>{item.isConverted && typeof item.originalCost === 'number' && !isNaN(item.originalCost) && (<div className="text-[10px] text-muted-foreground">{getCurrencySymbol(item.originalCurrency)}{item.originalCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.originalCurrency}</div>)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={3} className="text-right font-bold">Total Accounts Payable</TableCell><TableCell className="text-right font-bold">{currencyFormatter(financialSummary.accountsPayable)}</TableCell></TableRow></TableFooter></Table></div>
                                     <div><h3 className="text-lg font-semibold mb-2">Other Liability Details</h3>{Object.entries(otherCurrentLiabilitiesDetails).map(([key, items]) => items.length > 0 && <div key={key} className="mb-4"><h4 className="text-md font-semibold mb-2">{key}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{items.map(item => <TableRow key={item.id}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}</TableBody></Table></div>)}{Object.entries(nonCurrentLiabilitiesDetails).map(([key, items]) => items.length > 0 && <div key={key} className="mb-4"><h4 className="text-md font-semibold mb-2">{key}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{items.map(item => <TableRow key={item.id}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}</TableBody></Table></div>)}</div>
                                     <div><h3 className="text-lg font-semibold mb-2">Equity Movement Details</h3>{Object.entries(equityDetails).map(([key, items]) => items.length > 0 && <div key={key} className="mb-4"><h4 className="text-md font-semibold mb-2">{key}</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{items.map(item => <TableRow key={item.id}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}</TableBody></Table></div>)}</div>
                                </TabsContent>
                            </Tabs>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="cash-flow">
                     <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle>Cash Flow Statement (Direct Method)</CardTitle>
                                <CardDescription>For the period {displayDate}</CardDescription>
                            </div>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" disabled={isExporting}>
                                        {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4" />}
                                        Export
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent>
                                    <DropdownMenuItem onSelect={() => handleExport('pdf', 'cashflow')}>as PDF</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('csv', 'cashflow')}>as Excel (CSV)</DropdownMenuItem>
                                    <DropdownMenuItem onSelect={() => handleExport('word', 'cashflow')}>as Word</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </CardHeader>
                        <CardContent>
                            <Tabs defaultValue="summary">
                                <TabsList className="mb-4">
                                    <TabsTrigger value="summary">Summary</TabsTrigger>
                                    <TabsTrigger value="details">Details</TabsTrigger>
                                </TabsList>
                                <TabsContent value="summary" ref={cashFlowRef}>
                                    <Table>
                                        <TableBody>
                                            <TableRow className="font-semibold"><TableCell colSpan={2}>Cash Flow from Operating Activities</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Inflows from Operations</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.totalOperatingInflows)}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Outflows from Operations</TableCell><TableCell className="text-right">({currencyFormatter(cashFlowData.totalOperatingOutflows)})</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell>Net Cash Flow from Operating Activities</TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(cashFlowData.netFromOperations)}</TableCell></TableRow>
                                            <TableRow className="font-semibold pt-4"><TableCell colSpan={2}>Cash Flow from Investing Activities</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Inflows from Investing</TableCell><TableCell className="text-right">{currencyFormatter(Object.values(cashFlowData.investing.inflows).reduce((s, a) => s + a, 0))}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Outflows from Investing</TableCell><TableCell className="text-right">({currencyFormatter(Object.values(cashFlowData.investing.outflows).reduce((s, a) => s + a, 0))})</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell>Net Cash Flow from Investing Activities</TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(cashFlowData.netFromInvesting)}</TableCell></TableRow>
                                            <TableRow className="font-semibold pt-4"><TableCell colSpan={2}>Cash Flow from Financing Activities</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Inflows from Financing</TableCell><TableCell className="text-right">{currencyFormatter(Object.values(cashFlowData.financing.inflows).reduce((s:number, a:any) => s + a, 0))}</TableCell></TableRow>
                                            <TableRow><TableCell className="pl-8">Cash Outflows from Financing</TableCell><TableCell className="text-right">({currencyFormatter(Object.values(cashFlowData.financing.outflows).reduce((s:number, a:any) => s + a, 0))})</TableCell></TableRow>
                                            <TableRow className="font-bold border-t"><TableCell>Net Cash Flow from Financing Activities</TableCell><TableCell className="text-right border-t-2 border-b-2 border-black">{currencyFormatter(cashFlowData.netFromFinancing)}</TableCell></TableRow>
                                            <TableRow className="border-t font-semibold"><TableCell>Net increase in cash</TableCell><TableCell className="text-right font-semibold">{currencyFormatter(cashFlowData.netIncreaseInCash)}</TableCell></TableRow>
                                            <TableRow><TableCell className="">Cash at beginning of period</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.openingBalance)}</TableCell></TableRow>
                                            <TableRow className="font-bold border-t-2 border-b-2 border-black"><TableCell>Cash at end of period</TableCell><TableCell className="text-right">{currencyFormatter(cashFlowData.closingBalance)}</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                </TabsContent>
                                <TabsContent value="details" className="space-y-6" ref={cashFlowDetailsRef}>
                                     <div><h3 className="text-lg font-semibold mb-2">Operating Activities</h3><h4 className="font-semibold mb-2">Cash Inflows</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{cashFlowData.operatingInflowItems.map((item, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}</TableBody><TableFooter><TableRow><TableCell colSpan={2} className="font-bold">Total Operating Inflows</TableCell><TableCell className="text-right font-bold">{currencyFormatter(cashFlowData.totalOperatingInflows)}</TableCell></TableRow></TableFooter></Table><h4 className="font-semibold mb-2 mt-4">Cash Outflows</h4><Table><TableHeader><TableRow><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{Object.entries(cashFlowData.operatingOutflows).map(([category, { total }]) => (<TableRow key={category}><TableCell>{category}</TableCell><TableCell className="text-right">({currencyFormatter(total)})</TableCell></TableRow>))}</TableBody><TableFooter><TableRow><TableCell className="font-bold">Total Operating Outflows</TableCell><TableCell className="text-right font-bold">({currencyFormatter(cashFlowData.totalOperatingOutflows)})</TableCell></TableRow></TableFooter></Table></div>
                                     <div><h3 className="text-lg font-semibold mb-2">Investing Activities</h3><h4 className="font-semibold mb-2">Cash Inflows</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{cashFlowData.investingInflowItems.map((item, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>)}</TableBody></Table><h4 className="font-semibold mb-2 mt-4">Cash Outflows</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{cashFlowData.investingOutflowItems.map((item, index) => <TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">({currencyFormatter(item.amount)})</TableCell></TableRow>)}</TableBody></Table></div>
                                     <div><h3 className="text-lg font-semibold mb-2">Financing Activities</h3><h4 className="font-semibold mb-2">Cash Inflows</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{cashFlowData.financingInflowItems.map((item, index) => (<TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">{currencyFormatter(item.amount)}</TableCell></TableRow>))}</TableBody></Table><h4 className="font-semibold mb-2 mt-4">Cash Outflows</h4><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{cashFlowData.financingOutflowItems.map((item, index) => (<TableRow key={index}><TableCell>{formatSafeDate(item.date)}</TableCell><TableCell>{item.description}</TableCell><TableCell className="text-right">({currencyFormatter(item.amount)})</TableCell></TableRow>))}</TableBody></Table></div>
                                </TabsContent>
                            </Tabs>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
            
            <Dialog open={isAdjustmentDialogOpen} onOpenChange={setIsAdjustmentDialogOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            {editingAdjustment?.id?.toString().startsWith('manual_') ? 'Add' : 'Edit'} Manual Entry
                        </DialogTitle>
                         <DialogDescription>
                            Manually add or edit an item for your financial statements.
                        </DialogDescription>
                    </DialogHeader>
                    {editingAdjustment && (
                        <div className="py-4 space-y-4">
                             <div className="space-y-2">
                                <Label htmlFor="adj-date">Date</Label>
                                <Input
                                    id="adj-date"
                                    type="date"
                                    value={editingAdjustment.date}
                                    onChange={(e) => setEditingAdjustment(prev => ({...prev!, date: e.target.value}))}
                                />
                            </div>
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
                    <DialogFooter className="flex-col sm:flex-row sm:justify-between items-center">
                        <div className="flex gap-2 w-full sm:w-auto justify-start">
                             <Button variant="secondary" onClick={() => setIsAssetSelectOpen(true)}>
                                <Building className="mr-2 h-4 w-4" /> Select from Assets
                            </Button>
                             <Button variant="secondary" onClick={() => setIsJournalSelectOpen(true)}>
                                <BookOpen className="mr-2 h-4 w-4" /> Select from Journal
                            </Button>
                        </div>
                        <div className="flex gap-2 self-end pt-4 sm:pt-0">
                            <Button variant="outline" onClick={() => setIsAdjustmentDialogOpen(false)}>Cancel</Button>
                            <Button onClick={handleSaveAdjustment}>Save Entry</Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isJournalSelectOpen} onOpenChange={setIsJournalSelectOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>Select from General Journal</DialogTitle>
                        <DialogDescription>Select an entry to add as an adjustment.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                       <DataTable
                            columns={getSelectionColumns}
                            data={generalJournalLedgerEntries}
                        >
                            <DataTableToolbar
                                deleteActionLabel="Select Entry"
                                onDelete={(selectedIds) => {
                                    if (selectedIds.length === 1) {
                                        const selectedEntry = generalJournalLedgerEntries.find(entry => entry.id === selectedIds[0]);
                                        if (selectedEntry) {
                                            handleSelectJournalEntry(selectedEntry);
                                        }
                                    } else {
                                        toast({
                                            title: "Please select one entry",
                                            variant: "destructive"
                                        })
                                    }
                                }}
                            />
                        </DataTable>
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={() => setIsJournalSelectOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

             <Dialog open={isAssetSelectOpen} onOpenChange={setIsAssetSelectOpen}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader>
                        <DialogTitle>Select from Assets</DialogTitle>
                        <DialogDescription>Select a non-current asset to add as an adjustment.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                       <DataTable
                            columns={getAssetSelectionColumns}
                            data={fixedAssetsData}
                        >
                            <DataTableToolbar
                                deleteActionLabel="Select Asset"
                                onDelete={(selectedIds) => {
                                    if (selectedIds.length === 1) {
                                        const selectedAsset = fixedAssetsData.find(asset => asset.id === selectedIds[0]);
                                        if (selectedAsset) {
                                            handleSelectAsset(selectedAsset);
                                        }
                                    } else {
                                        toast({
                                            title: "Please select one asset",
                                            variant: "destructive"
                                        })
                                    }
                                }}
                            />
                        </DataTable>
                    </div>
                     <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAssetSelectOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}


    

    

