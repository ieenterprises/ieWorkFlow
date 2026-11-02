
"use client";

import { useMemo, useState, useEffect, useRef } from "react"
import { writeBatch, doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PageHeader } from "@/components/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useSettings } from "@/hooks/use-settings"
import { DataTableToolbar } from "@/components/data-table-toolbar"
import { getIncomeColumns, getExpenditureColumns, getExpectedIncomeColumns, getAccountsPayableColumns, getFixedAssetsColumns, getSoldAssetsColumns, type Income, type Expenditure, type ExpectedIncome } from "./columns"
import { DataTable } from "@/components/data-table"
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { PlusCircle, ChevronDown, Edit, MoreHorizontal, Trash2, XCircle, UploadCloud, Loader2, Paperclip, FileDown, ChevronsUpDown, Check, Printer } from "lucide-react";
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { printHtmlElement } from '@/lib/print-utils';
import { uploadFile, getPublicUrl } from '@/lib/firebase-storage';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ExpenseCategory, Payment, SaleDetails, PaymentStatus, Customer, DocumentReference, JobOrder } from "@/lib/types";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { useRouter, usePathname } from "next/navigation";
import { PrintableDocument } from "@/components/printable-document";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { convertToBaseCurrency, getJobOrderTrueFinancials } from "@/lib/currency";


const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_PAYMENT: Payment = {
    id: uid(),
    amount: 0,
    date: new Date().toISOString(),
    method: 'Cash',
};


export default function FinancialsPage() {
  const { 
    jobOrders, 
    requests, 
    users, 
    currency, 
    exchangeRates,
    loggedInUser, 
    expenseCategories, 
    addExpenseCategory, 
    updateExpenseCategory,
    deleteExpenseCategory,
    paymentTypes,
    customers,
    addCustomer,
  } = useSettings();
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const [activeTab, setActiveTab] = useState("overview");
  const [activeExpenditureTab, setActiveExpenditureTab] = useState("unclassified");
  
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<ExpenseCategory>>({name: '', type: 'Operating Expense (for Income Statement)'});

  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [selectedSoldAssetIds, setSelectedSoldAssetIds] = useState(new Set<string>());


  const [isDepreciationDialogOpen, setIsDepreciationDialogOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Expenditure | null>(null);
  const [depreciationMethod, setDepreciationMethod] = useState<'Straight-Line' | 'Reducing Balance' | 'Sum of Years\' Digits' | 'Capital Allowance'>('Straight-Line');
  const [usefulLife, setUsefulLife] = useState(5);
  const [salvageValue, setSalvageValue] = useState(0);
  const [depreciationRate, setDepreciationRate] = useState(25);
  const [initialAllowanceRate, setInitialAllowanceRate] = useState(20);
  const [annualAllowanceRate, setAnnualAllowanceRate] = useState(10);
  const [depreciationSchedule, setDepreciationSchedule] = useState<any[]>([]);
  
  const [isSaleDialogOpen, setIsSaleDialogOpen] = useState(false);
  const [assetToSell, setAssetToSell] = useState<Expenditure | null>(null);
  const [saleDetails, setSaleDetails] = useState<Partial<SaleDetails>>({ salePrice: 0, saleDate: new Date().toISOString().split('T')[0], buyerName: '', payments: [], paymentStatus: 'Unpaid', saleDocuments: [] });

  const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
  
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [documentToPrint, setDocumentToPrint] = useState<{ data: JobOrder; type: 'Invoice' } | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);


  useEffect(() => {
    if (!editingAsset) {
        setDepreciationSchedule([]);
        return;
    }

    const cost = editingAsset.totalCost;
    const schedule = [];
    
    if (depreciationMethod === 'Straight-Line') {
        const depreciableBase = cost - salvageValue;
        const annualDepreciation = usefulLife > 0 ? depreciableBase / usefulLife : 0;
        let currentNBV = cost;
        for (let i = 1; i <= usefulLife; i++) {
            currentNBV -= annualDepreciation;
            schedule.push({ year: i, depreciation: annualDepreciation, nbv: currentNBV });
        }
    } else if (depreciationMethod === 'Reducing Balance') {
        let currentNBV = cost;
        for (let i = 1; i <= usefulLife; i++) {
            const annualDepreciation = currentNBV * (depreciationRate / 100);
            currentNBV -= annualDepreciation;
            schedule.push({ year: i, depreciation: annualDepreciation, nbv: currentNBV });
        }
    } else if (depreciationMethod === "Sum of Years' Digits") {
        const depreciableBase = cost - salvageValue;
        const syd = (usefulLife * (usefulLife + 1)) / 2;
        let currentNBV = cost;
        if (syd > 0) {
            for (let i = 1; i <= usefulLife; i++) {
                const remainingLife = usefulLife - i + 1;
                const annualDepreciation = (remainingLife / syd) * depreciableBase;
                currentNBV -= annualDepreciation;
                schedule.push({ year: i, depreciation: annualDepreciation, nbv: currentNBV });
            }
        }
    } else {
        setDepreciationSchedule([]);
    }

    setDepreciationSchedule(schedule);

  }, [editingAsset, depreciationMethod, usefulLife, salvageValue, depreciationRate]);



  const expenditureData = useMemo<Expenditure[]>(() => {
    // Exclude requisitions where all items are from stock (internal transfer, not an expense)
    const newPurchases = requests.filter(req => {
        const isFromStock = (req.items || []).every(item => item.inventoryItemId);
        return !isFromStock;
    });

    return newPurchases
      .filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status))
      .map(req => {
        let jobAssociation = 'For Stock';
        if (req.jobOrderId && req.jobOrderId === 'GENERAL_EXPENSE') {
            jobAssociation = 'General Expense';
        } else if (req.jobOrderId) {
            jobAssociation = jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber || 'N/A';
        }
        const conv = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
        const convertedPayments = (req.payments || []).map(p => {
            const pConv = convertToBaseCurrency(p.amount, p.currency || req.currency, currency, exchangeRates, p.exchangeRate || req.exchangeRate);
            return { ...p, amount: pConv.baseAmount };
        });
        return {
          ...req,
          totalCost: conv.baseAmount,
          payments: convertedPayments,
          originalAmount: conv.originalAmount,
          originalCurrency: conv.originalCurrency,
          isConverted: conv.isConverted,
          jobOrderNumber: jobAssociation,
          requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
        } as Expenditure;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [requests, users, jobOrders, currency, exchangeRates])
  
  const allExpensesForClassification = useMemo<Expenditure[]>(() => {
    return requests
      .filter(req => ['Approved', 'Completed', 'For Review'].includes(req.status))
      .map(req => {
        let jobAssociation = 'For Stock';
        if (req.jobOrderId && req.jobOrderId === 'GENERAL_EXPENSE') {
            jobAssociation = 'General Expense';
        } else if (req.jobOrderId) {
            jobAssociation = jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber || 'N/A';
        }
        const conv = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
        const convertedPayments = (req.payments || []).map(p => {
            const pConv = convertToBaseCurrency(p.amount, p.currency || req.currency, currency, exchangeRates, p.exchangeRate || req.exchangeRate);
            return { ...p, amount: pConv.baseAmount };
        });
        return {
          ...req,
          totalCost: conv.baseAmount,
          payments: convertedPayments,
          originalAmount: conv.originalAmount,
          originalCurrency: conv.originalCurrency,
          isConverted: conv.isConverted,
          jobOrderNumber: jobAssociation,
          requesterName: users.find(u => u.id === req.requestedById)?.name || "N/A",
        } as Expenditure;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [requests, users, jobOrders, currency, exchangeRates])


  const cashReceiptsData = useMemo<Income[]>(() => {
    return jobOrders.flatMap(jo => 
      (jo.payments || []).map(p => {
        const conv = convertToBaseCurrency(p.amount, (p as any).currency || jo.currency, currency, exchangeRates, (p as any).exchangeRate || jo.exchangeRate);
        return {
          id: `${jo.id}-${p.id}`,
          date: p.date,
          jobOrderNumber: jo.jobOrderNumber,
          customerName: jo.customerName,
          method: p.method,
          amount: conv.baseAmount,
          originalAmount: conv.originalAmount,
          originalCurrency: conv.originalCurrency,
          isConverted: conv.isConverted,
        };
      })
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [jobOrders, currency, exchangeRates])

  const accountsReceivableData = useMemo<ExpectedIncome[]>(() => {
    return jobOrders
      .filter(jo => jo.paymentStatus === 'Unpaid' || jo.paymentStatus === 'Partially Paid')
      .map(jo => {
        const joFin = getJobOrderTrueFinancials(jo);
        const rawBilled = joFin.net;
        const convBilled = convertToBaseCurrency(rawBilled, jo.currency, currency, exchangeRates, jo.exchangeRate);
        const amountPaid = (jo.payments || []).reduce((acc, p) => {
            const pConv = convertToBaseCurrency(p.amount, (p as any).currency || jo.currency, currency, exchangeRates, (p as any).exchangeRate || jo.exchangeRate);
            return acc + pConv.baseAmount;
        }, 0);
        return {
          id: jo.id,
          date: jo.date,
          jobOrderNumber: jo.jobOrderNumber,
          customerName: jo.customerName,
          jobStatus: jo.status,
          paymentStatus: jo.paymentStatus,
          totalBilled: convBilled.baseAmount,
          amountPaid: amountPaid,
          balanceDue: Math.max(0, convBilled.baseAmount - amountPaid),
          items: jo.items || [],
          type: jo.type,
          originalAmount: convBilled.originalAmount,
          originalBalanceDue: Math.max(0, joFin.balance),
          originalCurrency: convBilled.originalCurrency,
          isConverted: convBilled.isConverted,
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [jobOrders, currency, exchangeRates]);

  const accountsPayableData = useMemo<Expenditure[]>(() => {
      // Use expenditureData which already filters out stock requisitions and has converted base amounts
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
          console.error("Application error:", error);
      toast({ title: "Error deleting expenditures", description: error.message, variant: "destructive" });
    }
  };
  
    const handleBulkDeleteSoldAssets = async (selectedIds: string[]) => {
        const batch = writeBatch(db);
        selectedIds.forEach(id => {
            batch.update(doc(db, 'requests', id), { saleDetails: null });
        });
        try {
            await batch.commit();
            toast({ title: `${selectedIds.length} asset sale record(s) deleted`, variant: 'destructive' });
            setSelectedSoldAssetIds(new Set());
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error deleting asset sale records', description: error.message, variant: 'destructive' });
        }
    };
    
    const handleBulkDeleteFixedAssets = async (selectedIds: string[]) => {
        const batch = writeBatch(db);
        selectedIds.forEach(id => {
            batch.delete(doc(db, "requests", id));
        });
        try {
            await batch.commit();
            toast({ title: `${selectedIds.length} asset(s) deleted`, variant: 'destructive' });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error deleting assets', description: error.message, variant: 'destructive' });
        }
    };


  const handleSaveCategory = async () => {
    if (!editingCategory?.name) return;
    try {
      if (editingCategory.id) {
        await updateExpenseCategory(editingCategory.id, { name: editingCategory.name, type: editingCategory.type });
      } else {
        await addExpenseCategory({ name: editingCategory.name, type: editingCategory.type || 'Operating Expense (for Income Statement)' });
      }
      toast({ title: "Category Saved" });
      setIsCategoryDialogOpen(false);
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error creating category", description: error.message, variant: "destructive" });
    }
  };
  
  const handleDeleteCategory = async (categoryId: string) => {
    const success = await deleteExpenseCategory(categoryId);
    if (success) {
        toast({ title: "Category Deleted", variant: 'destructive' });
        setActiveExpenditureTab("unclassified");
    } else {
        toast({ title: "Cannot Delete Category", description: "This category has expenditures assigned to it.", variant: 'destructive'});
    }
  };


  const handleMoveToExpenditureCategory = async (categoryId: string) => {
    if (selectedRowIds.length === 0) {
      toast({ title: "No items selected", description: "Please select expenditures to move.", variant: "destructive" });
      return;
    }
    
    const category = expenseCategories.find(c => c.id === categoryId);
    if (!category) return;
    
    const batch = writeBatch(db);
    selectedRowIds.forEach(id => {
        const docRef = doc(db, 'requests', id);
        batch.update(docRef, { 
            expenseCategoryId: categoryId, 
            expenseCategoryName: category.name,
            expenditureType: category.type === 'Non-Current Asset (for Balance Sheet)' ? 'CAPEX' : 'Expense'
        });
    });
    
    try {
        await batch.commit();
        toast({ title: "Expenditures Moved", description: `${selectedRowIds.length} item(s) moved to ${category.name}.` });
        setSelectedRowIds([]);
    } catch(error: any) {
          console.error("Application error:", error);
        toast({ title: "Error moving items", description: error.message, variant: "destructive" });
    }
  }

  const handleUnclassifyExpenditures = async () => {
    if (selectedRowIds.length === 0) {
        toast({ title: "No items selected", description: "Please select expenditures to unclassify.", variant: "destructive" });
        return;
    }

    const batch = writeBatch(db);
    selectedRowIds.forEach(id => {
        const docRef = doc(db, 'requests', id);
        batch.update(docRef, { 
            expenseCategoryId: null,
            expenseCategoryName: null,
            expenditureType: 'Expense' // Revert to default
        });
    });

    try {
        await batch.commit();
        toast({ title: "Expenditures Unclassified", description: `${selectedRowIds.length} item(s) moved to Unclassified.` });
        setSelectedRowIds([]);
    } catch(error: any) {
          console.error("Application error:", error);
        toast({ title: "Error moving items", description: error.message, variant: "destructive" });
    }
};
  
  const handleOpenDepreciationDialog = (asset: Expenditure) => {
    setEditingAsset(asset);
    setDepreciationMethod(asset.depreciationMethod || 'Straight-Line');
    setUsefulLife(asset.usefulLife || 5);
    setSalvageValue(asset.salvageValue || 0);
    setDepreciationRate(asset.depreciationRate || 25);
    setInitialAllowanceRate(20); 
    setAnnualAllowanceRate(10); 
    setIsDepreciationDialogOpen(true);
  };
  
  const handleSaveDepreciation = async () => {
    if (!editingAsset || !depreciationSchedule.length) return;

    try {
        const firstYearDepreciation = depreciationSchedule[0]?.depreciation || 0;
        
        const newEntry = {
            date: new Date().toISOString(),
            amount: firstYearDepreciation,
            method: depreciationMethod,
        };

        const updateData: Partial<Expenditure> = {
            depreciationMethod,
            usefulLife,
            salvageValue,
            depreciationRate,
            depreciationEntries: [newEntry] 
        };

        await updateDoc(doc(db, 'requests', editingAsset.id), updateData as any);
        
        toast({ title: 'Depreciation Calculated', description: 'The asset book value has been updated.' });
        setIsDepreciationDialogOpen(false);

    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: 'Error Saving Depreciation', description: error.message, variant: 'destructive' });
    }
  };
  
  const handleOpenSaleDialog = (asset: Expenditure) => {
    setAssetToSell(asset);
    const accumulatedDepreciation = (asset.depreciationEntries || []).reduce((acc: number, entry: any) => acc + entry.amount, 0);
    const netBookValue = asset.totalCost - accumulatedDepreciation;
    
    setSaleDetails({
        buyerName: '',
        saleDate: new Date().toISOString().split('T')[0],
        description: `Sale of ${asset.description}`,
        payments: [],
        paymentStatus: 'Unpaid',
        salePrice: netBookValue, // Default sale price to NBV
        saleDocuments: [],
    });
    setIsSaleDialogOpen(true);
  };
  
  const handleSelectCustomer = (customerId: string) => {
    const customer = customers.find(c => c.id === customerId);
    if (customer) {
        setSaleDetails(prev => ({ ...prev, buyerName: customer.name }));
    }
    setCustomerPopoverOpen(false);
  };

  const handleCreateNewCustomer = (name: string) => {
    setNewCustomerName(name);
    setIsNewCustomerDialogOpen(true);
  };

  const handleSaveNewCustomer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;

    if (!name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      await addCustomer({ name, email, phone });
      toast({ title: "Customer Created", description: `"${name}" has been added to your client base.` });
      const newCustomer = customers.find(c => c.name === name);
      if (newCustomer) {
          handleSelectCustomer(newCustomer.id);
      }
      setIsNewCustomerDialogOpen(false);
      setCustomerPopoverOpen(false);
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error creating customer", description: error.message, variant: "destructive" });
    }
  };


  const handleConfirmSale = async () => {
    if (!assetToSell || !saleDetails.buyerName) {
      toast({ title: "Buyer Name Required", description: "Please select or create a customer.", variant: "destructive" });
      return;
    }

    const totalPaid = (saleDetails.payments || []).reduce((acc, p) => acc + p.amount, 0);
    const salePrice = saleDetails.salePrice || 0;
    let finalPaymentStatus: PaymentStatus = 'Unpaid';

    if (salePrice > 0 && totalPaid >= salePrice) {
        finalPaymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        finalPaymentStatus = 'Partially Paid';
    }
    
    const finalSaleDetails = { ...saleDetails, paymentStatus: finalPaymentStatus };

    try {
      await updateDoc(doc(db, 'requests', assetToSell.id), {
        saleDetails: finalSaleDetails
      });
      toast({ title: 'Asset Sold', description: `${assetToSell.description} has been marked as sold.` });
      setIsSaleDialogOpen(false);
      setAssetToSell(null);
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: 'Error Selling Asset', description: error.message, variant: 'destructive' });
    }
  };
  
  const handleAddSalePayment = () => {
    const newPayment = { ...EMPTY_PAYMENT, id: uid() };
    setSaleDetails(prev => ({
        ...prev,
        payments: [...(prev?.payments || []), newPayment],
    }));
  };

  const handleSalePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
    setSaleDetails(prev => ({
        ...prev,
        payments: (prev?.payments || []).map(p =>
            p.id === paymentId ? { ...p, [field]: value } : p
        ),
    }));
  };

  const handleRemoveSalePayment = (paymentId: string) => {
    setSaleDetails(prev => ({
        ...prev,
        payments: (prev?.payments || []).filter(p => p.id !== paymentId),
    }));
  };

  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      setSaleDetails(prev => ({
          ...prev,
          saleDocuments: [...(prev?.saleDocuments || []), ...uploadedPaths]
      }));
      toast({ title: "Document Uploaded", description: `Attached ${uploadedPaths.length} file(s) to the asset sale.` });
  };
  
  const handleGenerateSaleInvoice = (asset: Expenditure) => {
    if (!asset.saleDetails) return;

    const mockJobOrder: any = {
        id: asset.id,
        jobOrderNumber: `ASSET-SALE-${asset.id.substring(0, 5)}`,
        customerName: asset.saleDetails.buyerName,
        date: asset.saleDetails.saleDate,
        items: [{
            id: 'asset-item-1',
            description: asset.saleDetails.description || `Sale of ${asset.description}`,
            quantity: 1,
            price: asset.saleDetails.salePrice || 0,
        }],
        payments: asset.saleDetails.payments || [],
        finalCost: asset.saleDetails.salePrice || 0,
    };
    
    setDocumentToPrint({
        data: mockJobOrder,
        type: 'Invoice',
    });
    setIsPrintDialogOpen(true);
  };
  
  const handlePrintDocument = () => {
    if (!printRef.current || !documentToPrint) return;
    const docTitle = `invoice-assetsale-${documentToPrint.data.jobOrderNumber}`;
    printHtmlElement(printRef.current, docTitle);
  };

  const handleGeneratePdf = async () => {
    if (!printRef.current || !documentToPrint || !loggedInUser?.businessId) return;

    setIsGeneratingPdf(true);
    try {
        const content = printRef.current;
        const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
        const pdfBlob = pdf.output('blob');

        const fileName = `invoice-assetsale-${documentToPrint.data.jobOrderNumber}.pdf`;
        const filePath = `generated_documents/${fileName}`;
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
        
        const url = await getPublicUrl(loggedInUser.businessId, filePath);
        
        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');
  
    } catch (error: any) {
        console.error("PDF Generation/Upload Error: ", error);
        toast({ title: "Error Processing PDF", description: `An unexpected error occurred: ${error.message}`, variant: "destructive" });
    } finally {
        setIsGeneratingPdf(false);
        setIsPrintDialogOpen(false);
    }
  };


  const incomeColumns = useMemo(() => getIncomeColumns(currency), [currency]);
  const expenditureColumns = useMemo(() => getExpenditureColumns(currency, setSelectedRowIds), [setSelectedRowIds, currency]);
  const fixedAssetsColumns = useMemo(() => getFixedAssetsColumns(currency, handleOpenDepreciationDialog, handleOpenSaleDialog), [currency]);
  const soldAssetsColumns = useMemo(() => getSoldAssetsColumns(currency, handleGenerateSaleInvoice), [currency, handleGenerateSaleInvoice]);
  const expectedIncomeColumns = useMemo(() => getExpectedIncomeColumns(currency), [currency]);
  const accountsPayableColumns = useMemo(() => getAccountsPayableColumns(currency), [currency]);

  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  const totalAccrualRevenue = useMemo(() => {
    return jobOrders.reduce((acc, job) => {
      const joFin = getJobOrderTrueFinancials(job);
      const conv = convertToBaseCurrency(joFin.net, job.currency, currency, exchangeRates, job.exchangeRate);
      return acc + conv.baseAmount;
    }, 0);
  }, [jobOrders, currency, exchangeRates]);
  
  const totalAccrualExpenditure = useMemo(() => {
    return expenditureData.reduce((acc, req) => acc + req.totalCost, 0);
  }, [expenditureData]);
  
  const totalClassifiedExpenses = useMemo(() => {
    const expenseCategoryTypes = ['Cost of Sales (for Income Statement)', 'Operating Expense (for Income Statement)'];
    return requests
      .filter(req => {
        const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
        return category && expenseCategoryTypes.includes(category.type);
      })
      .reduce((acc, req) => {
        const conv = convertToBaseCurrency(req.totalCost, req.currency, currency, exchangeRates, req.exchangeRate);
        return acc + conv.baseAmount;
      }, 0);
  }, [requests, expenseCategories, currency, exchangeRates]);

  const totalFilteredExpectedIncome = useMemo(() => {
    return accountsReceivableData.reduce((acc, row) => acc + row.balanceDue, 0);
  }, [accountsReceivableData]);
  
  const totalFilteredAccountsPayable = useMemo(() => {
    return accountsPayableData.reduce((acc, row) => {
        const amountPaid = (row.payments || []).reduce((pAcc: number, p: any) => pAcc + p.amount, 0);
        return acc + (row.totalCost - amountPaid);
    }, 0);
  }, [accountsPayableData]);

  const netFilteredResult = totalAccrualRevenue - totalClassifiedExpenses;
  
  const unclassifiedExpenditures = useMemo(() => allExpensesForClassification.filter(e => !e.expenseCategoryId), [allExpensesForClassification]);
  
  const fixedAssetsData = useMemo(() => {
    return allExpensesForClassification.filter(e => {
        const category = expenseCategories.find(c => c.id === e.expenseCategoryId);
        return category?.type === 'Non-Current Asset (for Balance Sheet)' && !e.saleDetails;
    });
  }, [allExpensesForClassification, expenseCategories]);
  
  const soldAssetsData = useMemo(() => {
    return allExpensesForClassification.filter(e => e.saleDetails);
  }, [allExpensesForClassification]);

    const classifiedExpensesData = useMemo(() => {
        const expenseCategoryTypes = ['Cost of Sales (for Income Statement)', 'Operating Expense (for Income Statement)'];
        return allExpensesForClassification.filter(req => {
            const category = expenseCategories.find(c => c.id === req.expenseCategoryId);
            return category && expenseCategoryTypes.includes(category.type);
        });
    }, [allExpensesForClassification, expenseCategories]);


  return (
    <div className="space-y-8">
      <PageHeader title="Financials" description="An overview of your company's income and expenditures." />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4 grid w-full grid-cols-4">
            <TabsTrigger value="overview">Financial Overview</TabsTrigger>
            <TabsTrigger value="classification">Expense Classification</TabsTrigger>
            <TabsTrigger value="fixed-assets">Non-Current Assets</TabsTrigger>
            <TabsTrigger value="sold-assets">Sold Assets</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
             <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-8">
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
                    <p className="text-xs text-muted-foreground">Sum of all requisitions and purchases</p>
                  </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{currency}{totalClassifiedExpenses.toFixed(2)}</div>
                        <p className="text-xs text-muted-foreground">Sum of all classified expenses</p>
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
                    <CardTitle className="text-sm font-medium">{netFilteredResult >= 0 ? 'Net Profit' : 'Net Loss'}</CardTitle>
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" className="h-4 w-4 text-muted-foreground"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
                  </CardHeader>
                  <CardContent>
                    <div className={`text-2xl font-bold ${netFilteredResult >= 0 ? 'text-green-600' : 'text-red-600'}`}>{currency}{netFilteredResult.toFixed(2)}</div>
                     <p className="text-xs text-muted-foreground">Revenue minus classified expenses</p>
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
                    <CardTitle>Expenses</CardTitle>
                    <CardDescription>Expenditures that have been classified as a cost of sales or operating expense.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <DataTable columns={expenditureColumns} data={classifiedExpensesData}>
                        <DataTableToolbar filterColumn="description" onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined} />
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
                <CardTitle>Expense Classification</CardTitle>
                <CardDescription>
                    Organize your expenses into categories to ensure they are correctly reflected on your financial statements. Unclassified items are treated as Operating Expenses by default.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Tabs value={activeExpenditureTab} onValueChange={setActiveExpenditureTab} orientation="vertical">
                    <div className="flex items-start gap-6">
                        <div className="w-56 flex-shrink-0">
                            <TabsList className="w-full flex-col h-auto items-stretch">
                                <TabsTrigger value="unclassified" className="justify-start">Unclassified</TabsTrigger>
                                {expenseCategories.map(cat => (
                                    <div key={cat.id} className="relative group flex items-center">
                                      <TabsTrigger value={cat.id} className="w-full justify-start pr-8 flex-1 text-left h-auto py-2">
                                          <span className="truncate">{cat.name}</span>
                                      </TabsTrigger>
                                      <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                                    <MoreHorizontal className="h-4 w-4"/>
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent>
                                                <DropdownMenuItem onSelect={() => {setEditingCategory(cat); setIsCategoryDialogOpen(true);}}><Edit className="mr-2 h-4 w-4"/>Edit</DropdownMenuItem>
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild><DropdownMenuItem onSelect={e=>e.preventDefault()} className="text-destructive"><Trash2 className="mr-2 h-4 w-4"/>Delete</DropdownMenuItem></AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader><AlertDialogTitle>Confirm Deletion</AlertDialogTitle><AlertDialogDescription>Are you sure you want to delete the "{cat.name}" category?</AlertDialogDescription></AlertDialogHeader>
                                                        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => handleDeleteCategory(cat.id)}>Delete</AlertDialogAction></AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                      </div>
                                    </div>
                                ))}
                            </TabsList>
                             <Button variant="outline" size="sm" className="w-full mt-2" onClick={() => {setEditingCategory({name: '', type: 'Operating Expense (for Income Statement)'}); setIsCategoryDialogOpen(true);}}>
                                <PlusCircle className="mr-2 h-4 w-4" /> New Category
                            </Button>
                        </div>
                        <div className="flex-1">
                             <TabsContent value="unclassified" className="mt-0">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Unclassified Expenses</CardTitle>
                                        <CardDescription>These items will appear on your Income Statement by default.</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <DataTable columns={expenditureColumns} data={unclassifiedExpenditures}>
                                            <DataTableToolbar 
                                                onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined}
                                                filterColumn="description"
                                            >
                                                {selectedRowIds.length > 0 && expenseCategories.length > 0 && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="outline" size="sm">
                                                                Move to Category
                                                                <ChevronDown className="ml-2 h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent>
                                                            {expenseCategories.map(cat => (
                                                                <DropdownMenuItem key={cat.id} onSelect={() => handleMoveToExpenditureCategory(cat.id)}>
                                                                    {cat.name}
                                                                </DropdownMenuItem>
                                                            ))}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </DataTableToolbar>
                                        </DataTable>
                                    </CardContent>
                                </Card>
                            </TabsContent>
                            {expenseCategories.map(cat => (
                                <TabsContent key={cat.id} value={cat.id} className="mt-0">
                                     <Card>
                                        <CardHeader>
                                            <CardTitle>{cat.name}</CardTitle>
                                            <CardDescription>This is a <span className="font-semibold">{cat.type}</span> category. Items here will appear on the {cat.type === 'Non-Current Asset (for Balance Sheet)' ? 'Balance Sheet' : 'Income Statement'}.</CardDescription>
                                        </CardHeader>
                                        <CardContent>
                                            <DataTable columns={expenditureColumns} data={allExpensesForClassification.filter(e => e.expenseCategoryId === cat.id)}>
                                                 <DataTableToolbar 
                                                    onDelete={canBulkDelete ? handleBulkDeleteExpenditures : undefined}
                                                    filterColumn="description"
                                                 >
                                                    {selectedRowIds.length > 0 && (
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="outline" size="sm">
                                                                    Move to Category
                                                                    <ChevronDown className="ml-2 h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent>
                                                                <DropdownMenuItem onSelect={() => handleUnclassifyExpenditures()}>
                                                                    Unclassified
                                                                </DropdownMenuItem>
                                                                <Separator />
                                                                {expenseCategories.filter(c => c.id !== cat.id).map(c => (
                                                                    <DropdownMenuItem key={c.id} onSelect={() => handleMoveToExpenditureCategory(c.id)}>
                                                                        {c.name}
                                                                    </DropdownMenuItem>
                                                                ))}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    )}
                                                 </DataTableToolbar>
                                            </DataTable>
                                        </CardContent>
                                    </Card>
                                </TabsContent>
                            ))}
                        </div>
                    </div>
                </Tabs>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="fixed-assets">
            <Card>
                <CardHeader>
                    <CardTitle>Non-Current Assets</CardTitle>
                    <CardDescription>A register of all capital expenditures classified as Non-Current Assets.</CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable columns={fixedAssetsColumns} data={fixedAssetsData}>
                        <DataTableToolbar filterColumn="description" onDelete={canBulkDelete ? handleBulkDeleteFixedAssets : undefined} />
                    </DataTable>
                </CardContent>
            </Card>
        </TabsContent>
         <TabsContent value="sold-assets">
            <Card>
                <CardHeader>
                    <CardTitle>Sold Assets</CardTitle>
                    <CardDescription>A register of all previously owned assets that have been sold.</CardDescription>
                </CardHeader>
                <CardContent>
                    <DataTable columns={soldAssetsColumns} data={soldAssetsData}>
                        <DataTableToolbar 
                            filterColumn="description" 
                            onDelete={canBulkDelete ? handleBulkDeleteSoldAssets : undefined}
                        />
                    </DataTable>
                </CardContent>
            </Card>
        </TabsContent>
      </Tabs>

       <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{editingCategory?.id ? 'Edit Category' : 'Create New Category'}</DialogTitle>
              <DialogDescription>
                Categorize your expenses to appear on the correct financial statement.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="category-name">Category Name</Label>
                <Input
                  id="category-name"
                  value={editingCategory?.name}
                  onChange={(e) => setEditingCategory(prev => ({...prev!, name: e.target.value}))}
                  placeholder="e.g., Fuel & Diesel, Vehicles"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="category-type">Category Type</Label>
                 <select
                    id="category-type"
                    value={editingCategory?.type}
                    onChange={(e) => setEditingCategory(prev => ({...prev, type: e.target.value as any}))}
                    className="w-full h-10 border border-input bg-background rounded-md px-3 py-2 text-sm"
                >
                    <option value="Cost of Sales (for Income Statement)">Cost of Sales (for Income Statement)</option>
                    <option value="Operating Expense (for Income Statement)">Operating Expense (for Income Statement)</option>
                    <option value="Non-Current Asset (for Balance Sheet)">Non-Current Asset (for Balance Sheet)</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCategoryDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSaveCategory}>Save Category</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={isDepreciationDialogOpen} onOpenChange={setIsDepreciationDialogOpen}>
            <DialogContent className="sm:max-w-4xl">
                 <DialogHeader>
                    <DialogTitle>Calculate Depreciation</DialogTitle>
                    <DialogDescription>
                        For asset: <span className="font-semibold">{editingAsset?.description}</span>
                    </DialogDescription>
                </DialogHeader>
                <div className="grid md:grid-cols-2 gap-6 py-4">
                  <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="depreciation-method">Depreciation Method</Label>
                        <select
                            id="depreciation-method"
                            value={depreciationMethod}
                            onChange={(e) => setDepreciationMethod(e.target.value as any)}
                            className="w-full h-10 border border-input bg-background rounded-md px-3 py-2 text-sm"
                        >
                            <option value="Straight-Line">Straight-Line</option>
                            <option value="Reducing Balance">Reducing Balance</option>
                            <option value="Sum of Years' Digits">Sum of Years' Digits</option>
                            <option value="Capital Allowance">Capital Allowance (for Tax)</option>
                        </select>
                    </div>

                    {(depreciationMethod === 'Straight-Line' || depreciationMethod === "Sum of Years' Digits" || depreciationMethod === 'Reducing Balance') && (
                        <div className="space-y-2">
                            <Label htmlFor="useful-life">Useful Life (Years)</Label>
                            <Input id="useful-life" type="number" value={usefulLife} onChange={(e) => setUsefulLife(Number(e.target.value))}/>
                        </div>
                    )}
                    
                    {(depreciationMethod === 'Straight-Line' || depreciationMethod === "Sum of Years' Digits") && (
                        <div className="space-y-2">
                            <Label htmlFor="salvage-value">Salvage Value</Label>
                            <Input id="salvage-value" type="number" step="0.01" value={salvageValue} onChange={(e) => setSalvageValue(Number(e.target.value))}/>
                        </div>
                    )}

                    {depreciationMethod === 'Reducing Balance' && (
                        <div className="space-y-2">
                            <Label htmlFor="depreciation-rate">Depreciation Rate (%)</Label>
                            <Input id="depreciation-rate" type="number" step="0.01" value={depreciationRate} onChange={(e) => setDepreciationRate(Number(e.target.value))}/>
                        </div>
                    )}
                    
                    {depreciationMethod === 'Capital Allowance' && (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="initial-allowance-rate">Initial Allowance Rate (%)</Label>
                                <Input id="initial-allowance-rate" type="number" step="0.01" value={initialAllowanceRate} onChange={(e) => setInitialAllowanceRate(Number(e.target.value))}/>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="annual-allowance-rate">Annual Allowance Rate (%)</Label>
                                <Input id="annual-allowance-rate" type="number" step="0.01" value={annualAllowanceRate} onChange={(e) => setAnnualAllowanceRate(Number(e.target.value))}/>
                            </div>
                        </>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Depreciation Schedule</Label>
                    <ScrollArea className="h-60">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Year</TableHead>
                                    <TableHead className="text-right">Depreciation</TableHead>
                                    <TableHead className="text-right">Net Book Value</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {depreciationSchedule.length > 0 ? depreciationSchedule.map(row => (
                                    <TableRow key={row.year}>
                                        <TableCell>{row.year}</TableCell>
                                        <TableCell className="text-right">{currency}{row.depreciation.toFixed(2)}</TableCell>
                                        <TableCell className="text-right">{currency}{row.nbv.toFixed(2)}</TableCell>
                                    </TableRow>
                                )) : (
                                    <TableRow><TableCell colSpan={3} className="text-center">Select a method to view schedule.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </ScrollArea>
                  </div>
                </div>
                 <DialogFooter>
                    <Button variant="outline" onClick={() => setIsDepreciationDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleSaveDepreciation}>Save Depreciation</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        
        <Dialog open={isSaleDialogOpen} onOpenChange={setIsSaleDialogOpen}>
            <DialogContent className="max-w-4xl">
                <DialogHeader>
                    <DialogTitle>Record Asset Sale</DialogTitle>
                    <DialogDescription>Record the sale of "{assetToSell?.description}".</DialogDescription>
                </DialogHeader>
                {assetToSell && (
                    <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                        <div className="space-y-4">
                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="buyer-name" className="text-right">Customer</Label>
                                <div className="col-span-3">
                                    <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" role="combobox" className="w-full justify-between">
                                                <span className="truncate">{saleDetails.buyerName || "Select or create customer..."}</span>
                                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                                <CommandInput 
                                                    placeholder="Search or type to create..." 
                                                    onValueChange={(search) => setNewCustomerName(search)}
                                                />
                                                <CommandList>
                                                    <CommandEmpty>
                                                        <Button variant="ghost" className="w-full" onClick={() => handleCreateNewCustomer(newCustomerName)}>
                                                            Create "{newCustomerName}"
                                                        </Button>
                                                    </CommandEmpty>
                                                    <CommandGroup>
                                                        {customers.map(c => (
                                                            <CommandItem
                                                                key={c.id}
                                                                value={c.name}
                                                                onSelect={() => handleSelectCustomer(c.id)}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", saleDetails.buyerName === c.name ? "opacity-100" : "opacity-0")}/>
                                                                {c.name}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                </div>
                            </div>
                             <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                <Label htmlFor="sale-description" className="text-right pt-2">Description</Label>
                                <Textarea id="sale-description" value={saleDetails.description} onChange={(e) => setSaleDetails(prev => ({...prev, description: e.target.value}))} className="col-span-3" />
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="sale-date" className="text-right">Sale Date</Label>
                                <Input id="sale-date" type="date" value={saleDetails.saleDate ? format(new Date(saleDetails.saleDate), 'yyyy-MM-dd') : ''} onChange={(e) => setSaleDetails(prev => ({...prev, saleDate: e.target.value}))} className="col-span-3" />
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                                <Label htmlFor="payment-status" className="text-right">Payment Status</Label>
                                <Select
                                    value={saleDetails.paymentStatus}
                                    onValueChange={(value: PaymentStatus) =>
                                        setSaleDetails((prev) => ({ ...prev, paymentStatus: value }))
                                    }
                                >
                                    <SelectTrigger id="payment-status" className="col-span-3">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Unpaid">Unpaid</SelectItem>
                                        <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                                        <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Separator />
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label>Payment History</Label>
                                    <Button size="sm" variant="outline" type="button" onClick={handleAddSalePayment}>
                                        <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                                    </Button>
                                </div>
                                <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                                    {(saleDetails.payments || []).length > 0 ? (
                                        (saleDetails.payments || []).map(p => (
                                            <div key={p.id} className="flex items-center gap-2">
                                                <Input type="date" value={format(new Date(p.date), 'yyyy-MM-dd')} onChange={(e) => handleSalePaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                                <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handleSalePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                                <Select value={p.method} onValueChange={(value) => handleSalePaymentChange(p.id, 'method', value)}>
                                                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                        {paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemoveSalePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                                            </div>
                                        ))
                                    ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                                </div>
                            </div>
                            <Separator/>
                             <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label>Sale Documents</Label>
                                    <Button size="sm" variant="outline" type="button" onClick={() => setIsUploadDialogOpen(true)}>
                                        <UploadCloud className="mr-2 h-4 w-4"/> Upload
                                    </Button>
                                </div>
                                <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                                     {(saleDetails.saleDocuments || []).length > 0 ? (
                                         (saleDetails.saleDocuments || []).map(doc => (
                                             <div key={doc.path} className="flex items-center gap-2 text-sm p-1">
                                                 <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                 <span className="truncate flex-1">{doc.path.split('/').pop()}</span>
                                             </div>
                                         ))
                                     ) : <p className="text-xs text-center text-muted-foreground p-2">No documents uploaded.</p>}
                                </div>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>Item Being Sold</Label>
                            <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                                <div className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md">
                                    <div>
                                        <p className="font-medium">{assetToSell?.description}</p>
                                        <p className="text-xs text-muted-foreground">Qty: 1</p>
                                    </div>
                                    <Input
                                        type="number"
                                        step="0.01"
                                        className="h-8 w-32 text-right"
                                        value={saleDetails.salePrice}
                                        onChange={(e) => setSaleDetails(prev => ({...prev, salePrice: Number(e.target.value)}))}
                                    />
                                </div>
                            </div>
                            <div className="flex justify-end font-bold text-lg pr-2">
                                Total: {currency}{saleDetails.salePrice?.toFixed(2) || '0.00'}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsSaleDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmSale}>Confirm Sale</Button>
                    </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
        
        {/* Add New Customer Dialog */}
        <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
          <DialogContent>
            <form onSubmit={handleSaveNewCustomer}>
              <DialogHeader>
                <DialogTitle>Create New Customer</DialogTitle>
                <DialogDescription>Add a new customer to your client base.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="new-customer-name">Name</Label>
                    <Input id="new-customer-name" name="name" defaultValue={newCustomerName} required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-customer-email">Email</Label>
                    <Input id="new-customer-email" name="email" type="email" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-customer-phone">Phone</Label>
                    <Input id="new-customer-phone" name="phone" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsNewCustomerDialogOpen(false)}>Cancel</Button>
                <Button type="submit">Save Customer</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        
        {assetToSell && (
            <DocumentUploadDialog 
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                assetSale={{ assetId: assetToSell.id, buyerName: saleDetails.buyerName || 'Unknown' }}
                subfolder="receipts"
                onUploadComplete={handleUploadComplete}
            />
        )}

        <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>Print Preview: {documentToPrint?.type}</DialogTitle>
                </DialogHeader>
                <div className="flex-1 min-h-0">
                    <ScrollArea className="h-full bg-secondary rounded-md p-4">
                        <div className="flex justify-center">
                            {documentToPrint && <PrintableDocument ref={printRef} data={documentToPrint.data} type={documentToPrint.type} items={documentToPrint.data.items} hideInvoicePaymentStatus={true} />}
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
  )
}
