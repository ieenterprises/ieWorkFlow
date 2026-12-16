
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { GeneralJournalLedgerEntry, Request, RequestItem, DocumentReference, Payment, PaymentStatus } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, Printer, FileDown, Check, ChevronsUpDown, Eye, ExternalLink, Download, Import, Send, RefreshCw, Store } from "lucide-react";
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { printHtmlElement } from '@/lib/print-utils';
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { getColumns, type GeneralJournalLedgerRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Progress } from "@/components/ui/progress";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { cn } from "@/lib/utils";
import { useRouter, usePathname } from "next/navigation";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";


const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_ENTRY: Partial<GeneralJournalLedgerEntry> = {
  purchaseOrderNumber: '',
  requestedById: "",
  assignedToIds: [],
  date: new Date().toISOString(),
  status: "Pending",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
  isStockRequisition: false,
  manualEntryCategory: "none", 
};

const EMPTY_ITEM: RequestItem = {
  id: uid(),
  name: "",
  quantity: 1,
  price: 0,
  inventoryItemId: null,
};

const adjustmentCategories = [
    { value: 'none', label: "None / Standard Entry" },
    { value: 'capital', label: "Owner's Capital" },
    { value: 'drawings', label: "Owner's Drawings" },
    { value: 'dividends', label: "Dividends Paid" },
    { value: 'investmentIncome', label: "Investment Income" },
    { value: 'shortTermLoans', label: "Short-term Loans" },
    { value: 'longTermLoans', label: "Long-term Loans" },
    { value: 'interestExpense', label: "Interest Expense" },
    { value: 'costOfSales', label: "Cost of Sales" },
    { value: 'operating', label: "Operating Expense" },
    { value: 'cash', label: "Cash Adjustment" },
    { value: 'accruedExpenses', label: 'Accrued Expenses' },
    { value: 'taxPayable', label: 'Tax Payable' },
    { value: 'leaseLiabilities', label: 'Lease Liabilities' },
    { value: 'deferredTaxes', label: 'Deferred Taxes' },
    { value: 'assets', label: 'Manual Non-Current Asset' },
];

const directAmountCategories = [
    'capital', 'drawings', 'dividends', 'investmentIncome', 'shortTermLoans',
    'longTermLoans', 'interestExpense', 'costOfSales', 'operating',
    'cash', 'accruedExpenses', 'taxPayable', 'leaseLiabilities', 'deferredTaxes', 'assets'
];

const PreviewContent = ({ fileUrl, fileType }: { fileUrl: string, fileType: string }) => {
    const isOfficeDoc = fileType.includes('officedocument') || fileType.includes('msword') || fileType.includes('mspowerpoint') || fileType.includes('msexcel') || fileType === 'application/pdf';

    if (fileType.startsWith('image/')) {
        return <img src={fileUrl} alt="File preview" className="max-w-full max-h-[80vh] mx-auto" />;
    }
    if (fileType.startsWith('video/')) {
        return <video controls src={fileUrl} className="w-full max-h-[80vh]" />;
    }
    if (fileType.startsWith('audio/')) {
        return <audio controls src={fileUrl} className="w-full" />;
    }
    if (isOfficeDoc) {
        const googleDocsUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
        return <iframe src={googleDocsUrl} className="w-full h-full border-0" title="Document Preview" />;
    }

    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <p className="text-lg font-semibold mb-4">Preview not available</p>
            <p className="text-muted-foreground mb-6">This file type cannot be previewed directly in the browser.</p>
            <Button asChild>
                <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Open in New Tab
                </a>
            </Button>
        </div>
    );
};


export default function GeneralJournalLedgerPage() {
  const { 
    generalJournalLedgerEntries, 
    inventory,
    inventoryCategories, 
    users, 
    loggedInUser, 
    currency, 
    exchangeRates,
    jobOrders, 
    paymentTypes, 
    suppliers, 
    addSupplier,
    addRequest,
    deleteGeneralJournalLedgerEntry
  } = useSettings();
  const [isEntryDialogOpen, setIsEntryDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<GeneralJournalLedgerEntry> | null>(null);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [entryToPrint, setEntryToPrint] = useState<GeneralJournalLedgerEntry | null>(null);
  const [isVendorMode, setIsVendorMode] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isManualItem, setIsManualItem] = useState(true);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ jobOrder?: any, requisition?: any } | null>(null);
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [jobOrderPopover, setJobOrderPopover] = useState(false);
  const [inventoryPopover, setInventoryPopover] = useState(false);
  const [inventorySearch, setInventorySearch] = useState("");

  const [newVendorName, setNewVendorName] = useState('');
  const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  const [entryToPreview, setEntryToPreview] = useState<GeneralJournalLedgerEntry | null>(null);
  const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const handleOpenEntryDialog = (entry: Partial<GeneralJournalLedgerEntry> | null) => {
    const initialEntry = entry ? { ...entry } : { ...EMPTY_ENTRY, requestedById: loggedInUser?.id };
    if (!initialEntry.manualEntryCategory) {
        initialEntry.manualEntryCategory = 'none';
    }
    setEditingEntry(initialEntry);
    setIsEntryDialogOpen(true);
  };
  
  const handleSaveEntry = async () => {
    if (!editingEntry || !loggedInUser?.businessId) {
      toast({ title: "Error", description: "User or business not identified.", variant: "destructive" });
      return;
    }
    
    if (!editingEntry.description) {
        toast({ title: "Description Required", description: "Please provide a description for this entry.", variant: "destructive" });
        return;
    }

    const isDirectAmountEntry = editingEntry.manualEntryCategory && directAmountCategories.includes(editingEntry.manualEntryCategory);
    let finalItems = editingEntry.items || [];
    let finalTotalCost = 0;

    if (isDirectAmountEntry) {
        finalTotalCost = editingEntry.totalCost || 0;
        finalItems = [{ id: uid(), name: editingEntry.description, quantity: 1, price: finalTotalCost, inventoryItemId: null }];
    } else {
        finalTotalCost = finalItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
    }
    
    const baseEntryData: Omit<GeneralJournalLedgerEntry, 'id' | 'businessId'> & { businessId: string } = {
        purchaseOrderNumber: editingEntry.purchaseOrderNumber || '',
        requestedById: editingEntry.requestedById || loggedInUser.id,
        assignedToIds: editingEntry.assignedToIds || [],
        vendorId: editingEntry.vendorId || "",
        vendorName: editingEntry.vendorName || "",
        jobOrderId: editingEntry.jobOrderId || "",
        date: editingEntry.date || new Date().toISOString(),
        status: editingEntry.status || "Pending",
        items: finalItems,
        totalCost: finalTotalCost,
        requestDocuments: editingEntry.requestDocuments || [],
        description: editingEntry.description || "",
        businessId: loggedInUser.businessId,
        paymentStatus: 'Unpaid',
        payments: [],
        isStockRequisition: editingEntry.isStockRequisition || false,
        isMovedToInventory: editingEntry.isMovedToInventory || false,
    };

    const entryData: any = { ...baseEntryData };

    if (editingEntry.manualEntryCategory && editingEntry.manualEntryCategory !== 'none') {
        entryData.manualEntryCategory = editingEntry.manualEntryCategory;
    }
    
    try {
      if (editingEntry.id) {
        const { businessId, ...updateData } = entryData;
        await updateDoc(doc(db, 'general_journal_ledger', editingEntry.id), updateData);
        toast({ title: "Entry Updated" });
      } else {
        await addDoc(collection(db, 'general_journal_ledger'), entryData);
        toast({ title: "Entry Created" });
      }
      setIsEntryDialogOpen(false);
      setEditingEntry(null);
    } catch (error: any) {
      console.error("Error saving entry:", error);
      toast({ title: "Error saving entry", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    try {
        const targetEntry = generalJournalLedgerEntries.find(e => e.id === entryId);
        await archiveAndSoftDelete({
          collectionName: 'general_journal_ledger',
          id: entryId,
          docData: targetEntry,
          user: loggedInUser,
          businessId: loggedInUser?.businessId,
        });
        toast({ title: "Entry Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error deleting entry", description: error.message, variant: "destructive" });
    }
  };

  const handleBulkDelete = async (selectedIds: string[]) => {
    try {
      for (const id of selectedIds) {
        const targetEntry = generalJournalLedgerEntries.find(e => e.id === id);
        await archiveAndSoftDelete({
          collectionName: 'general_journal_ledger',
          id,
          docData: targetEntry,
          user: loggedInUser,
          businessId: loggedInUser?.businessId,
        });
      }
      toast({
        title: `${selectedIds.length} entr(y/ies) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({
        title: "Error deleting entries",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleMoveToRequisitions = async (entry: GeneralJournalLedgerEntry) => {
    if (!loggedInUser?.businessId) return;
    try {
        const requisitionData = {
            date: entry.date,
            description: entry.description,
            items: entry.items,
            payments: entry.payments || [],
            paymentStatus: entry.paymentStatus || 'Unpaid',
            requestDocuments: entry.requestDocuments || [],
            requestedById: entry.requestedById,
            status: entry.status,
            totalCost: entry.totalCost,
            assignedToIds: entry.assignedToIds || [],
            vendorId: entry.vendorId || "",
            vendorName: entry.vendorName || "",
            jobOrderId: entry.jobOrderId || "",
        };

        await addRequest(requisitionData);
        await deleteGeneralJournalLedgerEntry(entry.id);

        toast({
            title: "Moved to Requisitions",
            description: "The entry has been successfully moved.",
        });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({
            title: "Error Moving Entry",
            description: `Could not move the entry to requisitions: ${error.message}`,
            variant: "destructive",
        });
    }
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_ITEM, id: uid() };

    let initialIsManual = true;
    if (editingEntry?.items && editingEntry.items.length > 0 && editingEntry.items.every(i => i.inventoryItemId)) {
        initialIsManual = false;
    }
    
    setEditingItem(newItem);
    setItemTotalPrice((newItem.price || 0) * (newItem.quantity || 0));
    setIsManualItem(item ? !item.inventoryItemId : initialIsManual);
    setIsItemDialogOpen(true);
  };
  
   const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPrice = parseFloat(e.target.value) || 0;
    if (editingItem) {
        setEditingItem(prev => ({...prev!, price: newPrice}));
        setItemTotalPrice(newPrice * editingItem.quantity);
    }
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newQuantity = parseInt(e.target.value, 10) || 0;
      if (editingItem) {
        setEditingItem(prev => ({...prev!, quantity: newQuantity}));
        setItemTotalPrice(newQuantity * (editingItem.price || 0));
      }
  };
  
  const handleTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newTotal = parseFloat(e.target.value) || 0;
      setItemTotalPrice(newTotal);
      if (editingItem?.quantity && editingItem.quantity > 0) {
          const newPrice = newTotal / editingItem.quantity;
          setEditingItem(prev => ({...prev!, price: parseFloat(newPrice.toFixed(2))}));
      }
  };

  const handleSaveItem = () => {
    if (!editingItem || !editingEntry) return;
    
    let updatedItems = [...(editingEntry.items || [])];
    const existingIndex = updatedItems.findIndex(i => i.id === editingItem.id);

    if (existingIndex > -1) {
        updatedItems[existingIndex] = editingItem;
    } else {
        updatedItems.push(editingItem);
    }

    setEditingEntry(prev => ({ ...prev, items: updatedItems }));
    setIsItemDialogOpen(false);
    setEditingItem(null);
  };
  
  const handleInventoryItemSelect = (itemId: string) => {
      const selectedInventoryItem = inventory.find(i => i.id === itemId);
      if (selectedInventoryItem && editingItem) {
          const updatedItem = {
              ...editingItem,
              name: selectedInventoryItem.name,
              price: selectedInventoryItem.price,
              inventoryItemId: selectedInventoryItem.id,
          };
          setEditingItem(updatedItem);
          setItemTotalPrice(updatedItem.price * updatedItem.quantity);
          setInventoryPopover(false);
      }
  }

  const handleDeleteItem = (itemId: string) => {
    if (!editingEntry) return;
    setEditingEntry(prev => ({
        ...prev,
        items: prev?.items?.filter(i => i.id !== itemId),
    }));
  };

  const handleSetManualItem = (manual: boolean) => {
    setIsManualItem(manual);
    if (manual && editingItem) {
        setEditingItem(prev => ({
            ...prev!,
            name: '',
            price: 0,
            inventoryItemId: null
        }));
        setItemTotalPrice(0);
    }
  };

  const handleOpenUploadDialog = () => {
    if (!editingEntry) return;
    setIsUploadDialogOpen(true);
  };
  
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!editingEntry) return;
      setEditingEntry(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
  };

  const handleOpenPrintDialog = (entry: GeneralJournalLedgerEntry) => {
    setIsVendorMode(false);
    setEntryToPrint(entry);
    setIsPrintDialogOpen(true);
  };
  
  const handlePreviewEntry = (entry: GeneralJournalLedgerEntry) => {
    setEntryToPreview(entry);
    setIsPreviewDialogOpen(true);
  };

  const handlePreviewDocument = async (doc: DocumentReference) => {
    if (!loggedInUser?.businessId) return;
    try {
        const url = await getPublicUrl(loggedInUser.businessId, doc.path);
        const extension = doc.path.split('.').pop()?.toLowerCase();
        let fileType = 'application/octet-stream';
        if (extension === 'pdf') fileType = 'application/pdf';
        else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
        else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        
        setPreviewFile({
            url,
            name: doc.path.split('/').pop() || 'Document',
            type: fileType, 
        });
        setIsDocPreviewOpen(true);
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ variant: 'destructive', title: 'Error Loading Document', description: error.message });
    }
  };


  const handlePrintDocument = () => {
    if (!printRef.current || !entryToPrint) return;
    const docTitle = `general-journal-ledger-${entryToPrint.id.substring(0, 7)}`;
    printHtmlElement(printRef.current, docTitle);
  };

  const handleGeneratePdf = async () => {
    if (!printRef.current || !entryToPrint || !loggedInUser?.businessId) return;

    setIsGeneratingPdf(true);
    try {
        const content = printRef.current;
        const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
        const pdfBlob = pdf.output('blob');
        
        const fileName = `general-journal-ledger-${entryToPrint.id.substring(0, 7)}.pdf`;
        const filePath = `generated_documents/${fileName}`;

        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
        
        const url = await getPublicUrl(loggedInUser.businessId, filePath);

        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');

    } catch (error: any) {
        console.error("PDF Generation/Upload Error: ", error);
        toast({
            title: "Error Processing PDF",
            description: `An unexpected error occurred: ${error.message}`,
            variant: "destructive"
        });
    } finally {
        setIsGeneratingPdf(false);
        setIsPrintDialogOpen(false);
    }
  };

  const handleExportTemplate = async () => {
    if (!loggedInUser?.businessId) return;
    const headers = ["Item Name", "Quantity", "Unit Price", "Total Price"];
    const csv = Papa.unparse([headers]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const fileName = "ledger_items_template.csv";
    const filePath = `generated_documents/${fileName}`;

    try {
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
        const url = await getPublicUrl(loggedInUser.businessId, filePath);
        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Template Generation Failed", description: error.message, variant: "destructive" });
    }
  };

  const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editingEntry) return;

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
            try {
                const newItems = results.data.map((row: any, index: number) => {
                    const name = row["Item Name"];
                    const quantity = parseInt(row["Quantity"], 10);
                    const unitPrice = parseFloat(row["Unit Price"]);
                    const totalPrice = parseFloat(row["Total Price"]);

                    if (!name || isNaN(quantity)) {
                        throw new Error(`Row ${index + 2}: 'Item Name' and 'Quantity' are required.`);
                    }

                    let finalPrice = 0;
                    if (!isNaN(unitPrice)) {
                        finalPrice = unitPrice;
                    } else if (!isNaN(totalPrice) && quantity > 0) {
                        finalPrice = parseFloat((totalPrice / quantity).toFixed(2));
                    } else {
                        throw new Error(`Row ${index + 2}: You must provide either 'Unit Price' or 'Total Price'.`);
                    }

                    return {
                        id: uid(),
                        name,
                        quantity,
                        price: finalPrice,
                        inventoryItemId: null,
                    };
                });

                const combinedItems = [...(editingEntry.items || []), ...newItems];
                setEditingEntry(prev => prev ? ({ ...prev, items: combinedItems }) : null);
                toast({ title: "Import Successful", description: `${newItems.length} items have been added.` });
                setIsItemDialogOpen(false);

            } catch (error: any) {
                  console.error("Application error:", error);
                toast({ title: "Import Error", description: error.message, variant: "destructive" });
            }
        },
        error: (error: any) => {
            toast({ title: "Import Error", description: error.message, variant: "destructive" });
        }
    });

    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };
  
  const handleAddPayment = () => {
    if (!editingEntry) return;
    const newPayments = [...(editingEntry.payments || []), { ...EMPTY_ITEM, id: uid(), amount: 0, date: new Date().toISOString(), method: 'Cash' }];
    setEditingEntry(prev => prev ? ({ ...prev, payments: newPayments }) : null);
  };

  const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
      if (!editingEntry) return;
      const updatedPayments = (editingEntry.payments || []).map((p: any) => {
          if (p.id === paymentId) {
              return { ...p, [field]: value };
          }
          return p;
      });
      setEditingEntry(prev => prev ? ({ ...prev, payments: updatedPayments }) : null);
  };

  const handleRemovePayment = (paymentId: string) => {
      if (!editingEntry) return;
      const updatedPayments = (editingEntry.payments || []).filter((p: any) => p.id !== paymentId);
      setEditingEntry(prev => prev ? ({ ...prev, payments: updatedPayments }) : null);
  };

  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find(s => s.id === vendorId);
    if (vendor) {
        setEditingEntry(prev => {
            if (!prev) return null;
            const currentIds = (prev.vendorId?.split(',') || []).filter(Boolean);
            const currentNames = (prev.vendorName?.split(', ') || []).filter(Boolean);
            const isSelected = currentIds.includes(vendorId);
            const newIds = isSelected ? currentIds.filter(id => id !== vendorId) : [...currentIds, vendorId];
            const newNames = isSelected ? currentNames.filter(name => name !== vendor.name) : [...currentNames, vendor.name];
            return { ...prev, vendorId: newIds.join(','), vendorName: newNames.join(', ') };
        });
    }
  };

  const handleCreateNewVendor = (name: string) => {
    setNewVendorName(name);
    setIsNewVendorDialogOpen(true);
  };
  
  const handleSaveNewVendor = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("name") as string;
    const contactPerson = (formData.get("contactPerson") as string) || '';
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;
    const address = (formData.get("address") as string) || '';
  
    if (!name) { toast({ title: "Name is required", variant: "destructive" }); return; }
    try {
      await addSupplier({
        name,
        email,
        phone,
        address: address.trim() || null,
        contactPerson: contactPerson.trim() || null,
      });
      toast({ title: "Supplier Created", description: `"${name}" has been added.` });
      setIsNewVendorDialogOpen(false);
      setVendorPopoverOpen(false);
      const newSupplier = suppliers.find(s => s.name === name);
      if (newSupplier) { handleSelectVendor(newSupplier.id); }
      setNewVendorName('');
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };
  
  const { isInventorySource, isManualSource } = useMemo(() => {
    if (!editingEntry?.items || editingEntry.items.length === 0) {
      return { isInventorySource: false, isManualSource: false };
    }
    const hasInventoryItem = editingEntry.items.some(i => i.inventoryItemId);
    const hasManualItem = editingEntry.items.some(i => !i.inventoryItemId);
    return { isInventorySource: hasInventoryItem, isManualSource: hasManualItem };
  }, [editingEntry?.items]);


  const tableData = useMemo<GeneralJournalLedgerRow[]>(() => {
    return generalJournalLedgerEntries.map(req => {
        const approvalNames = (req.approvals || [])
            .map(approval => approval.userName)
            .filter(Boolean);

        const currentAssigneeNames: string[] = (req.assignedToIds || [])
            .map(id => users.find(u => u.id === id)?.name)
            .filter((name): name is string => Boolean(name));
        
        let fullAssigneeName = approvalNames.join(' -> ');
        if (req.status !== 'Approved' && req.status !== 'Rejected' && req.status !== 'Completed' && currentAssigneeNames.length > 0) {
            if (approvalNames.length === 0 || approvalNames[approvalNames.length - 1] !== currentAssigneeNames[0]) {
              fullAssigneeName += (fullAssigneeName ? ' -> ' : '') + currentAssigneeNames.join(', ');
            } else if (currentAssigneeNames.length > 1) {
              fullAssigneeName += ' -> ' + currentAssigneeNames.slice(1).join(', ');
            }
        }
        
        const approvedByName = req.approvedById ? (users.find(u => u.id === req.approvedById)?.name || 'N/A') : 'N/A';

        return {
            ...req,
            jobOrderNumber: jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber,
            requesterName: users.find(u => u.id === req.requestedById)?.name,
            assigneeName: fullAssigneeName || 'Unassigned',
            approvedByName,
            currentAssigneeNames,
        }
    });
  }, [generalJournalLedgerEntries, jobOrders, users]);
  
  const columns = useMemo(() => getColumns({ currency, exchangeRates, loggedInUser, handleOpenEntryDialog, handleOpenPrintDialog, handleDeleteEntry, handlePreviewEntry, handleMoveToRequisitions }), [currency, exchangeRates, loggedInUser]);

  const showDirectAmountInput = editingEntry?.manualEntryCategory && directAmountCategories.includes(editingEntry.manualEntryCategory);
  const showStandardRequisition = editingEntry?.manualEntryCategory === 'none';
  
  return (
    <div className="space-y-8">
      <PageHeader title="General Journal Ledger" description="Create and manage journal entries." />
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar
          filterColumn="description"
          onDelete={handleBulkDelete}
        >
            <div className="flex items-center gap-2">
                <Button onClick={() => handleOpenEntryDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Entry</Button>
            </div>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Entry Dialog */}
      <Dialog open={isEntryDialogOpen} onOpenChange={setIsEntryDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingEntry?.id ? "Edit Entry" : "Create New Entry"}</DialogTitle>
          </DialogHeader>
          {editingEntry && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
                     <div className="space-y-2">
                        <Label htmlFor="manualEntryCategory">Accounting Category</Label>
                        <Select
                            value={editingEntry.manualEntryCategory || 'none'}
                            onValueChange={(value) => {
                                const isDirectAmount = directAmountCategories.includes(value);
                                const currentDescription = editingEntry.description || '';
                                let newDescription = currentDescription;

                                if (isDirectAmount && (currentDescription === '' || adjustmentCategories.some(c => c.label === currentDescription))) {
                                    newDescription = adjustmentCategories.find(c => c.value === value)?.label || '';
                                }

                                setEditingEntry((prev) => ({ 
                                    ...prev, 
                                    manualEntryCategory: value,
                                    description: newDescription,
                                    items: isDirectAmount ? [] : prev?.items 
                                }));
                            }}
                        >
                            <SelectTrigger id="manualEntryCategory"><SelectValue placeholder="Select a category..."/></SelectTrigger>
                            <SelectContent>
                                {adjustmentCategories.map(cat => (
                                    <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {showStandardRequisition && (
                      <>
                        <div className="space-y-2">
                            <Label htmlFor="job-order">Job Association (Optional)</Label>
                            <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                                <PopoverTrigger asChild>
                                    <Button variant="outline" role="combobox" className="w-full justify-between">
                                        <span className="truncate">
                                            {(() => {
                                                const id = editingEntry.jobOrderId;
                                                if (id === 'FOR_STOCK') return "For Stock";
                                                if (id === 'GENERAL_EXPENSE') return "General Expense";
                                                if (id) {
                                                    const jo = jobOrders.find(jo => jo.id === id);
                                                    return jo ? `#${jo.jobOrderNumber} - ${jo.customerName}` : "Select...";
                                                }
                                                return "Select...";
                                            })()}
                                        </span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command>
                                        <CommandInput placeholder="Search jobs..." />
                                        <CommandList>
                                            <CommandEmpty>No jobs found.</CommandEmpty>
                                            <CommandGroup>
                                                <CommandItem onSelect={() => { setEditingEntry(p => ({...p, jobOrderId: 'FOR_STOCK'})); setJobOrderPopover(false); }}>
                                                    <Check className={cn("mr-2 h-4 w-4", editingEntry.jobOrderId === 'FOR_STOCK' ? "opacity-100" : "opacity-0")} />
                                                    For Stock
                                                </CommandItem>
                                                <CommandItem onSelect={() => { setEditingEntry(p => ({...p, jobOrderId: 'GENERAL_EXPENSE'})); setJobOrderPopover(false); }}>
                                                    <Check className={cn("mr-2 h-4 w-4", editingEntry.jobOrderId === 'GENERAL_EXPENSE' ? "opacity-100" : "opacity-0")} />
                                                    General Expense
                                                </CommandItem>
                                                <Separator className="my-1"/>
                                                {jobOrders.map(jo => (
                                                    <CommandItem key={jo.id} value={`${jo.jobOrderNumber} ${jo.customerName}`} onSelect={() => { setEditingEntry(p => ({...p, jobOrderId: jo.id})); setJobOrderPopover(false); }}>
                                                        <Check className={cn("mr-2 h-4 w-4", editingEntry.jobOrderId === jo.id ? "opacity-100" : "opacity-0")} />
                                                        #{jo.jobOrderNumber} - {jo.customerName}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="assign-to">Assign To</Label>
                            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{editingEntry.assignedToIds && editingEntry.assignedToIds.length>0 ? editingEntry.assignedToIds.map(id=>users.find(u=>u.id===id)?.name).filter(Boolean).join(', '):"Select..."}</span></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput/><CommandList><CommandEmpty>No users found.</CommandEmpty><CommandGroup>{users.map(u=>{const isSelected = editingEntry.assignedToIds?.includes(u.id); return (<CommandItem key={u.id} onSelect={()=>{setEditingEntry(p=>{const newIds=isSelected?p?.assignedToIds?.filter(id=>id!==u.id):[...(p?.assignedToIds||[]),u.id];return {...p,assignedToIds:newIds}});}}><Check className={cn("mr-2 h-4 w-4",isSelected?"opacity-100":"opacity-0")}/>{u.name}</CommandItem>)})}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                        </div>
                      </>
                    )}
                    
                     <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea 
                            id="description"
                            placeholder="Provide a brief description for this entry..."
                            value={editingEntry.description || ""}
                            onChange={(e) => setEditingEntry(prev => ({...prev, description: e.target.value}))}
                            required
                        />
                    </div>
                </div>
                <div className="space-y-2">
                    {showDirectAmountInput ? (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="direct-amount">Amount</Label>
                                <Input id="direct-amount" type="number" step="0.01" value={editingEntry.totalCost} onChange={(e) => setEditingEntry(prev => ({...prev, totalCost: parseFloat(e.target.value) || 0 }))} placeholder="Enter positive or negative amount"/>
                                <p className="text-xs text-muted-foreground">For loans, use a positive amount for proceeds received and a negative amount for principal repaid.</p>
                            </div>
                            <Separator className="my-4"/>
                            <div className="space-y-2">
                                <div className="flex justify-between items-center">
                                    <Label>Supporting Documents</Label>
                                    <Button size="sm" variant="outline" type="button" onClick={handleOpenUploadDialog}>
                                        <UploadCloud className="mr-2 h-4 w-4"/> Upload
                                    </Button>
                                </div>
                                <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                                     {(editingEntry.requestDocuments || []).length > 0 ? (
                                         (editingEntry.requestDocuments || []).map(doc => {
                                             const docPath = typeof doc === 'string' ? doc : doc.path;
                                             return (
                                                 <div key={docPath} className="flex items-center gap-2 text-sm p-1">
                                                     <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                     <span className="truncate flex-1">{docPath.split('/').pop()}</span>
                                                 </div>
                                             )
                                         })
                                     ) : <p className="text-xs text-center text-muted-foreground p-2">No documents attached.</p>}
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                           <div className="flex justify-between items-center">
                                <Label>Items</Label>
                                <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                </Button>
                            </div>
                            <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                                {editingEntry.items?.map(item => (
                                    <div key={item.id} className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md">
                                        <div>
                                            <p className="font-medium">{item.name}</p>
                                            <p className="text-xs text-muted-foreground">{item.quantity} x {currency}{item.price.toFixed(2)} = {currency}{(item.quantity * item.price).toFixed(2)}</p>
                                        </div>
                                        <div>
                                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4"/></Button>
                                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteItem(item.id)}><XCircle className="h-4 w-4 text-destructive"/></Button>
                                        </div>
                                    </div>
                                ))}
                                {(!editingEntry.items || editingEntry.items.length === 0) && (
                                    <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                                )}
                            </div>
                             <div className="flex justify-end font-bold text-lg pr-2">Total: {currency}{(editingEntry.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}</div>
                        </>
                    )}
                    {showStandardRequisition && (
                        <div className="space-y-2 pt-4">
                            <Label htmlFor="vendor-name">Vendor Name (Supplier)</Label>
                            <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                                <PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{editingEntry.vendorName || "Select or create a supplier..."}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" /></Button></PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}><CommandInput placeholder="Search or type to create..." onValueChange={setNewVendorName}/><CommandList><CommandEmpty><Button variant="ghost" className="w-full" onClick={() => handleCreateNewVendor(newVendorName)}>Create "{newVendorName}"</Button></CommandEmpty><CommandGroup>{suppliers.map(s => { const isSelected = (editingEntry.vendorId?.split(',') || []).includes(s.id); return (<CommandItem key={s.id} value={s.name} onSelect={() => handleSelectVendor(s.id)}><Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")}/>{s.name}</CommandItem>)})}</CommandGroup></CommandList></Command></PopoverContent>
                            </Popover>
                        </div>
                    )}
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsEntryDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveEntry}>Save Entry</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      {/* Add/Edit Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
               <DialogHeader>
                <div className="flex justify-between items-center">
                    <DialogTitle>Add/Edit Item</DialogTitle>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={handleExportTemplate}><Download className="mr-2 h-4 w-4" /> Template</Button>
                        <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Import className="mr-2 h-4 w-4" /> Import</Button>
                        <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                    </div>
                </div>
              </DialogHeader>
              {editingItem && (
                  <div className="space-y-4 py-4">
                       <div className="flex items-center space-x-2">
                          <input type="radio" id="from-inventory" name="item-source" checked={!isManualItem} onChange={() => handleSetManualItem(false)} disabled={isManualSource}/>
                          <Label htmlFor="from-inventory" className={cn(isManualSource && "text-muted-foreground")}>Select from Inventory</Label>
                          <input type="radio" id="manual" name="item-source" checked={isManualItem} onChange={() => handleSetManualItem(true)} disabled={isInventorySource}/>
                          <Label htmlFor="manual" className={cn(isInventorySource && "text-muted-foreground")}>Add Manually</Label>
                      </div>

                      {!isManualItem ? (
                          <div className="space-y-2">
                            <Label>Inventory Item</Label>
                            <Popover open={inventoryPopover} onOpenChange={setInventoryPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={inventoryPopover}
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                            {editingItem.inventoryItemId
                                                ? inventory.find(i => i.id === editingItem.inventoryItemId)?.name
                                                : "Select an item..."}
                                        </span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <div className="p-2 border-b">
                                        <Input
                                            placeholder="Search inventory..."
                                            value={inventorySearch}
                                            onChange={(e) => setInventorySearch(e.target.value)}
                                            className="h-8"
                                        />
                                    </div>
                                    <ScrollArea className="h-64">
                                        <Accordion type="single" collapsible className="w-full">
                                            {inventoryCategories.map(category => {
                                                const categoryItems = inventory.filter(item => 
                                                    item.inventoryCategoryId === category.id &&
                                                    (inventorySearch === '' || item.name.toLowerCase().includes(inventorySearch.toLowerCase()))
                                                );

                                                if (categoryItems.length === 0) return null;

                                                return (
                                                    <AccordionItem value={category.id} key={category.id}>
                                                        <AccordionTrigger className="px-4 py-2 text-sm hover:no-underline">
                                                            {category.name}
                                                        </AccordionTrigger>
                                                        <AccordionContent>
                                                            <div className="flex flex-col">
                                                                {categoryItems.map(item => (
                                                                    <Button
                                                                        key={item.id}
                                                                        variant="ghost"
                                                                        className="justify-start h-auto px-4 py-2 text-left"
                                                                        onClick={() => handleInventoryItemSelect(item.id)}
                                                                        disabled={item.quantity <= 0}
                                                                    >
                                                                        <div className="flex items-center gap-2">
                                                                                <Check className={cn("h-4 w-4", editingItem?.inventoryItemId === item.id ? "opacity-100" : "opacity-0")}/>
                                                                                <div>
                                                                                    <p className={cn(item.quantity <= 0 ? "text-muted-foreground" : "")}>{item.name}</p>
                                                                                    <p className="text-xs text-muted-foreground">{item.quantity} in stock</p>
                                                                                </div>
                                                                            </div>
                                                                    </Button>
                                                                ))}
                                                            </div>
                                                        </AccordionContent>
                                                    </AccordionItem>
                                                );
                                            })}
                                        </Accordion>
                                        {inventory.filter(item => inventorySearch !== '' && item.name.toLowerCase().includes(inventorySearch.toLowerCase())).length === 0 && inventorySearch !== '' && (
                                            <p className="p-4 text-sm text-center text-muted-foreground">No items found for "{inventorySearch}".</p>
                                        )}
                                    </ScrollArea>
                                </PopoverContent>
                              </Popover>
                          </div>
                      ) : (
                          <>
                            <div className="space-y-2">
                                <Label htmlFor="item-name">Item Name</Label>
                                <Input id="item-name" value={editingItem.name} onChange={(e) => setEditingItem(p => p ? {...p, name: e.target.value} : null)} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="item-price">Unit Price</Label>
                                    <Input id="item-price" type="number" step="0.01" value={editingItem.price} onChange={handleUnitPriceChange} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="item-total-price">Total Price</Label>
                                    <Input id="item-total-price" type="number" step="0.01" value={itemTotalPrice} onChange={handleTotalPriceChange} />
                                </div>
                            </div>
                          </>
                      )}
                      
                      <div className="space-y-2">
                          <Label htmlFor="item-quantity">Quantity</Label>
                          <Input id="item-quantity" type="number" value={editingItem.quantity} onChange={handleQuantityChange} />
                      </div>
                  </div>
              )}
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleSaveItem}>Save Item</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
      
      <DocumentUploadDialog
        isOpen={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        folder="General Journal Ledger"
        onUploadComplete={handleUploadComplete}
      />
      
        {/* Print Dialog */}
        <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
            <DialogHeader>
                <DialogTitle>Print Preview</DialogTitle>
                <DialogDescription>Review the document before printing or downloading.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap items-center gap-3 py-1">
                <div className="flex items-center gap-2 p-1.5 px-2.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-800">
                    <div className="flex items-center space-x-2">
                        <Switch
                            id="journal-vendor-mode-switch"
                            checked={isVendorMode}
                            onCheckedChange={setIsVendorMode}
                        />
                        <Label htmlFor="journal-vendor-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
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
                    {entryToPrint && <PrintableRequest ref={printRef} data={entryToPrint} type="Requisition" isVendorMode={isVendorMode} />}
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
      
       {/* Preview Dialog */}
      <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
           <DialogContent className="max-w-2xl">
              <DialogHeader>
                  <DialogTitle>Entry Details</DialogTitle>
                  <DialogDescription>
                       Preview of entry #{entryToPreview?.id.substring(0, 5)}...
                  </DialogDescription>
              </DialogHeader>
              {entryToPreview && (
              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                  <div className="space-y-1">
                      <h4 className="font-semibold text-sm">Description</h4>
                      <p className="text-sm text-muted-foreground">{entryToPreview.description || "N/A"}</p>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4 text-sm">
                      <div><span className="font-semibold">Requested By:</span> {users.find(u=>u.id === entryToPreview.requestedById)?.name || 'N/A'}</div>
                      <div><span className="font-semibold">Date:</span> {format(new Date(entryToPreview.date), 'PPP')}</div>
                      <div>
                          <span className="font-semibold">Assigned To:</span> {(() => {
                            const approvalNames = (entryToPreview.approvals || []).map(approval => approval.userName).filter(Boolean);
                            const currentAssigneeNames = (entryToPreview.assignedToIds || []).map(id => users.find(u => u.id === id)?.name).filter(Boolean);
                            let fullAssigneeName = approvalNames.join(' -> ');
                            if (entryToPreview.status !== 'Approved' && entryToPreview.status !== 'Rejected' && entryToPreview.status !== 'Completed' && currentAssigneeNames.length > 0) {
                                if (approvalNames.length === 0 || approvalNames[approvalNames.length - 1] !== currentAssigneeNames[0]) {
                                  fullAssigneeName += (fullAssigneeName ? ' -> ' : '') + currentAssigneeNames.join(', ');
                                } else if (currentAssigneeNames.length > 1) {
                                  fullAssigneeName += ' -> ' + currentAssigneeNames.slice(1).join(', ');
                                }
                            }
                            return fullAssigneeName || 'N/A';
                        })()}
                      </div>
                      <div>
                            <span className="font-semibold">Approved By:</span> {users.find(u=>u.id === entryToPreview.approvedById)?.name || 'N/A'}
                        </div>
                      <div><span className="font-semibold">Status:</span> <Badge variant={entryToPreview.status === 'Approved' ? 'default' : 'secondary'}>{entryToPreview.status}</Badge></div>
                      {entryToPreview.vendorName && <div><span className="font-semibold">Vendor:</span> {entryToPreview.vendorName}</div>}
                      <div><span className="font-semibold">Total Cost:</span> {currency}{entryToPreview.totalCost.toFixed(2)}</div>
                  </div>
                  <Separator />
                  <div>
                      <h4 className="font-semibold text-sm mb-2">Items</h4>
                      <Table>
                          <TableHeader>
                              <TableRow>
                                  <TableHead>Item</TableHead>
                                  <TableHead className="text-right">Qty</TableHead>
                                  <TableHead className="text-right">Price</TableHead>
                              </TableRow>
                          </TableHeader>
                          <TableBody>
                              {entryToPreview.items.map(item => (
                                  <TableRow key={item.id}>
                                      <TableCell>{item.name}</TableCell>
                                      <TableCell className="text-right">{item.quantity}</TableCell>
                                      <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>
                                  </TableRow>
                              ))}
                          </TableBody>
                      </Table>
                  </div>
                    {(entryToPreview.payments || []).length > 0 && (
                    <>
                        <Separator />
                        <div>
                            <h4 className="font-semibold text-sm mb-2">Payment History</h4>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Method</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {entryToPreview.payments.map(p => (
                                        <TableRow key={p.id}>
                                            <TableCell>{format(new Date(p.date), 'PPP')}</TableCell>
                                            <TableCell>{p.method}</TableCell>
                                            <TableCell className="text-right">{currency}{p.amount.toFixed(2)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                                <TableFooter>
                                    <TableRow>
                                        <TableCell colSpan={2} className="text-right font-semibold">Total Paid</TableCell>
                                        <TableCell className="text-right font-semibold">{currency}{(entryToPreview.payments || []).reduce((acc, p) => acc + p.amount, 0).toFixed(2)}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
                        </div>
                    </>
                    )}
                   <Separator />
                   <div>
                      <h4 className="font-semibold text-sm mb-2">Attached Documents</h4>
                       {(entryToPreview.requestDocuments && entryToPreview.requestDocuments.length > 0) ? (
                          <div className="space-y-2">
                              {entryToPreview.requestDocuments.map((doc: DocumentReference | string) => {
                                  const docPath = typeof doc === 'string' ? doc : doc.path;
                                  return (
                                      <Button key={docPath} variant="outline" className="w-full justify-start" onClick={() => handlePreviewDocument(typeof doc === 'string' ? {path: doc} : doc)}>
                                          <Paperclip className="mr-2 h-4 w-4" /> {docPath.split('/').pop()}
                                      </Button>
                                  )
                              })}
                          </div>
                      ) : (
                          <p className="text-sm text-muted-foreground">No documents attached.</p>
                      )}
                   </div>
              </div>
              )}
          </DialogContent>
      </Dialog>

       {/* Document Preview Dialog */}
      <Dialog open={isDocPreviewOpen} onOpenChange={setIsDocPreviewOpen}>
        <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col">
            {previewFile && (
                <>
                    <DialogHeader>
                        <DialogTitle>{previewFile.name}</DialogTitle>
                    </DialogHeader>
                    <div className="mt-4 flex-1 overflow-auto">
                        <PreviewContent fileUrl={previewFile.url} fileType={previewFile.type} />
                    </div>
                    <DialogFooter className="mt-4 flex-shrink-0">
                        <Button variant="outline" onClick={() => setIsDocPreviewOpen(false)}>Close</Button>
                    </DialogFooter>
                </>
            )}
        </DialogContent>
      </Dialog>

        {/* Add New Vendor Dialog */}
        <Dialog open={isNewVendorDialogOpen} onOpenChange={setIsNewVendorDialogOpen}>
            <DialogContent>
            <form onSubmit={handleSaveNewVendor}>
                <DialogHeader>
                <DialogTitle>Create New Supplier</DialogTitle>
                <DialogDescription>Add a new supplier to your client base.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-name">Name</Label>
                    <Input id="new-vendor-name" name="name" defaultValue={newVendorName} required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-contact">Contact Person</Label>
                    <Input id="new-vendor-contact" name="contactPerson" placeholder="Supplier contact person..." />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-email">Email</Label>
                    <Input id="new-vendor-email" name="email" type="email" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-phone">Phone</Label>
                    <Input id="new-vendor-phone" name="phone" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-address">Address</Label>
                    <Textarea id="new-vendor-address" name="address" placeholder="Vendor physical address..." />
                </div>
                </div>
                <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsNewVendorDialogOpen(false)}>Cancel</Button>
                <Button type="submit">Save Supplier</Button>
                </DialogFooter>
            </form>
            </DialogContent>
        </Dialog>
    </div>
  );
}
