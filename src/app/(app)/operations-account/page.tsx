
"use client";

import { useMemo, useState, useRef, useEffect } from "react";
import { format, startOfMonth, endOfMonth, isWithinInterval } from "date-fns";
import Papa from "papaparse";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { PageHeader } from "@/components/page-header";
import { useSettings } from "@/hooks/use-settings";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { PlusCircle, FileSpreadsheet, Printer, Trash2, Loader2, ArrowUpCircle, ArrowDownCircle, Search, Calendar as CalendarIcon, FileText, X, ArrowRightLeft, MoreHorizontal, CheckCircle, FileDown, Store } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { printHtmlElement } from '@/lib/print-utils';
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PrintableRequest } from "@/components/printable-request";
import { Request } from "@/lib/types";
import { useRouter, usePathname } from "next/navigation";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { DateRange } from "react-day-picker";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SUPPORTED_CURRENCIES, getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

export default function OperationsAccountPage() {
    const { 
        requests, 
        operationsTransactions, 
        jobOrders,
        currency, 
        exchangeRates,
        loggedInUser, 
        addOperationsTransaction, 
        deleteOperationsTransaction,
        addRequest,
        deleteRequest,
        operationsAccountNotificationCount,
    } = useSettings();
    
    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();

    const [isInflowDialogOpen, setIsInflowDialogOpen] = useState(false);
    const [isOutflowDialogOpen, setIsOutflowDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    
    const [inflowDesc, setInflowDesc] = useState("");
    const [inflowAmount, setInflowAmount] = useState(0);
    const [inflowCurrency, setInflowCurrency] = useState<string>(currency || 'NGN');
    const [inflowDate, setInflowDate] = useState(new Date().toISOString().split('T')[0]);

    const [outflowDesc, setOutflowDesc] = useState("");
    const [outflowAmount, setOutflowAmount] = useState(0);
    const [outflowCurrency, setOutflowCurrency] = useState<string>(currency || 'NGN');
    const [outflowDate, setOutflowDate] = useState(new Date().toISOString().split('T')[0]);
    const [outflowVendor, setOutflowVendor] = useState("");

    useEffect(() => {
        if (currency) {
            setInflowCurrency(currency);
            setOutflowCurrency(currency);
        }
    }, [currency]);

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [requisitionToPrint, setRequisitionToPrint] = useState<Request | null>(null);
    const [isVendorMode, setIsVendorMode] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const printRef = useRef<HTMLDivElement>(null);

    // Filter & Search State
    const [searchQuery, setSearchQuery] = useState("");
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(new Date()),
        to: endOfMonth(new Date()),
    });

    // Opening Balance State
    const [manualOpeningBalance, setManualOpeningBalance] = useState<number>(0);

    // Helpers to classify requests
    const isForStockReq = (r: Request) =>
      r.requestAssociation === "FOR_STOCK" ||
      (!r.requestAssociation && (r.jobOrderId === "FOR_STOCK" || Boolean(r.isPurchaseForStock)));

    const isFromStockReq = (r: Request) => {
      if (isForStockReq(r)) return false;
      return (
        r.requestAssociation === "FROM_STOCK" ||
        r.jobOrderId === "FROM_STOCK" ||
        Boolean(r.isStockRequisition) ||
        Boolean((r as any).isInitialStockIssue)
      );
    };

    // 1. Compile all raw transactions with universal base-currency conversion
    const allTransactions = useMemo(() => {
        // A. Debits (Outflows) - ONLY (General Expenses and For Stock) where payments have been made
        // Exclude all From Stock store issuances (0 expenditure)
        const expenditures: {
            id: string;
            date: string;
            description: string;
            debit: number;
            credit: number;
            type: 'Request';
            originalData: Request;
            originalCurrency?: string;
            originalAmount?: number;
            isConverted?: boolean;
            conversionRate?: number;
        }[] = [];

        (requests || []).forEach(r => {
            // Must not be From Stock store issuance
            if (isFromStockReq(r)) return;
            // Must not be Rejected
            if (r.status === 'Rejected') return;
            // Must not be excluded from Requisitions / Requests (e.g. Asset Register Only)
            if (r.excludeFromRequisitions) return;

            // Check if it is an Asset request
            const isAsset =
                r.requestAssociation === 'NON_CURRENT_ASSET' ||
                r.expenseCategoryId === 'MANUAL_ASSET' ||
                r.expenditureType === 'CAPEX' ||
                r.expenseCategoryName?.toLowerCase().includes('non-current asset') ||
                r.expenseCategoryName?.toLowerCase().includes('fixed asset');
            if (isAsset && r.excludeFromRequisitions) return;

            // Must have been explicitly moved/added to Operations Account
            if (r.operationsAccountStatus !== 'Added') return;

            // Calculate confirmed paid amount (partial or full)
            const paymentsList = r.payments || [];
            const paymentsSum = paymentsList.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
            let totalPaid = paymentsSum;
            if (totalPaid === 0) {
                if (typeof (r as any).amountPaid === 'number' && (r as any).amountPaid > 0) {
                    totalPaid = (r as any).amountPaid;
                } else if (r.paymentStatus === 'Fully Paid') {
                    totalPaid = Number(r.totalCost) || 0;
                }
            }

            // Only appear as Debit (Outflow) if company has fully or partly paid
            if (totalPaid > 0) {
                const rCurrency = r.currency || currency || 'NGN';
                const conv = convertToBaseCurrency(totalPaid, rCurrency, currency, exchangeRates, r.exchangeRate);

                const latestPaymentDate = paymentsList.length > 0
                    ? paymentsList[paymentsList.length - 1].date
                    : r.date;

                const isFull = r.paymentStatus === 'Fully Paid' || (r.totalCost && totalPaid >= r.totalCost);
                const statusBadge = isFull ? 'Fully Paid' : 'Part Payment';
                const associationBadge = isAsset
                    ? 'Non-Current Asset (CAPEX)'
                    : isForStockReq(r)
                        ? 'For Stock Restock'
                        : 'General Expense';

                const fxNote = conv.isConverted
                    ? ` [${conv.formattedOriginal} @ 1 ${conv.originalCurrency} = ${currency}${conv.rate.toLocaleString()}]`
                    : '';

                expenditures.push({
                    id: r.id,
                    date: latestPaymentDate,
                    description: `${r.description || associationBadge} (PO #${r.purchaseOrderNumber || r.id.slice(0, 6)}) - ${statusBadge}${fxNote}`,
                    debit: conv.baseAmount,
                    credit: 0,
                    type: 'Request',
                    originalData: r,
                    originalCurrency: conv.originalCurrency,
                    originalAmount: conv.originalAmount,
                    isConverted: conv.isConverted,
                    conversionRate: conv.rate,
                });
            }
        });

        // B. Credits (Inflows) - Confirmed Client Invoices (where money hit the account)
        const invoiceInflows: {
            id: string;
            date: string;
            description: string;
            debit: number;
            credit: number;
            type: 'Invoice';
            originalData: any;
            originalCurrency?: string;
            originalAmount?: number;
            isConverted?: boolean;
            conversionRate?: number;
        }[] = [];

        (jobOrders || []).forEach(jo => {
            const joTotal = jo.finalCost && jo.finalCost > 0
                ? jo.finalCost
                : (jo.items || []).reduce((acc, i) => acc + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);

            const paymentsList = jo.payments || [];
            const paymentsSum = paymentsList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

            let confirmedAmount = paymentsSum;
            if (confirmedAmount === 0 && (jo.paymentStatus === 'Fully Paid' || (jo as any).isTreated === true)) {
                confirmedAmount = joTotal;
            }

            // Only include if confirmed money hit the account of the organization
            if (confirmedAmount > 0) {
                const joCurrency = jo.currency || currency || 'NGN';
                const conv = convertToBaseCurrency(confirmedAmount, joCurrency, currency, exchangeRates, jo.exchangeRate);

                const latestPaymentDate = paymentsList.length > 0
                    ? paymentsList[paymentsList.length - 1].date
                    : (jo.treatedAt || jo.date);

                const isFull = (jo.paymentStatus === 'Fully Paid' || confirmedAmount >= joTotal) && joTotal > 0;
                const statusLabel = isFull ? 'Fully Paid' : 'Part Payment';

                const fxNote = conv.isConverted
                    ? ` [${conv.formattedOriginal} @ 1 ${conv.originalCurrency} = ${currency}${conv.rate.toLocaleString()}]`
                    : '';

                invoiceInflows.push({
                    id: `inv_${jo.id}`,
                    date: latestPaymentDate,
                    description: `Invoice #${jo.jobOrderNumber || jo.id.slice(0, 6)} - ${jo.customerName} (${statusLabel})${fxNote}`,
                    debit: 0,
                    credit: conv.baseAmount,
                    type: 'Invoice',
                    originalData: jo,
                    originalCurrency: conv.originalCurrency,
                    originalAmount: conv.originalAmount,
                    isConverted: conv.isConverted,
                    conversionRate: conv.rate,
                });
            }
        });

        // C. Operations Transactions (Manual floats or direct operations entries)
        const manualOpsTransactions: {
            id: string;
            date: string;
            description: string;
            debit: number;
            credit: number;
            type: 'Inflow' | 'Outflow';
            originalData: any;
            originalCurrency?: string;
            originalAmount?: number;
            isConverted?: boolean;
            conversionRate?: number;
        }[] = [];

        (operationsTransactions || []).forEach(t => {
            // Check if this transaction is an auto-posted duplicate of a requisition already present in expenditures
            const alreadyInExpenditures = expenditures.some(exp => {
                const po = exp.originalData.purchaseOrderNumber;
                return po && t.description && t.description.toLowerCase().includes(po.toLowerCase());
            });

            if (alreadyInExpenditures) {
                // Skip duplicate auto-posted transaction so the requisition is not double-counted or conflicting
                return;
            }

            const isOutflow = t.type === 'Outflow' || 
                t.description?.toLowerCase().startsWith('disbursed') || 
                t.description?.toLowerCase().includes('disbursed (part)') || 
                t.description?.toLowerCase().includes('disbursed (full)') || 
                t.description?.toLowerCase().startsWith('outflow');

            const tCurrency = (t as any).currency || currency || 'NGN';
            const conv = convertToBaseCurrency(t.amount, tCurrency, currency, exchangeRates, (t as any).exchangeRate);

            const fxNote = conv.isConverted && !t.description?.includes(conv.originalCurrency)
                ? ` [${conv.formattedOriginal} @ 1 ${conv.originalCurrency} = ${currency}${conv.rate.toLocaleString()}]`
                : '';

            manualOpsTransactions.push({
                id: t.id,
                date: t.date,
                description: `${t.description}${fxNote}`,
                debit: isOutflow ? conv.baseAmount : 0,
                credit: isOutflow ? 0 : conv.baseAmount,
                type: (isOutflow ? 'Outflow' : 'Inflow') as 'Inflow' | 'Outflow',
                originalData: t,
                originalCurrency: conv.originalCurrency,
                originalAmount: conv.originalAmount,
                isConverted: conv.isConverted,
                conversionRate: conv.rate,
            });
        });

        return [...expenditures, ...invoiceInflows, ...manualOpsTransactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [requests, jobOrders, operationsTransactions, currency, exchangeRates]);

    // Function to calculate the actual balance brought forward from history
    const handleBroughtForward = () => {
        if (!dateRange?.from) {
            toast({ title: "Select a range first", description: "Pick a start date to calculate the balance prior to it.", variant: "destructive" });
            return;
        }
        const fromDate = new Date(dateRange.from);
        fromDate.setHours(0, 0, 0, 0);

        const priorTransactions = allTransactions.filter(t => new Date(t.date) < fromDate);
        const bfBalance = priorTransactions.reduce((acc, t) => acc + (t.credit - t.debit), 0);
        
        setManualOpeningBalance(bfBalance);
        toast({ title: "Balance Brought Forward", description: `Opening balance set to ${currency}${bfBalance.toFixed(2)} based on previous history.` });
    };

    // 2. Filter and calculate running balance for displayed rows
    const { displayedRows, totals } = useMemo(() => {
        const filtered = allTransactions.filter(row => {
            const matchesSearch = row.description.toLowerCase().includes(searchQuery.toLowerCase());
            let matchesDate = true;
            if (dateRange?.from) {
                const rowDate = new Date(row.date);
                const from = new Date(dateRange.from);
                from.setHours(0, 0, 0, 0);
                const to = dateRange.to ? new Date(dateRange.to) : new Date(dateRange.from);
                const toDate = new Date(to);
                toDate.setHours(23, 59, 59, 999);
                matchesDate = isWithinInterval(rowDate, { start: from, end: toDate });
            }
            return matchesSearch && matchesDate;
        });

        let running = manualOpeningBalance;
        const rowsWithBalance = filtered.map(row => {
            running += (row.credit - row.debit);
            return { ...row, balance: running };
        });

        const periodInflow = filtered.reduce((acc, row) => acc + row.credit, 0);
        const periodOutflow = filtered.reduce((acc, row) => acc + row.debit, 0);

        return { 
            displayedRows: rowsWithBalance, 
            totals: { inflow: periodInflow, outflow: periodOutflow, balance: running } 
        };
    }, [allTransactions, searchQuery, dateRange, manualOpeningBalance]);

    const handleAddInflow = async () => {
        if (!inflowDesc || inflowAmount <= 0 || !loggedInUser) return;
        setIsSaving(true);
        try {
            const conv = convertToBaseCurrency(inflowAmount, inflowCurrency, currency, exchangeRates);
            await addOperationsTransaction({
                date: new Date(inflowDate).toISOString(),
                description: inflowDesc,
                amount: inflowAmount,
                type: 'Inflow',
                userId: loggedInUser.id,
                currency: inflowCurrency,
                exchangeRate: conv.rate,
                originalAmount: inflowAmount,
            });
            toast({ title: "Inflow Recorded", description: "The funds have been added to the account." });
            setIsInflowDialogOpen(false);
            setInflowDesc(""); setInflowAmount(0);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleAddOutflow = async () => {
        if (!outflowDesc || outflowAmount <= 0 || !loggedInUser) return;
        setIsSaving(true);
        try {
            const conv = convertToBaseCurrency(outflowAmount, outflowCurrency, currency, exchangeRates);
            await addOperationsTransaction({
                date: new Date(outflowDate).toISOString(),
                description: outflowVendor ? `${outflowDesc} (${outflowVendor})` : outflowDesc,
                amount: outflowAmount,
                type: 'Outflow',
                userId: loggedInUser.id,
                currency: outflowCurrency,
                exchangeRate: conv.rate,
                originalAmount: outflowAmount,
            });
            toast({ title: "Outflow Recorded", description: "The expenditure has been posted." });
            setIsOutflowDialogOpen(false);
            setOutflowDesc(""); setOutflowAmount(0); setOutflowVendor("");
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteRow = async (row: any) => {
        try {
            if (row.type === 'Inflow' || row.type === 'Outflow') {
                await deleteOperationsTransaction(row.id);
                toast({ title: "Transaction Deleted", variant: "destructive" });
            } else if (row.type === 'Invoice') {
                toast({
                    title: "Invoice Record",
                    description: "Client invoice payment confirmations are managed from the Accountant Workflow Desk.",
                });
            } else {
                await deleteRequest(row.id);
                toast({ title: "Transaction Deleted", variant: "destructive" });
            }
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        }
    };

    const handleExportExcel = async () => {
        if (!loggedInUser?.businessId) return;
        
        const data = displayedRows.map(row => ({
            "Date": format(new Date(row.date), 'yyyy-MM-dd'),
            "Particulars": row.description,
            "Debit (Outflow)": row.debit > 0 ? row.debit.toFixed(2) : "",
            "Credit (Inflow)": row.credit > 0 ? row.credit.toFixed(2) : "",
            "Balance": row.balance.toFixed(2)
        }));

        // Add opening balance row at start
        data.unshift({
            "Date": dateRange?.from ? format(new Date(dateRange.from), 'yyyy-MM-dd') : "",
            "Particulars": "OPENING BALANCE",
            "Debit (Outflow)": "",
            "Credit (Inflow)": "",
            "Balance": manualOpeningBalance.toFixed(2)
        });

        const csv = Papa.unparse(data);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const fileName = `Operations_Account_Statement_${format(new Date(), 'yyyy-MM-dd')}.csv`;
        
        try {
            const file = new File([blob], fileName, { type: 'text/csv' });
            await uploadFile(loggedInUser.businessId, 'generated_documents', file, () => {});
            const url = await getPublicUrl(loggedInUser.businessId, `generated_documents/${fileName}`);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Export Failed", description: error.message, variant: "destructive" });
        }
    };

    const handlePrintExpenditure = (req: Request) => {
        setIsVendorMode(false);
        setRequisitionToPrint(req);
        setIsPrintDialogOpen(true);
    };

    const handlePrintDocument = () => {
        if (!printRef.current || !requisitionToPrint) return;
        const docTitle = `expenditure-${requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0, 7)}`;
        printHtmlElement(printRef.current, docTitle);
    };

    const handleGeneratePdf = async () => {
        if (!printRef.current || !requisitionToPrint || !loggedInUser?.businessId) return;
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
            const pdfBlob = pdf.output('blob');
            const fileName = `expenditure-${requisitionToPrint.id.substring(0, 7)}.pdf`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, `generated_documents/${fileName}`);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingPdf(false);
            setIsPrintDialogOpen(false);
        }
    };

    return (
        <div className="space-y-8">
            <PageHeader title="Operations Account" description="Track account inflows and expenditures for full transparency.">
                {operationsAccountNotificationCount > 0 && (
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Completed requests awaiting ledger posting">
                        <CheckCircle className="h-3.5 w-3.5 text-emerald-600 animate-pulse" />
                        <span>{operationsAccountNotificationCount} Pending Postings</span>
                    </Badge>
                )}
            </PageHeader>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-primary/5 border-primary/20">
                    <CardHeader className="pb-2">
                        <CardDescription>Closing Balance</CardDescription>
                        <CardTitle className="text-3xl">{currency}{totals.balance.toFixed(2)}</CardTitle>
                    </CardHeader>
                </Card>
                <Card className="bg-green-500/5 border-green-500/20">
                    <CardHeader className="pb-2">
                        <CardDescription>Range Inflow (Credits)</CardDescription>
                        <CardTitle className="text-3xl text-green-600">+{currency}{totals.inflow.toFixed(2)}</CardTitle>
                    </CardHeader>
                </Card>
                <Card className="bg-red-500/5 border-red-500/20">
                    <CardHeader className="pb-2">
                        <CardDescription>Range Outflow (Debits)</CardDescription>
                        <CardTitle className="text-3xl text-red-600">-{currency}{totals.outflow.toFixed(2)}</CardTitle>
                    </CardHeader>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                        <div className="flex-1">
                            <CardTitle>Account Statement</CardTitle>
                            <CardDescription>Viewing transactions for {dateRange?.from ? format(dateRange.from, 'MMM yyyy') : 'selected period'}.</CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                            <div className="relative flex-1 min-w-[200px]">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input 
                                    placeholder="Search particulars..." 
                                    className="pl-9 h-9" 
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                            
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" size="sm" className="h-9 justify-start text-left font-normal min-w-[240px]">
                                        <CalendarIcon className="mr-2 h-4 w-4" />
                                        {dateRange?.from ? (
                                            dateRange.to ? (
                                                <>
                                                    {format(dateRange.from, "LLL dd, y")} -{" "}
                                                    {format(dateRange.to, "LLL dd, y")}
                                                </>
                                            ) : (
                                                format(dateRange.from, "LLL dd, y")
                                            )
                                        ) : (
                                            <span>Pick a date range</span>
                                        )}
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-auto p-0" align="end">
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={dateRange?.from}
                                        selected={dateRange}
                                        onSelect={setDateRange}
                                        numberOfMonths={2}
                                    />
                                </PopoverContent>
                            </Popover>

                            <div className="flex items-center gap-2 border rounded-md px-2 h-9">
                                <Label htmlFor="opening-bal" className="text-xs whitespace-nowrap text-muted-foreground">Opening Bal:</Label>
                                <Input 
                                    id="opening-bal"
                                    type="number"
                                    className="h-7 w-24 border-none bg-transparent text-xs font-bold focus-visible:ring-0 px-1"
                                    value={manualOpeningBalance}
                                    onChange={(e) => setManualOpeningBalance(parseFloat(e.target.value) || 0)}
                                />
                                <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={handleBroughtForward} title="Brought Forward">
                                    <ArrowRightLeft className="mr-0 lg:mr-1 h-3 w-3" /> <span className="hidden lg:inline">Brought Fwd</span>
                                </Button>
                            </div>

                            <Separator orientation="vertical" className="h-8 hidden sm:block" />

                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-9" title="Export Excel">
                                    <FileSpreadsheet className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Export Excel</span>
                                </Button>
                                <Button size="sm" onClick={() => setIsInflowDialogOpen(true)} className="bg-green-600 hover:bg-green-700 text-white h-9" title="Add Inflow">
                                    <ArrowUpCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add Inflow</span>
                                </Button>
                                <Button size="sm" onClick={() => setIsOutflowDialogOpen(true)} variant="destructive" className="h-9" title="Add Outflow">
                                    <ArrowDownCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add Outflow</span>
                                </Button>
                            </div>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="rounded-md border overflow-hidden">
                        <Table>
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="w-32">Date</TableHead>
                                    <TableHead>Particulars / Description</TableHead>
                                    <TableHead className="text-right w-32">Debit (Outflow)</TableHead>
                                    <TableHead className="text-right w-32">Credit (Inflow)</TableHead>
                                    <TableHead className="text-right w-40">Running Balance</TableHead>
                                    <TableHead className="text-right w-20">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow className="bg-muted/20 italic">
                                    <TableCell className="text-xs text-muted-foreground">{dateRange?.from ? format(new Date(dateRange.from), 'MMM d, yyyy') : "-"}</TableCell>
                                    <TableCell className="font-medium">OPENING BALANCE</TableCell>
                                    <TableCell className="text-right">-</TableCell>
                                    <TableCell className="text-right">-</TableCell>
                                    <TableCell className="text-right font-bold">{currency}{manualOpeningBalance.toFixed(2)}</TableCell>
                                    <TableCell className="text-right"></TableCell>
                                </TableRow>
                                {displayedRows.length > 0 ? displayedRows.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell className="text-xs text-muted-foreground">{format(new Date(row.date), 'MMM d, yyyy')}</TableCell>
                                        <TableCell className="font-medium">{row.description}</TableCell>
                                        <TableCell className="text-right text-red-600">
                                            {row.debit > 0 ? (
                                                <div>
                                                    <div>({currency}{row.debit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</div>
                                                    {row.isConverted && row.originalAmount && (
                                                        <div className="text-[10px] text-muted-foreground font-normal">
                                                            {getCurrencySymbol(row.originalCurrency)}{row.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {row.originalCurrency}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : ""}
                                        </TableCell>
                                        <TableCell className="text-right text-green-600">
                                            {row.credit > 0 ? (
                                                <div>
                                                    <div>{currency}{row.credit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                                                    {row.isConverted && row.originalAmount && (
                                                        <div className="text-[10px] text-muted-foreground font-normal">
                                                            {getCurrencySymbol(row.originalCurrency)}{row.originalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {row.originalCurrency}
                                                        </div>
                                                    )}
                                                </div>
                                            ) : ""}
                                        </TableCell>
                                        <TableCell className="text-right font-bold">{currency}{row.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" className="h-8 w-8 p-0">
                                                        <span className="sr-only">Open menu</span>
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    {row.type === 'Request' && (
                                                        <DropdownMenuItem onClick={() => handlePrintExpenditure(row.originalData as Request)}>
                                                             <Printer className="mr-2 h-4 w-4" /> Print Expenditure
                                                        </DropdownMenuItem>
                                                    )}
                                                    {row.type === 'Invoice' && (
                                                        <DropdownMenuItem onClick={() => router.push('/accountant-workflow-desk')}>
                                                             <FileText className="mr-2 h-4 w-4" /> View in Accountant Desk
                                                        </DropdownMenuItem>
                                                    )}
                                                    {row.type !== 'Invoice' && (
                                                        <DropdownMenuItem
                                                            className="text-destructive focus:text-destructive"
                                                            onClick={() => handleDeleteRow(row)}
                                                        >
                                                            <Trash2 className="mr-2 h-4 w-4" /> Delete Transaction
                                                        </DropdownMenuItem>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow><TableCell colSpan={6} className="h-24 text-center">No transactions found for the selected criteria.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* Inflow Dialog */}
            <Dialog open={isInflowDialogOpen} onOpenChange={setIsInflowDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Record Funds Received</DialogTitle>
                        <DialogDescription>Add an inflow to the operations account (e.g., money sent by the MD).</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="inflow-date">Date</Label>
                            <Input id="inflow-date" type="date" value={inflowDate} onChange={(e) => setInflowDate(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="inflow-desc">Description</Label>
                            <Input id="inflow-desc" placeholder="e.g., Fund transfer from MD" value={inflowDesc} onChange={(e) => setInflowDesc(e.target.value)} />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-1 space-y-2">
                                <Label htmlFor="inflow-currency">Currency</Label>
                                <Select value={inflowCurrency} onValueChange={setInflowCurrency}>
                                    <SelectTrigger id="inflow-currency">
                                        <SelectValue placeholder="Currency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SUPPORTED_CURRENCIES.map(c => (
                                            <SelectItem key={c.code} value={c.code}>
                                                {c.code} ({c.symbol})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="col-span-2 space-y-2">
                                <Label htmlFor="inflow-amount">Amount ({getCurrencySymbol(inflowCurrency)})</Label>
                                <Input id="inflow-amount" type="number" step="0.01" value={inflowAmount || ""} onChange={(e) => setInflowAmount(parseFloat(e.target.value) || 0)} />
                            </div>
                        </div>
                        {inflowCurrency !== currency && inflowAmount > 0 && (
                            <div className="text-xs text-muted-foreground bg-muted/40 p-2 rounded">
                                Converts to: <span className="font-semibold text-foreground">{currency}{convertToBaseCurrency(inflowAmount, inflowCurrency, currency, exchangeRates).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> (Rate: 1 {inflowCurrency} = {currency}{convertToBaseCurrency(1, inflowCurrency, currency, exchangeRates).baseAmount.toLocaleString()})
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsInflowDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleAddInflow} disabled={isSaving} className="bg-green-600 hover:bg-green-700">
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowUpCircle className="mr-2 h-4 w-4" />}
                            Record Inflow
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Outflow Dialog */}
            <Dialog open={isOutflowDialogOpen} onOpenChange={setIsOutflowDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Record Quick Expenditure</DialogTitle>
                        <DialogDescription>Manually record an outflow from the account.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="outflow-date">Date</Label>
                            <Input id="outflow-date" type="date" value={outflowDate} onChange={(e) => setOutflowDate(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="outflow-desc">Description</Label>
                            <Input id="outflow-desc" placeholder="e.g., Diesel purchase for generator" value={outflowDesc} onChange={(e) => setOutflowDesc(e.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="outflow-vendor">Recipient / Vendor (Optional)</Label>
                            <Input id="outflow-vendor" placeholder="e.g., Total Filling Station" value={outflowVendor} onChange={(e) => setOutflowVendor(e.target.value)} />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div className="col-span-1 space-y-2">
                                <Label htmlFor="outflow-currency">Currency</Label>
                                <Select value={outflowCurrency} onValueChange={setOutflowCurrency}>
                                    <SelectTrigger id="outflow-currency">
                                        <SelectValue placeholder="Currency" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SUPPORTED_CURRENCIES.map(c => (
                                            <SelectItem key={c.code} value={c.code}>
                                                {c.code} ({c.symbol})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="col-span-2 space-y-2">
                                <Label htmlFor="outflow-amount">Amount ({getCurrencySymbol(outflowCurrency)})</Label>
                                <Input id="outflow-amount" type="number" step="0.01" value={outflowAmount || ""} onChange={(e) => setOutflowAmount(parseFloat(e.target.value) || 0)} />
                            </div>
                        </div>
                        {outflowCurrency !== currency && outflowAmount > 0 && (
                            <div className="text-xs text-muted-foreground bg-muted/40 p-2 rounded">
                                Converts to: <span className="font-semibold text-foreground">{currency}{convertToBaseCurrency(outflowAmount, outflowCurrency, currency, exchangeRates).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span> (Rate: 1 {outflowCurrency} = {currency}{convertToBaseCurrency(1, outflowCurrency, currency, exchangeRates).baseAmount.toLocaleString()})
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsOutflowDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleAddOutflow} disabled={isSaving} variant="destructive">
                            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowDownCircle className="mr-2 h-4 w-4" />}
                            Record Expenditure
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Print Dialog */}
            <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                    <DialogHeader>
                        <DialogTitle>Print Expenditure Record</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-wrap items-center gap-3 py-1">
                        <div className="flex items-center gap-2 p-1.5 px-2.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-800">
                            <div className="flex items-center space-x-2">
                                <Switch
                                    id="ops-vendor-mode-switch"
                                    checked={isVendorMode}
                                    onCheckedChange={setIsVendorMode}
                                />
                                <Label htmlFor="ops-vendor-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
                                    <Store className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                    <span>Vendor Mode</span>
                                </Label>
                            </div>
                            {isVendorMode && (
                                <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-medium">
                                    Removes Balance Due &amp; Qty Stocked In
                                </Badge>
                            )}
                        </div>
                    </div>
                    <div className="flex-1 min-h-0">
                        <ScrollArea className="h-full bg-secondary rounded-md p-4">
                            <div className="flex justify-center">
                                {requisitionToPrint && <PrintableRequest ref={printRef} data={requisitionToPrint} type="Requisition" isVendorMode={isVendorMode} />}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                        <div className="flex gap-2">
                            <Button variant="secondary" onClick={handlePrintDocument}>
                                <Printer className="mr-2 h-4 w-4 text-emerald-600" />
                                Print
                            </Button>
                            <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                                {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                                {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
