

"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { format } from "date-fns";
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
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Request, RequestItem, DocumentReference, InventoryItem, Payment, PaymentStatus, Supplier } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, MoreHorizontal, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, PackagePlus, ShoppingCart, Printer, FileDown, ExternalLink, Check, ChevronsUpDown } from "lucide-react";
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

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUISITION: Partial<Request> = {
  jobOrderId: "",
  requestedById: "",
  assignedToIds: [],
  vendorName: "",
  vendorId: "",
  date: new Date().toISOString(),
  status: "Pending",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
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
  const { requests, setRequests, inventory, inventoryCategories, addInventoryCategory, setInventory, users, loggedInUser, currency, jobOrders, paymentTypes, suppliers, addSupplier } = useSettings();
  const [isRequisitionDialogOpen, setIsRequisitionDialogOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Partial<Request> | null>(null);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);
  const [isManualItem, setIsManualItem] = useState(true);
  
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [isMoveToInventoryDialogOpen, setIsMoveToInventoryDialogOpen] = useState(false);
  const [requisitionToMove, setRequisitionToMove] = useState<Request | null>(null);

  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [requisitionToPrint, setRequisitionToPrint] = useState<Request | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [jobOrderPopover, setJobOrderPopover] = useState(false);
  const [inventoryPopover, setInventoryPopover] = useState(false);
  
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
      .filter(r => !r.jobOrderId || r.items.some(item => item.inventoryItemId === null))
      .map(req => {
        const jobOrder = req.jobOrderId ? jobOrders.find(jo => jo.id === req.jobOrderId) : null;
        const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const assigneeNames = (req.assignedToIds || [])
            .map(id => users.find(u => u.id === id)?.name)
            .filter(Boolean)
            .join(', ');
        return {
          ...req,
          amountPaid,
          jobOrderNumber: jobOrder ? `#${jobOrder.jobOrderNumber}` : 'For Stock',
          requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
          assigneeName: assigneeNames || 'Unassigned',
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, jobOrders, users]);

  const handleOpenRequisitionDialog = (requisition: Partial<Request> | null) => {
    const initialRequisition = requisition ? { ...requisition } : { ...EMPTY_REQUISITION, requestedById: loggedInUser?.id };
    setEditingRequisition(initialRequisition);
    setIsRequisitionDialogOpen(true);
  };
  
  const handleSaveRequisition = async () => {
    if (!editingRequisition || !loggedInUser?.businessId) return;

    const totalCost = editingRequisition.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0;
    const totalPaid = (editingRequisition.payments || []).reduce((acc, p) => acc + p.amount, 0);

    let paymentStatus: PaymentStatus = editingRequisition.paymentStatus || 'Unpaid';
    if (totalCost > 0 && totalPaid >= totalCost) {
        paymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        paymentStatus = 'Partially Paid';
    } else {
        paymentStatus = 'Unpaid';
    }
    
    const requisitionData = {
        ...editingRequisition,
        jobOrderId: editingRequisition.jobOrderId === 'none' ? '' : editingRequisition.jobOrderId || '',
        totalCost,
        paymentStatus,
        businessId: loggedInUser.businessId,
    };

    try {
        if (editingRequisition.id) {
            await updateDoc(doc(db, 'requests', editingRequisition.id), requisitionData as any);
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

    // Determine initial state based on items already in the requisition
    let initialIsManual = true;
    if (editingRequisition?.items && editingRequisition.items.length > 0) {
      const hasInventoryItem = editingRequisition.items.some(i => i.inventoryItemId);
      if (hasInventoryItem) {
        initialIsManual = false;
      }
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
  
  const handleUploadFiles = async () => {
    if (!uploadFiles || uploadFiles.length === 0 || !loggedInUser?.businessId || !editingRequisition) return;
    setIsUploading(true);
    setCurrentFileIndex(0);

    const requisitionId = editingRequisition.id || `temp_${Date.now()}`;
    const folderPath = `requests/${requisitionId}`;
    let uploadedPaths: DocumentReference[] = [];

    for (let i = 0; i < uploadFiles.length; i++) {
        const file = uploadFiles[i];
        setCurrentFileIndex(i);
        setUploadProgress(0);
        try {
            const filePath = `${folderPath}/${file.name}`;
            await uploadFile(
                loggedInUser.businessId,
                folderPath,
                file,
                (progress) => setUploadProgress(progress)
            );
            uploadedPaths.push({ path: filePath, isPrivate: false });
            toast({ title: `File ${i + 1}/${uploadFiles.length} staged`, description: `"${file.name}" ready for saving.` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: `Error staging ${file.name}`, description: err.message });
        }
    }

    setEditingRequisition(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
    
    setIsUploading(false);
    setUploadFiles(null);
    setIsUploadDialogOpen(false);
  };

  const handleOpenMoveToInventoryDialog = (requisition: Request) => {
      setRequisitionToMove(requisition);
      setIsMoveToInventoryDialogOpen(true);
  };

  const handleMoveToInventory = async () => {
    if (!requisitionToMove || !loggedInUser?.businessId) return;

    try {
        const batch = writeBatch(db);
        const businessId = loggedInUser.businessId;

        for (const item of requisitionToMove.items) {
            const quantityToAdd = item.quantity - (item.utilizedQuantity || 0);

            if (quantityToAdd <= 0) continue;

            const q = query(
                collection(db, "inventory"),
                where("businessId", "==", businessId),
                where("name", "==", item.name),
                where("price", "==", item.price)
            );
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
                const existingDoc = querySnapshot.docs[0];
                const existingItem = existingDoc.data() as InventoryItem;
                const newQuantity = (existingItem.quantity || 0) + quantityToAdd;
                batch.update(existingDoc.ref, { quantity: newQuantity });
            } else {
                const newInventoryItemRef = doc(collection(db, "inventory"));
                let category = inventoryCategories.find(cat => cat.name === 'Uncategorized');
                if (!category) {
                   category = inventoryCategories[0];
                }
                 if (!category) {
                    const newCategoryRef = doc(collection(db, "inventory_categories"));
                    const newCategory = { id: newCategoryRef.id, name: 'Uncategorized', businessId };
                    batch.set(newCategoryRef, newCategory);
                    addInventoryCategory(newCategory); // Add to local state
                    category = newCategory;
                }

                const newItemData: Partial<InventoryItem> = {
                    name: item.name,
                    quantity: quantityToAdd,
                    price: item.price,
                    inventoryCategoryId: category?.id || '',
                    businessId: businessId,
                };
                batch.set(newInventoryItemRef, newItemData);
            }
        }
        
        await batch.commit();

        toast({ title: "Inventory Updated", description: "Requisition items have been moved to inventory." });
    } catch (error: any) {
        toast({ title: "Error", description: `Could not move items to inventory: ${error.message}`, variant: "destructive" });
    } finally {
        setIsMoveToInventoryDialogOpen(false);
        setRequisitionToMove(null);
    }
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
            
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'px',
            format: 'a4',
        });

        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgWidth = canvas.width;
        const imgHeight = canvas.height;
        const ratio = imgWidth / imgHeight;
        const newImgWidth = pdfWidth;
        const newImgHeight = newImgWidth / ratio;
        
        pdf.addImage(imgData, 'PNG', 0, 0, newImgWidth, newImgHeight);
        const pdfBlob = pdf.output('blob');
        
        const fileName = `requisition-${requisitionToPrint.id.substring(0, 7)}.pdf`;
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
        setIsPrintDialogOpen(false); // Close the dialog after processing
    }
  };

  const handleAddPayment = () => {
    if (!editingRequisition) return;
    const newPayments = [...(editingRequisition.payments || []), { ...EMPTY_PAYMENT, id: uid() }];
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
  
  const handlePreviewInvoice = async (requisition: Request) => {
    if (!requisition.requestDocuments || requisition.requestDocuments.length === 0 || !loggedInUser?.businessId) {
        toast({ variant: 'destructive', title: 'No Invoice Found', description: 'This requisition does not have any documents attached.' });
        return;
    }
    // Assuming the first document is the invoice
    const invoiceDoc = requisition.requestDocuments[0];
    const invoicePath = typeof invoiceDoc === 'string' ? invoiceDoc : invoiceDoc.path;

    try {
        const url = await getPublicUrl(loggedInUser.businessId, invoicePath);
        const extension = invoicePath.split('.').pop()?.toLowerCase();
        let fileType = 'application/octet-stream'; // default
        if (extension === 'pdf') fileType = 'application/pdf';
        else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
        else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        
        setPreviewFile({
            url,
            name: invoicePath.split('/').pop() || 'Invoice',
            type: fileType, 
        });
        setIsPreviewDialogOpen(true);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error Loading Invoice', description: error.message });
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

  const columns = useMemo(() => getColumns({currency, isPrivilegedUser, handleOpenRequisitionDialog, handleOpenPrintDialog, handleDeleteRequisition, handleOpenMoveToInventoryDialog, onPreviewInvoice: handlePreviewInvoice}), [currency, isPrivilegedUser]);
  
  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find(s => s.id === vendorId);
    if (vendor) {
        setEditingRequisition(prev => ({ ...prev, vendorId: vendor.id, vendorName: vendor.name }));
    }
    setVendorPopoverOpen(false);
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
  
    if (!name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      // The addSupplier function already handles adding to DB and updating local state
      await addSupplier({ name, email, phone });
      
      toast({ title: "Supplier Created", description: `"${name}" has been added to your client base.` });
      
      // Close the dialogs
      setIsNewVendorDialogOpen(false);
      setVendorPopoverOpen(false);
      
      // Because useSettings handles the state update, we just need to select the newly added supplier.
      // We find it in the (now updated) suppliers list.
      // This relies on the `suppliers` list from `useSettings` being updated by the time this runs.
      const newSupplier = suppliers.find(s => s.name === name);
      if (newSupplier) {
          handleSelectVendor(newSupplier.id);
      }
      setNewVendorName(''); // Clear the name for the next creation

    } catch (error: any) {
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };


  return (
    <div className="space-y-8">
      <PageHeader title="Requisitions" description="Manage all purchasing requisitions for inventory stock." />
      
      <DataTable columns={columns} data={tableData}>
        <DataTableToolbar 
          filterColumn="description"
          onDelete={handleBulkDelete}
        >
            <Button onClick={() => handleOpenRequisitionDialog(null)}><ShoppingCart className="mr-2 h-4 w-4" /> New Requisition</Button>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Requisition Dialog */}
      <Dialog open={isRequisitionDialogOpen} onOpenChange={setIsRequisitionDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequisition?.id ? "Edit Requisition" : "Create New Requisition"}</DialogTitle>
             <DialogDescription>Create a requisition to replenish inventory stock.</DialogDescription>
          </DialogHeader>
          {editingRequisition && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
                     <div className="space-y-2">
                        <Label htmlFor="job-order">Job Order (Optional)</Label>
                        <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={jobOrderPopover}
                                    className="w-full justify-between"
                                >
                                    <span className="truncate">
                                        {editingRequisition.jobOrderId && editingRequisition.jobOrderId !== 'none'
                                            ? `#${jobOrders.find(jo => jo.id === editingRequisition.jobOrderId)?.jobOrderNumber} - ${jobOrders.find(jo => jo.id === editingRequisition.jobOrderId)?.customerName}`
                                            : "None (For Stock)"}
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
                                                    setEditingRequisition(prev => ({...prev, jobOrderId: 'none'}));
                                                    setJobOrderPopover(false);
                                                }}
                                            >
                                                <Check
                                                    className={cn(
                                                        "mr-2 h-4 w-4",
                                                        (editingRequisition.jobOrderId === 'none' || !editingRequisition.jobOrderId) ? "opacity-100" : "opacity-0"
                                                    )}
                                                />
                                                None (For Stock)
                                            </CommandItem>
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
                                            {suppliers.map(s => (
                                                <CommandItem
                                                    key={s.id}
                                                    value={s.name}
                                                    onSelect={() => handleSelectVendor(s.id)}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", editingRequisition.vendorId === s.id ? "opacity-100" : "opacity-0")}/>
                                                    {s.name}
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
                        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={popoverOpen}
                                    className="w-full justify-between"
                                >
                                    <span className="truncate">
                                        {editingRequisition.assignedToIds && editingRequisition.assignedToIds.length > 0
                                            ? editingRequisition.assignedToIds
                                                .map(id => users.find(u => u.id === id)?.name)
                                                .filter(Boolean)
                                                .join(', ')
                                            : "Select employees..."}
                                    </span>
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search employees..." />
                                    <CommandList>
                                        <CommandEmpty>No employees found.</CommandEmpty>
                                        <CommandGroup>
                                            {users.map(user => {
                                                const isSelected = editingRequisition.assignedToIds?.includes(user.id);
                                                return (
                                                    <CommandItem
                                                        key={user.id}
                                                        onSelect={() => {
                                                            setEditingRequisition(prev => {
                                                                const newAssignedToIds = isSelected
                                                                    ? prev?.assignedToIds?.filter(id => id !== user.id)
                                                                    : [...(prev?.assignedToIds || []), user.id];
                                                                return { ...prev, assignedToIds: newAssignedToIds };
                                                            });
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                "mr-2 h-4 w-4",
                                                                isSelected ? "opacity-100" : "opacity-0"
                                                            )}
                                                        />
                                                        {user.name}
                                                    </CommandItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea 
                            id="description"
                            placeholder="Provide a brief description for this requisition..."
                            value={editingRequisition.description || ""}
                            onChange={(e) => setEditingRequisition(prev => ({...prev, description: e.target.value}))}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="payment-status">Payment Status</Label>
                        <Select
                            value={editingRequisition.paymentStatus}
                            onValueChange={(value: PaymentStatus) =>
                                setEditingRequisition((prev) => ({ ...prev, paymentStatus: value }))
                            }
                        >
                            <SelectTrigger id="payment-status"><SelectValue /></SelectTrigger>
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
                            <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                                <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                            </Button>
                        </div>
                        <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                            {(editingRequisition.payments || []).length > 0 ? (
                                (editingRequisition.payments || []).map(p => (
                                    <div key={p.id} className="flex items-center gap-2">
                                        <Input type="date" value={format(new Date(p.date), 'yyyy-MM-dd')} onChange={(e) => handlePaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                        <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                        <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, 'method', value)}>
                                            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                {paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                                    </div>
                                ))
                            ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                        </div>
                     </div>
                     <Separator />
                     <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <Label>Requisition Documents</Label>
                            <Button size="sm" variant="outline" type="button" onClick={() => setIsUploadDialogOpen(true)}>
                                <UploadCloud className="mr-2 h-4 w-4"/> Upload Document
                            </Button>
                        </div>
                        <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                            {(editingRequisition.requestDocuments || []).length > 0 ? (
                                (editingRequisition.requestDocuments || []).map(doc => {
                                    const docPath = typeof doc === 'string' ? doc : doc.path;
                                    return (
                                        <div key={docPath} className="flex items-center justify-between text-sm p-1">
                                            <div className="flex items-center gap-2 overflow-hidden">
                                                <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                <span className="truncate flex-1">{docPath.split('/').pop()}</span>
                                            </div>
                                        </div>
                                    )
                                })
                            ) : (
                                <p className="text-xs text-muted-foreground text-center p-2">No documents attached.</p>
                            )}
                        </div>
                    </div>
                </div>
                <div className="space-y-2">
                   <div className="flex justify-between items-center">
                        <Label>Requisitioned Items</Label>
                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                        </Button>
                    </div>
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
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsRequisitionDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveRequisition}>Save Requisition</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      {/* Add/Edit Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
              <DialogHeader><DialogTitle>Add/Edit Requisition Item</DialogTitle></DialogHeader>
              {editingItem && (
                  <div className="space-y-4 py-4">
                       <div className="flex items-center space-x-2">
                          <input type="radio" id="from-inventory" name="item-source" checked={!isManualItem} onChange={() => handleSetManualItem(false)} disabled={isManualSource} />
                          <Label htmlFor="from-inventory" className={isManualSource ? 'text-muted-foreground' : ''}>Select from Inventory</Label>
                          <input type="radio" id="manual" name="item-source" checked={isManualItem} onChange={() => handleSetManualItem(true)} disabled={isInventorySource} />
                          <Label htmlFor="manual" className={isInventorySource ? 'text-muted-foreground' : ''}>Add Manually</Label>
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
                                        <Command>
                                            <CommandInput placeholder="Search inventory..." />
                                            <CommandList>
                                                <CommandEmpty>No items found.</CommandEmpty>
                                                <CommandGroup>
                                                    {inventory.map(item => (
                                                        <CommandItem
                                                            key={item.id}
                                                            value={item.name}
                                                            onSelect={() => handleInventoryItemSelect(item.id)}
                                                        >
                                                            <Check
                                                                className={cn(
                                                                    "mr-2 h-4 w-4",
                                                                    editingItem.inventoryItemId === item.id ? "opacity-100" : "opacity-0"
                                                                )}
                                                            />
                                                            {item.name} ({item.quantity} in stock)
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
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
      
       {/* Upload Document Dialog */}
      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
          <DialogContent>
              <DialogHeader>
                  <DialogTitle>Upload Requisition Document</DialogTitle>
                  <DialogDescription>Select one or more files to associate with this requisition.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                  <Label htmlFor="file-upload-dialog">Files</Label>
                  <Input id="file-upload-dialog" type="file" multiple onChange={(e) => setUploadFiles(e.target.files)} />
                   {isUploading && uploadFiles && (
                        <div className="space-y-2">
                            <p className="text-sm text-muted-foreground">Uploading file {currentFileIndex + 1} of {uploadFiles.length}: "{uploadFiles[currentFileIndex].name}"</p>
                            <Progress value={uploadProgress} />
                        </div>
                    )}
                    {uploadFiles && Array.from(uploadFiles).length > 0 && !isUploading && (
                        <div className="space-y-2 text-sm text-muted-foreground">
                            <p>Selected files:</p>
                            <ul className="list-disc pl-5">
                                {Array.from(uploadFiles).map(file => <li key={file.name} className="truncate">{file.name}</li>)}
                            </ul>
                        </div>
                    )}
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleUploadFiles} disabled={!uploadFiles || isUploading}>
                      {isUploading ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Staging...</>) : 'Add to Queue'}
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>

        {/* Move to Inventory Dialog */}
        <AlertDialog open={isMoveToInventoryDialogOpen} onOpenChange={setIsMoveToInventoryDialogOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Move Items to Inventory?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This will add the remaining quantity of items to your main inventory. The request status will NOT be changed.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="max-h-60 overflow-y-auto rounded-md border p-4 space-y-2">
                    {requisitionToMove?.items.map(item => {
                        const utilized = item.utilizedQuantity || 0;
                        const remaining = item.quantity - utilized;
                        if (remaining <= 0) return null;
                        return (
                            <div key={item.id} className="flex justify-between items-center text-sm">
                                <span className="font-medium">{item.name}</span>
                                <div className="text-right">
                                  <span className="text-muted-foreground">Qty: {remaining}</span>
                                  <span className="text-xs text-muted-foreground/80 ml-2">({item.quantity} req - {utilized} used)</span>
                                </div>
                            </div>
                        )
                    })}
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleMoveToInventory}>Confirm & Move</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        {/* Print Dialog */}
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
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf}>
                    {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                    {isGeneratingPdf ? 'Generating...' : 'Download PDF'}
                </Button>
            </DialogFooter>
            </DialogContent>
      </Dialog>
      
       {/* Preview Invoice Dialog */}
       <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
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
                            <Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>Close</Button>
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
                    <Label htmlFor="new-vendor-email">Email</Label>
                    <Input id="new-vendor-email" name="email" type="email" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-phone">Phone</Label>
                    <Input id="new-vendor-phone" name="phone" />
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
