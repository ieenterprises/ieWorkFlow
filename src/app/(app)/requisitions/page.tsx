
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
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
import { Request, RequestItem, DocumentReference, InventoryItem, Payment, PaymentStatus, Supplier, ExpenseCategory } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, MoreHorizontal, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, Printer, FileDown, ExternalLink, Check, ChevronsUpDown, ShoppingCart, Download, Import, Settings, RefreshCw, Eye, FileSpreadsheet } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, type RequisitionRow } from "./columns";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { cn } from "@/lib/utils";
import { useRouter, usePathname } from "next/navigation";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";


const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUISITION: Partial<Request> = {
  purchaseOrderNumber: '',
  jobOrderId: "",
  requestedById: "",
  assignedToIds: [],
  vendorName: "",
  vendorId: "",
  vendorAddress: "",
  date: new Date().toISOString(),
  status: "Pending",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
  isStockRequisition: false,
};

const EMPTY_REQUISITION_ITEM: RequestItem = {
  id: uid(),
  name: "",
  quantity: 1,
  price: 0,
  inventoryItemId: null,
};

const EMPTY_PAYMENT: Payment = {
    id: uid(),
    amount: 0,
    date: new Date().toISOString(),
    method: 'Cash',
};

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


export default function RequisitionsPage() {
  const { requests, setRequests, inventory, inventoryCategories, addInventoryCategory, setInventory, users, loggedInUser, currency, jobOrders, paymentTypes, suppliers, addSupplier, setRequests: setRequisitions } = useSettings();
  const [isRequisitionDialogOpen, setIsRequisitionDialogOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Partial<Request> | null>(null);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [requisitionToPrint, setRequisitionToPrint] = useState<Request | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);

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
  
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  const [requestToPreview, setRequestToPreview] = useState<Request | null>(null);
  const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);

  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const isPrivilegedUser = useMemo(() => {
    if (!loggedInUser) return false;
    const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
    return privilegedRoles.includes(loggedInUser.department);
  }, [loggedInUser]);

  const tableData = useMemo<RequisitionRow[]>(() => {
    return requests
      .map(req => {
        let jobOrderNumber = 'For Stock';
        if (req.jobOrderId && req.jobOrderId === 'GENERAL_EXPENSE') {
            jobOrderNumber = 'General Expense';
        } else if (req.jobOrderId) {
            const jobOrder = jobOrders.find(jo => jo.id === req.jobOrderId);
            if (jobOrder) {
                jobOrderNumber = `#${jobOrder.jobOrderNumber}`;
            }
        }

        const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        
        const approvalNames = (req.approvals || [])
            .map(approval => approval.userName)
            .filter(Boolean);

        const currentAssigneeNames = (req.assignedToIds || []).map(id => users.find(u => u.id === id)?.name).filter(Boolean);
        let fullAssigneeName = approvalNames.join(' -> ');
        if (req.status !== 'Approved' && req.status !== 'Rejected' && req.status !== 'Completed' && currentAssigneeNames.length > 0) {
            if (approvalNames.length === 0 || approvalNames[approvalNames.length - 1] !== currentAssigneeNames[0]) {
              fullAssigneeName += (fullAssigneeName ? ' -> ' : '') + currentAssigneeNames.join(', ');
            } else if (currentAssigneeNames.length > 1) {
              fullAssigneeName += ' -> ' + currentAssigneeNames.slice(1).join(', ');
            }
        }
        
        const approvedByName = req.approvedById ? (users.find(u => u.id === req.approvedById)?.name || 'N/A') : 'N/A';
        const createdByName = req.createdBy ? (users.find(u => u.id === req.createdBy)?.name || 'N/A') : (users.find(u => u.id === req.requestedById)?.name || 'N/A');

        return {
          ...req,
          amountPaid,
          jobOrderNumber: jobOrderNumber,
          requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
          createdByName,
          assigneeName: fullAssigneeName || 'Unassigned',
          approvedByName,
          currentAssigneeNames,
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, jobOrders, users]);
  
  const generateNewPurchaseNumber = useCallback(() => {
    const currentYear = new Date().getFullYear();
    const yearPrefix = `PO-${currentYear}-`;
    
    const currentYearNumbers = requests
        .map(req => req.purchaseOrderNumber)
        .filter(num => num && num.startsWith(yearPrefix))
        .map(num => parseInt(num.substring(yearPrefix.length), 10))
        .filter(num => !isNaN(num));

    const maxNumber = currentYearNumbers.length > 0 ? Math.max(...currentYearNumbers) : 0;
    const nextNumber = maxNumber + 1;
    return `${yearPrefix}${nextNumber.toString().padStart(4, '0')}`;
  }, [requests]);

  const handleGeneratePurchaseNumber = useCallback(() => {
      setEditingRequisition(prev => ({...prev, purchaseOrderNumber: generateNewPurchaseNumber()}));
  }, [generateNewPurchaseNumber]);

  const handleOpenRequisitionDialog = useCallback((requisition: Partial<Request> | null) => {
    const nextPoNumber = generateNewPurchaseNumber();
    const initialRequisition = requisition ? { ...requisition } : { ...EMPTY_REQUISITION, requestedById: loggedInUser?.id, purchaseOrderNumber: nextPoNumber };
    setEditingRequisition(initialRequisition);
    setIsDirectAmount(initialRequisition.items?.length === 1 && initialRequisition.items[0]?.name === initialRequisition.description);
    setIsRequisitionDialogOpen(true);
  }, [loggedInUser?.id, generateNewPurchaseNumber]);
  
  const handleSaveRequisition = async () => {
    if (!editingRequisition || !loggedInUser?.businessId) {
      toast({ title: "Error", description: "User or business not identified.", variant: "destructive" });
      return;
    }
    
    if (!editingRequisition.description) {
        toast({ title: "Description Required", description: "Please provide a description for this requisition.", variant: "destructive" });
        return;
    }
    
    let finalItems: RequestItem[] = editingRequisition.items || [];
    let finalTotalCost: number;

    if (isDirectAmount) {
        finalTotalCost = editingRequisition.totalCost || 0;
        finalItems = [{
            id: uid(),
            name: editingRequisition.description,
            quantity: 1,
            price: finalTotalCost,
            inventoryItemId: null,
        }];
    } else {
        if (finalItems.length === 0) {
            toast({ title: "Items Required", description: "Please add at least one item to the requisition.", variant: "destructive" });
            return;
        }
        finalTotalCost = finalItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
    }
    
    const totalPaid = (editingRequisition.payments || []).reduce((acc, p) => acc + p.amount, 0);

    let paymentStatus: PaymentStatus = editingRequisition.paymentStatus || 'Unpaid';
    if (finalTotalCost > 0 && totalPaid >= finalTotalCost) {
        paymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        paymentStatus = 'Partially Paid';
    } else {
        paymentStatus = 'Unpaid';
    }
    
    const isFromStock = finalItems.length > 0 && finalItems.every(item => item.inventoryItemId);
    const createdById = (editingRequisition.id && editingRequisition.createdBy) 
        ? editingRequisition.createdBy 
        : (editingRequisition.requestedById !== loggedInUser.id ? loggedInUser.id : undefined);

    const requisitionData: Partial<Omit<Request, 'id'>> = {
        purchaseOrderNumber: editingRequisition.purchaseOrderNumber || generateNewPurchaseNumber(),
        jobOrderId: editingRequisition.jobOrderId || "",
        requestedById: editingRequisition.requestedById || loggedInUser.id,
        assignedToIds: editingRequisition.assignedToIds || [],
        vendorName: editingRequisition.vendorName || "",
        vendorId: editingRequisition.vendorId || "",
        vendorAddress: editingRequisition.vendorAddress || "",
        date: editingRequisition.date || new Date().toISOString(),
        status: editingRequisition.status || "Pending",
        paymentStatus,
        payments: editingRequisition.payments || [],
        items: finalItems,
        totalCost: finalTotalCost,
        requestDocuments: editingRequisition.requestDocuments || [],
        description: editingRequisition.description || "",
        isStockRequisition: isFromStock,
        isMovedToInventory: editingRequisition.isMovedToInventory || false,
        businessId: loggedInUser.businessId,
        isPurchaseForStock: editingRequisition.jobOrderId === 'FOR_STOCK',
    };
    
    if (createdById) {
      requisitionData.createdBy = createdById;
    }

    try {
        if (editingRequisition.id) {
            await updateDoc(doc(db, 'requests', editingRequisition.id), requisitionData);
            toast({ title: "Requisition Updated" });
        } else {
            await addDoc(collection(db, 'requests'), requisitionData);
            toast({ title: "Requisition Created" });
        }
        setIsRequisitionDialogOpen(false);
        setEditingRequisition(null);
    } catch(error: any) {
       toast({ title: "Error saving requisition", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteRequisition = async (requisitionId: string) => {
    try {
        await deleteDoc(doc(db, 'requests', requisitionId));
        toast({ title: "Requisition Deleted", variant: "destructive" });
    } catch (error: any) {
        toast({ title: "Error deleting requisition", description: error.message, variant: "destructive" });
    }
  };
  
  const handleBulkDelete = async (selectedIds: string[]) => {
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, "requests", id));
    });

    try {
      await batch.commit();
      toast({
        title: `${selectedIds.length} requisition(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
      toast({
        title: "Error deleting requisitions",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_REQUISITION_ITEM, id: uid() };
    
    let initialIsManual = true;
    if (editingRequisition?.items && editingRequisition.items.length > 0 && editingRequisition.items.every(i => i.inventoryItemId)) {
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
    if (!editingItem || !editingRequisition) return;
    
    let updatedItems = [...(editingRequisition.items || [])];
    const existingIndex = updatedItems.findIndex(i => i.id === editingItem.id);

    if (existingIndex > -1) {
        updatedItems[existingIndex] = editingItem;
    } else {
        updatedItems.push(editingItem);
    }

    setEditingRequisition(prev => ({ ...prev, items: updatedItems }));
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
  };
  
  const handleDeleteItem = (itemId: string) => {
    if (!editingRequisition) return;
    setEditingRequisition(prev => ({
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
    if (!editingRequisition) return;
    setUploadContext({ requisition: editingRequisition });
    setIsUploadDialogOpen(true);
  };
  
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!editingRequisition) return;
      setEditingRequisition(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
  };

  const handleOpenPrintDialog = (requisition: Request) => {
    setRequisitionToPrint(requisition);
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
        const usableHeight = pdfHeight - (margin * 2);
        
        const imgProps = pdf.getImageProperties(imgData);
        const imgHeight = (imgProps.height * usableWidth) / imgProps.width;
        
        let heightLeft = imgHeight;
        let position = margin;
        let page = 1;

        pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
        
        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, pdfWidth, margin, 'F');
        pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
        pdf.rect(0, 0, margin, pdfHeight, 'F');
        pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');

        heightLeft -= usableHeight;

        while (heightLeft > 0) {
            position = margin - (page * usableHeight);
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', margin, position, usableWidth, imgHeight);
            
            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, pdfWidth, margin, 'F');
            pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
            pdf.rect(0, 0, margin, pdfHeight, 'F');
            pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F');
            
            heightLeft -= usableHeight;
            page++;
        }

        const pdfBlob = pdf.output('blob');
        
        const fileName = `request-${requisitionToPrint.id.substring(0, 7)}.pdf`;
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

  const handleGenerateExcel = async () => {
    if (!printRef.current || !requisitionToPrint) return;
    
    setIsGeneratingExcel(true);
    try {
        const content = printRef.current.innerHTML;
        const excelHeader = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
            <head>
                <meta charset="utf-8">
                <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Sheet1</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
                <style>
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid black; padding: 5px; }
                    .no-border { border: none; }
                </style>
            </head>
            <body>${content}</body>
            </html>
        `;
        const blob = new Blob([excelHeader], { type: 'application/vnd.ms-excel' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Requisition-${requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0,7)}.xls`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast({ title: "Excel Downloaded", description: "Your requisition has been exported to Excel." });
    } catch (error: any) {
        toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
    } finally {
        setIsGeneratingExcel(false);
    }
  };

  const handleExportTemplate = async () => {
    if (!loggedInUser?.businessId) return;
    const headers = ["Item Name", "Quantity", "Unit Price", "Total Price"];
    const csv = Papa.unparse([headers]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const fileName = "requisition_items_template.csv";
    const filePath = `generated_documents/${fileName}`;

    try {
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
        const url = await getPublicUrl(loggedInUser.businessId, filePath);
        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');
    } catch (error: any) {
        toast({ title: "Template Generation Failed", description: error.message, variant: "destructive" });
    }
  };

  const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editingRequisition) return;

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

                const combinedItems = [...(editingRequisition.items || []), ...newItems];
                setEditingRequisition(prev => ({ ...prev, items: combinedItems }));
                toast({ title: "Import Successful", description: `${newItems.length} items have been added.` });
                setIsItemDialogOpen(false);

            } catch (error: any) {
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
    if (!editingRequisition) return;
    const newPayments = [...(editingRequisition.payments || []), { ...EMPTY_REQUISITION_ITEM, id: uid(), amount: 0, date: new Date().toISOString(), method: 'Cash' }];
    setEditingRequisition(prev => ({ ...prev, payments: newPayments }));
  };

  const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
      if (!editingRequisition) return;
      const updatedPayments = (editingRequisition.payments || []).map(p => {
          if (p.id === paymentId) {
              return { ...p, [field]: value };
          }
          return p;
      });
      setEditingRequisition(prev => ({ ...prev, payments: updatedPayments }));
  };

  const handleRemovePayment = (paymentId: string) => {
      if (!editingRequisition) return;
      const updatedPayments = (editingRequisition.payments || []).filter(p => p.id !== paymentId);
      setEditingRequisition(prev => ({ ...prev, payments: updatedPayments }));
  };
  
  const handlePreviewRequest = (request: Request) => {
    setRequestToPreview(request);
    setIsPreviewDialogOpen(true);
  };
  
  const handlePreviewDocument = async (doc: DocumentReference) => {
    if (!loggedInUser?.businessId) return;
    try {
        const url = await getPublicUrl(loggedInUser.businessId, doc.path);
        const extension = doc.path.split('.').pop()?.toLowerCase();
        let fileType = 'application/octet-stream';
        if (extension === 'pdf') fileType = 'application/pdf';
        else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) {
            fileType = `image/${extension}`;
        } else if (['doc', 'docx'].includes(extension || '')) {
            fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        }
        
        setPreviewFile({
            url,
            name: doc.path.split('/').pop() || 'Document',
            type: fileType, 
        });
        setIsDocPreviewOpen(true);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error Loading Document', description: error.message });
    }
  };


  const handleMoveToInventory = async (requisitionId: string) => {
    try {
        await updateDoc(doc(db, 'requests', requisitionId), { isPurchaseForStock: true });
        toast({ title: "Requisition Marked for Stocking", description: "This will now appear in the inventory page." });
    } catch (error: any) {
        toast({ title: "Error", description: "Could not mark requisition for stocking.", variant: "destructive" });
    }
  };


  const { isInventorySource, isManualSource } = useMemo(() => {
    if (!editingRequisition?.items || editingRequisition.items.length === 0) {
      return { isInventorySource: false, isManualSource: false };
    }
    const hasInventoryItem = editingRequisition.items.some(i => i.inventoryItemId);
    const hasManualItem = editingRequisition.items.some(i => !i.inventoryItemId);
    return { isInventorySource: hasInventoryItem, isManualSource: hasManualItem };
  }, [editingRequisition?.items]);

  const columns = useMemo(() => getColumns({ currency, isPrivilegedUser, loggedInUser, handleOpenRequisitionDialog, handleOpenPrintDialog, handleDeleteRequisition, onPreviewRequest: handlePreviewRequest, onMoveToInventory: handleMoveToInventory }), [currency, isPrivilegedUser, loggedInUser]);
  
  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find(s => s.id === vendorId);
    if (vendor) {
        setEditingRequisition(prev => {
            if (!prev) return null;
            
            const currentIds = (prev.vendorId?.split(',') || []).filter(Boolean);
            const currentNames = (prev.vendorName?.split(', ') || []).filter(Boolean);
            const currentAddresses = (prev.vendorAddress?.split('; ') || []).filter(Boolean);
            
            const isSelected = currentIds.includes(vendorId);

            const newIds = isSelected
                ? currentIds.filter(id => id !== vendorId)
                : [...currentIds, vendorId];

            const newNames = isSelected
                ? currentNames.filter(name => name !== vendor.name)
                : [...currentNames, vendor.name];
            
            const newAddresses = isSelected
                ? currentAddresses.filter(addr => addr !== vendor.address)
                : [...currentAddresses, vendor.address || ''];

            return {
                ...prev,
                vendorId: newIds.join(','),
                vendorName: newNames.join(', '),
                vendorAddress: newAddresses.filter(Boolean).join('; '),
            };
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
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
  
    if (!name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      await addSupplier({ name, email, phone, address });
      
      toast({ title: "Supplier Created", description: `"${name}" has been added to your client base.` });
      
      setIsNewVendorDialogOpen(false);
      setVendorPopoverOpen(false);
      
      const newSupplier = suppliers.find(s => s.name === name);
      if (newSupplier) {
          handleSelectVendor(newSupplier.id);
      }
      setNewVendorName('');

    } catch (error: any) {
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };


  return (
    <div className="space-y-8">
      <PageHeader title="Requisitions/Purchases Order" description="Create and manage all material and service requisitions/purchase orders." />
      
      <DataTable columns={columns} data={tableData}>
        <DataTableToolbar 
          filterColumn="description"
          onDelete={handleBulkDelete}
        >
            <div className="flex items-center gap-2">
                <Button onClick={() => handleOpenRequisitionDialog(null)}><ShoppingCart className="mr-2 h-4 w-4" /> New Requisition</Button>
            </div>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Requisition Dialog */}
      <Dialog open={isRequisitionDialogOpen} onOpenChange={setIsRequisitionDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequisition?.id ? "Edit Requisition" : "Create New Requisition"}</DialogTitle>
             <DialogDescription>Create a requisition for items or services.</DialogDescription>
          </DialogHeader>
          {editingRequisition && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="purchaseOrderNumber">Purchase No.</Label>
                        <div className="flex items-center gap-2">
                            <Input id="purchaseOrderNumber" value={editingRequisition.purchaseOrderNumber || ''} onChange={(e) => setEditingRequisition(prev => ({...prev, purchaseOrderNumber: e.target.value}))} />
                            <Button type="button" variant="outline" size="icon" onClick={handleGeneratePurchaseNumber}><RefreshCw className="h-4 w-4" /></Button>
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="job-order">Job Association (Optional)</Label>
                        <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={jobOrderPopover}
                                    className="w-full justify-between"
                                >
                                    <span className="truncate">
                                      {(() => {
                                          const id = editingRequisition.jobOrderId;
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
                                    <CommandInput placeholder="Search job orders..." />
                                    <CommandList>
                                        <CommandEmpty>No job orders found.</CommandEmpty>
                                        <CommandGroup>
                                            <CommandItem
                                                onSelect={() => {
                                                    setEditingRequisition(prev => ({...prev, jobOrderId: 'FOR_STOCK'}));
                                                    setJobOrderPopover(false);
                                                }}
                                            >
                                                <Check className={cn("mr-2 h-4 w-4", editingRequisition.jobOrderId === 'FOR_STOCK' ? "opacity-100" : "opacity-0")}/>
                                                For Stock
                                            </CommandItem>
                                            <CommandItem
                                                onSelect={() => {
                                                    setEditingRequisition(prev => ({...prev, jobOrderId: 'GENERAL_EXPENSE'}));
                                                    setJobOrderPopover(false);
                                                }}
                                            >
                                                <Check className={cn("mr-2 h-4 w-4", editingRequisition.jobOrderId === 'GENERAL_EXPENSE' ? "opacity-100" : "opacity-0")}/>
                                                General Expense
                                            </CommandItem>
                                            <Separator className="my-1"/>
                                            {jobOrders.map(jo => (
                                                <CommandItem
                                                    key={jo.id}
                                                    value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                                    onSelect={() => {
                                                        setEditingRequisition(prev => ({...prev, jobOrderId: jo.id}));
                                                        setJobOrderPopover(false);
                                                    }}
                                                >
                                                    <Check
                                                        className={cn(
                                                            "mr-2 h-4 w-4",
                                                            editingRequisition.jobOrderId === jo.id ? "opacity-100" : "opacity-0"
                                                        )}
                                                    />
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
                        <Label htmlFor="vendor-name">Vendor Name (Supplier)</Label>
                        <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    className="w-full justify-between"
                                >
                                    <span className="truncate">
                                        {editingRequisition.vendorName || "Select or create a supplier..."}
                                    </span>
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                    <CommandInput
                                        placeholder="Search or type to create..."
                                        onValueChange={(search) => setNewVendorName(search)}
                                    />
                                    <CommandList>
                                        <CommandEmpty>
                                             <Button variant="ghost" className="w-full" onClick={() => handleCreateNewVendor(newVendorName)}>
                                                Create "{newVendorName}"
                                            </Button>
                                        </CommandEmpty>
                                        <CommandGroup>
                                            {suppliers.map(s => {
                                                const isSelected = (editingRequisition.vendorId?.split(',') || []).includes(s.id);
                                                return (
                                                    <CommandItem
                                                        key={s.id}
                                                        value={s.name}
                                                        onSelect={() => handleSelectVendor(s.id)}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")}/>
                                                        {s.name}
                                                    </CommandItem>
                                            )})}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="vendor-address">Vendor Address</Label>
                        <Textarea 
                            id="vendor-address" 
                            value={editingRequisition.vendorAddress || ''} 
                            onChange={(e) => setEditingRequisition(prev => ({...prev!, vendorAddress: e.target.value}))} 
                            placeholder="Vendor physical address..."
                            rows={2}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="assign-to">Assign To</Label>
                        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" className="w-full justify-between"><span className="truncate">{editingRequisition.assignedToIds && editingRequisition.assignedToIds.length>0 ? editingRequisition.assignedToIds.map(id=>users.find(u=>u.id===id)?.name).filter(Boolean).join(', '):"Select..."}</span></Button></PopoverTrigger><PopoverContent className="w-[--radix-popover-trigger-width] p-0"><Command><CommandInput/><CommandList><CommandEmpty>No users found.</CommandEmpty><CommandGroup>{users.map(u=>{const isSelected = editingRequisition.assignedToIds?.includes(u.id); return (<CommandItem key={u.id} onSelect={()=>{setEditingRequisition(p=>{const newIds=isSelected?p?.assignedToIds?.filter(id=>id!==u.id):[...(p?.assignedToIds||[]),u.id];return {...p,assignedToIds:newIds}});}}><Check className={cn("mr-2 h-4 w-4",isSelected?"opacity-100":"opacity-0")}/>{u.name}</CommandItem>)})}</CommandGroup></CommandList></Command></PopoverContent></Popover>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="requesting-for">Requesting For</Label>
                        <Select
                            value={editingRequisition.requestedById || loggedInUser?.id}
                            onValueChange={(value) => setEditingRequisition(prev => ({...prev, requestedById: value}))}
                        >
                            <SelectTrigger id="requesting-for"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value={loggedInUser!.id}>Myself</SelectItem>
                                {users.filter(u => u.id !== loggedInUser?.id).map(user => (
                                    <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea 
                            id="description"
                            placeholder="Provide a brief description for this requisition..."
                            value={editingRequisition.description || ""}
                            onChange={(e) => setEditingRequisition(prev => ({...prev, description: e.target.value}))}
                            required
                        />
                    </div>
                </div>
                <div className="space-y-2">
                   <div className="flex justify-between items-center">
                        <Label>Requested Items</Label>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center space-x-2">
                                <Switch id="direct-amount-mode" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                <Label htmlFor="direct-amount-mode" className="text-sm">Direct Amount Entry</Label>
                            </div>
                            <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)} disabled={isDirectAmount}>
                                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                            </Button>
                        </div>
                    </div>
                    
                    {isDirectAmount ? (
                        <div className="space-y-2 pt-2">
                            <Label htmlFor="direct-amount">Amount</Label>
                            <Input
                                id="direct-amount"
                                type="number"
                                step="0.01"
                                placeholder="Enter total amount"
                                value={editingRequisition.totalCost || ''}
                                onChange={(e) => setEditingRequisition(prev => ({...prev, totalCost: parseFloat(e.target.value) || 0}))}
                            />
                        </div>
                    ) : (
                        <>
                        <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                            {editingRequisition.items?.map(item => (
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
                            {(!editingRequisition.items || editingRequisition.items.length === 0) && (
                                <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                            )}
                        </div>
                        <div className="flex justify-end font-bold text-lg pr-2">
                            Total: {currency}{(editingRequisition.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}
                        </div>
                        </>
                    )}
                    <fieldset disabled={editingRequisition.isStockRequisition}>
                        <Separator className="my-4" />
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label>Payment Status</Label>
                                <Select value={editingRequisition.paymentStatus} onValueChange={(value) => setEditingRequisition(p => ({...p!, paymentStatus: value as PaymentStatus}))}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent><SelectItem value="Unpaid">Unpaid</SelectItem><SelectItem value="Partially Paid">Partially Paid</SelectItem><SelectItem value="Fully Paid">Fully Paid</SelectItem></SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <div className="flex justify-between items-center"><Label>Payment History</Label><Button size="sm" variant="outline" type="button" onClick={handleAddPayment}><PlusCircle className="mr-2 h-4 w-4"/> Add Payment</Button></div>
                                <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                                    {(editingRequisition.payments || []).length > 0 ? (
                                        (editingRequisition.payments || []).map(p => (
                                            <div key={p.id} className="flex items-center gap-2">
                                                <Input type="date" value={format(new Date(p.date), 'yyyy-MM-dd')} onChange={(e) => handlePaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                                <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                                <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, 'method', value)}><SelectTrigger className="h-8"><SelectValue /></SelectTrigger><SelectContent>{paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}</SelectContent></Select>
                                                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                                            </div>
                                        ))
                                    ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                                </div>
                            </div>
                            <Separator className="my-4" />
                            <div className="space-y-2">
                                <div className="flex justify-between items-center"><Label>Supporting Documents</Label><Button size="sm" variant="outline" type="button" onClick={handleOpenUploadDialog}><UploadCloud className="mr-2 h-4 w-4"/> Upload</Button></div>
                                <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                                    {(editingRequisition.requestDocuments || []).length > 0 ? (
                                        (editingRequisition.requestDocuments || []).map(doc => {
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
                        </div>
                    </fieldset>
                </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsRequisitionDialogOpen(false)}>Cancel</Button>
                </div>
                <Button onClick={handleSaveRequisition}>Save Requisition</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
              <DialogHeader>
                <div className="flex justify-between items-center">
                    <DialogTitle>Add/Edit Requisition Item</DialogTitle>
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
                          <input type="radio" id="from-inventory-req" name="item-source-req" checked={!isManualItem} onChange={() => handleSetManualItem(false)} disabled={isManualSource} />
                          <Label htmlFor="from-inventory-req" className={cn(isManualSource && "text-muted-foreground")}>Select from Inventory</Label>
                          <input type="radio" id="manual-req" name="item-source-req" checked={isManualItem} onChange={() => handleSetManualItem(true)} disabled={isInventorySource} />
                          <Label htmlFor="manual-req" className={cn(isInventorySource && "text-muted-foreground")}>Add Manually</Label>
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
        jobOrder={uploadContext?.jobOrder}
        requisition={uploadContext?.requisition}
        onUploadComplete={handleUploadComplete}
      />
      
        <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
            <DialogHeader>
                <DialogTitle>Print Preview</DialogTitle>
                <DialogDescription>Review the document before printing or downloading.</DialogDescription>
            </DialogHeader>
            <div className="flex-1 min-h-0">
                <ScrollArea className="h-full bg-secondary rounded-md p-4">
                <div className="flex justify-center">
                    {requisitionToPrint && <PrintableRequest ref={printRef} data={requisitionToPrint} type="Requisition" />}
                </div>
                </ScrollArea>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                    <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel}>
                        {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4"/>}
                        Download Excel
                    </Button>
                </div>
                <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                    {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                    {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                </Button>
            </DialogFooter>
            </DialogContent>
      </Dialog>
      
      <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
           <DialogContent className="max-w-2xl">
              <DialogHeader>
                  <DialogTitle>Requisition Details</DialogTitle>
                  <DialogDescription>
                       Preview of request #{requestToPreview?.id.substring(0, 5)}...
                  </DialogDescription>
              </DialogHeader>
              {requestToPreview && (
              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                  <div className="space-y-1">
                      <h4 className="font-semibold text-sm">Description</h4>
                      <p className="text-sm text-muted-foreground">{requestToPreview.description || "N/A"}</p>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                            <span className="font-semibold">Request For:</span> {users.find(u => u.id === requestToPreview.requestedById)?.name || 'N/A'}
                        </div>
                        {requestToPreview.createdBy && requestToPreview.createdBy !== requestToPreview.requestedById && (
                            <div>
                                <span className="font-semibold">Created By:</span> {users.find(u => u.id === requestToPreview.createdBy)?.name || 'N/A'}
                            </div>
                        )}
                      <div><span className="font-semibold">Date:</span> {format(new Date(requestToPreview.date), 'PPP')}</div>
                      <div>
                        <span className="font-semibold">Assigned To:</span> {(() => {
                            const approvalNames = (requestToPreview.approvals || []).map(approval => approval.userName).filter(Boolean);
                            const currentAssigneeNames = (requestToPreview.assignedToIds || []).map(id => users.find(u => u.id === id)?.name).filter(Boolean);
                            let fullAssigneeName = approvalNames.join(' -> ');
                            if (requestToPreview.status !== 'Approved' && requestToPreview.status !== 'Rejected' && requestToPreview.status !== 'Completed' && currentAssigneeNames.length > 0) {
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
                            <span className="font-semibold">Approved By:</span> {users.find(u=>u.id === requestToPreview.approvedById)?.name || 'N/A'}
                        </div>
                      <div><span className="font-semibold">Status:</span> <Badge variant={requestToPreview.status === 'Approved' ? 'default' : 'secondary'}>{requestToPreview.status}</Badge></div>
                      {requestToPreview.vendorName && <div><span className="font-semibold">Vendor:</span> {requestToPreview.vendorName}</div>}
                      <div><span className="font-semibold">Total Cost:</span> {currency}{requestToPreview.totalCost.toFixed(2)}</div>
                  </div>
                  <Separator />
                  <div>
                      <h4 className="font-semibold text-sm mb-2">Items Requested</h4>
                      <Table>
                          <TableHeader>
                              <TableRow>
                                  <TableHead>Item</TableHead>
                                  <TableHead className="text-right">Qty</TableHead>
                                  <TableHead className="text-right">Price</TableHead>
                              </TableRow>
                          </TableHeader>
                          <TableBody>
                              {requestToPreview.items.map(item => (
                                  <TableRow key={item.id}>
                                      <TableCell>{item.name}</TableCell>
                                      <TableCell className="text-right">{item.quantity}</TableCell>
                                      <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>
                                  </TableRow>
                              ))}
                          </TableBody>
                      </Table>
                  </div>
                    {(requestToPreview.payments && requestToPreview.payments.length > 0) && (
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
                                    {requestToPreview.payments.map(p => (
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
                                        <TableCell className="text-right font-semibold">{currency}{(requestToPreview.payments || []).reduce((acc, p) => acc + p.amount, 0).toFixed(2)}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
                        </div>
                    </>
                    )}
                   <Separator />
                   <div>
                      <h4 className="font-semibold text-sm mb-2">Attached Documents</h4>
                       {(requestToPreview.requestDocuments && requestToPreview.requestDocuments.length > 0) ? (
                          <div className="space-y-2">
                              {requestToPreview.requestDocuments.map((doc: DocumentReference | string) => {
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
