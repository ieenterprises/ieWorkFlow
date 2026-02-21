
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
import { PlusCircle, FileSpreadsheet, Printer, Trash2, Loader2, ArrowUpCircle, ArrowDownCircle, Search, Calendar as CalendarIcon, FileText, X, ArrowRightLeft, MoreHorizontal } from "lucide-react";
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

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

export default function OperationsAccountPage() {
    const { 
        requests, 
        operationsTransactions, 
        currency, 
        loggedInUser, 
        addOperationsTransaction, 
        deleteOperationsTransaction,
        addRequest,
        deleteRequest
    } = useSettings();
    
    const { toast } = useToast();
    const router = useRouter();
    const pathname = usePathname();

    const [isInflowDialogOpen, setIsInflowDialogOpen] = useState(false);
    const [isOutflowDialogOpen, setIsOutflowDialogOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    
    const [inflowDesc, setInflowDesc] = useState("");
    const [inflowAmount, setInflowAmount] = useState(0);
    const [inflowDate, setInflowDate] = useState(new Date().toISOString().split('T')[0]);

    const [outflowDesc, setOutflowDesc] = useState("");
    const [outflowAmount, setOutflowAmount] = useState(0);
    const [outflowDate, setOutflowDate] = useState(new Date().toISOString().split('T')[0]);
    const [outflowVendor, setOutflowVendor] = useState("");

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [requisitionToPrint, setRequisitionToPrint] = useState<Request | null>(null);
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

    // 1. Compile all raw transactions
    const allTransactions = useMemo(() => {
        const expenditures = requests
            .filter(r => !r.isStockRequisition && r.status !== 'Rejected' && r.paymentStatus && r.paymentStatus !== 'Unpaid')
            .map(r => {
                // Calculate actual amount paid rather than total cost
                const totalPaid = (r.payments || []).reduce((acc, p) => acc + p.amount, 0);
                return {
                    id: r.id,
                    date: r.date,
                    description: r.description || 'Expenditure',
                    debit: totalPaid,
                    credit: 0,
                    type: 'Request' as const,
                    originalData: r
                };
            });

        const manualInflows = operationsTransactions.map(t => ({
            id: t.id,
            date: t.date,
            description: t.description,
            debit: 0,
            credit: t.amount,
            type: 'Inflow' as const,
            originalData: t
        }));

        return [...expenditures, ...manualInflows].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }, [requests, operationsTransactions]);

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
            await addOperationsTransaction({
                date: new Date(inflowDate).toISOString(),
                description: inflowDesc,
                amount: inflowAmount,
                type: 'Inflow',
                userId: loggedInUser.id,
            });
            toast({ title: "Inflow Recorded", description: "The funds have been added to the account." });
            setIsInflowDialogOpen(false);
            setInflowDesc(""); setInflowAmount(0);
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleAddOutflow = async () => {
        if (!outflowDesc || outflowAmount <= 0 || !loggedInUser) return;
        setIsSaving(true);
        try {
            const reqData: Omit<Request, 'id' | 'businessId'> = {
                description: outflowDesc,
                totalCost: outflowAmount,
                date: new Date(outflowDate).toISOString(),
                status: 'Completed',
                items: [{
                    id: uid(),
                    name: outflowDesc,
                    quantity: 1,
                    price: outflowAmount,
                    inventoryItemId: null
                }],
                vendorName: outflowVendor,
                requestedById: loggedInUser.id,
                isStockRequisition: false,
                paymentStatus: 'Fully Paid',
                payments: [{ id: uid(), amount: outflowAmount, date: new Date(outflowDate).toISOString(), method: 'Cash' }]
            };
            await addRequest(reqData);
            toast({ title: "Outflow Recorded", description: "The expenditure has been posted." });
            setIsOutflowDialogOpen(false);
            setOutflowDesc(""); setOutflowAmount(0); setOutflowVendor("");
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteRow = async (row: any) => {
        try {
            if (row.type === 'Inflow') {
                await deleteOperationsTransaction(row.id);
            } else {
                await deleteRequest(row.id);
            }
            toast({ title: "Transaction Deleted", variant: "destructive" });
        } catch (error: any) {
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
            toast({ title: "Export Failed", description: error.message, variant: "destructive" });
        }
    };

    const handlePrintExpenditure = (req: Request) => {
        setRequisitionToPrint(req);
        setIsPrintDialogOpen(true);
    };

    const handleGeneratePdf = async () => {
        if (!printRef.current || !requisitionToPrint || !loggedInUser?.businessId) return;
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            const canvas = await html2canvas(content, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            const margin = 12.7; // 0.5 inch
            const usableWidth = pdfWidth - (margin * 2);
            const imgProps = pdf.getImageProperties(imgData);
            const imgHeight = (imgProps.height * usableWidth) / imgProps.width;
            
            pdf.addImage(imgData, 'PNG', margin, margin, usableWidth, imgHeight);
            const pdfBlob = pdf.output('blob');
            const fileName = `expenditure-${requisitionToPrint.id.substring(0, 7)}.pdf`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            const url = await getPublicUrl(loggedInUser.businessId, `generated_documents/${fileName}`);
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingPdf(false);
            setIsPrintDialogOpen(false);
        }
    };

    return (
        <div className="space-y-8">
            <PageHeader title="Operations Account" description="Track account inflows and expenditures for full transparency." />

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
                                <Button variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={handleBroughtForward}>
                                    <ArrowRightLeft className="mr-1 h-3 w-3" /> Brought Fwd
                                </Button>
                            </div>

                            <Separator orientation="vertical" className="h-8 hidden sm:block" />

                            <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={handleExportExcel} className="h-9"><FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel</Button>
                                <Button size="sm" onClick={() => setIsInflowDialogOpen(true)} className="bg-green-600 hover:bg-green-700 text-white h-9"><ArrowUpCircle className="mr-2 h-4 w-4" /> Add Inflow</Button>
                                <Button size="sm" onClick={() => setIsOutflowDialogOpen(true)} variant="destructive" className="h-9"><ArrowDownCircle className="mr-2 h-4 w-4" /> Add Outflow</Button>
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
                                        <TableCell className="text-right text-red-600">{row.debit > 0 ? `(${currency}${row.debit.toFixed(2)})` : ""}</TableCell>
                                        <TableCell className="text-right text-green-600">{row.credit > 0 ? `${currency}${row.credit.toFixed(2)}` : ""}</TableCell>
                                        <TableCell className="text-right font-bold">{currency}{row.balance.toFixed(2)}</TableCell>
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
                                                    <DropdownMenuItem
                                                        className="text-destructive focus:text-destructive"
                                                        onClick={() => handleDeleteRow(row)}
                                                    >
                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete Transaction
                                                    </DropdownMenuItem>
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
                        <div className="space-y-2">
                            <Label htmlFor="inflow-amount">Amount ({currency})</Label>
                            <Input id="inflow-amount" type="number" step="0.01" value={inflowAmount || ""} onChange={(e) => setInflowAmount(parseFloat(e.target.value) || 0)} />
                        </div>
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
                        <div className="space-y-2">
                            <Label htmlFor="outflow-amount">Amount ({currency})</Label>
                            <Input id="outflow-amount" type="number" step="0.01" value={outflowAmount || ""} onChange={(e) => setOutflowAmount(parseFloat(e.target.value) || 0)} />
                        </div>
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
                    <div className="flex-1 min-h-0">
                        <ScrollArea className="h-full bg-secondary rounded-md p-4">
                            <div className="flex justify-center">
                                {requisitionToPrint && <PrintableRequest ref={printRef} data={requisitionToPrint} type="Requisition" />}
                            </div>
                        </ScrollArea>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                            {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileText className="mr-2 h-4 w-4"/>}
                            {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
