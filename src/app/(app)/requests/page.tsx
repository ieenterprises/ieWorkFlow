
"use client";

import { useState, useMemo, useEffect, useRef } from "react";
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
import { Request, RequestItem, DocumentReference, Payment, PaymentStatus } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, Printer, FileDown, Check, ChevronsUpDown } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { getColumns, type RequestRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Progress } from "@/components/ui/progress";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useRouter, usePathname } from "next/navigation";


const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUEST: Partial<Request> = {
  jobOrderId: "",
  requestedById: "",
  assignedToIds: [],
  date: new Date().toISOString(),
  status: "Pending",
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
};

const EMPTY_REQUEST_ITEM: RequestItem = {
  id: uid(),
  name: "",
  quantity: 1,
  price: 0,
  inventoryItemId: null,
};

export default function RequestsPage() {
  const { requests, setRequests, jobOrders, users, inventory, loggedInUser, currency, paymentTypes, setRequests: setRequisitions } = useSettings();
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<Partial<Request> | null>(null);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [requestToPrint, setRequestToPrint] = useState<Request | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  
  const [isManualItem, setIsManualItem] = useState(true);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [jobOrderPopover, setJobOrderPopover] = useState(false);
  const [inventoryPopover, setInventoryPopover] = useState(false);

  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const handleOpenRequestDialog = (request: Partial<Request> | null) => {
    const initialRequest = request ? { ...request } : { ...EMPTY_REQUEST, requestedById: loggedInUser?.id };
    setEditingRequest(initialRequest);
    setIsRequestDialogOpen(true);
  };
  
  const handleSaveRequest = async () => {
    if (!editingRequest || !loggedInUser?.businessId) {
        toast({ title: "Error", description: "User or business not identified.", variant: "destructive" });
        return;
    }

    const totalCost = editingRequest.items?.reduce((acc, item) => acc + (item.price * item.quantity), 0) || 0;
    
    const requestData = {
        ...editingRequest,
        jobOrderId: editingRequest.jobOrderId === 'none' ? '' : editingRequest.jobOrderId || '',
        totalCost,
        businessId: loggedInUser.businessId,
    };
    
    delete (requestData as any).payments;
    delete (requestData as any).paymentStatus;

    try {
        if (editingRequest.id) {
            await updateDoc(doc(db, 'requests', editingRequest.id), requestData as any);
            toast({ title: "Request Updated" });
        } else {
            await addDoc(collection(db, 'requests'), requestData);
            toast({ title: "Request Created" });
        }
        setIsRequestDialogOpen(false);
        setEditingRequest(null);
    } catch(error: any) {
        toast({ title: "Error saving request", description: error.message, variant: "destructive" });
    }
  };

  const handleDeleteRequest = async (requestId: string) => {
    try {
        await deleteDoc(doc(db, 'requests', requestId));
        toast({ title: "Request Deleted", variant: "destructive" });
    } catch (error: any) {
        toast({ title: "Error deleting request", description: error.message, variant: "destructive" });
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
        title: `${selectedIds.length} request(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
      toast({
        title: "Error deleting requests",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_REQUEST_ITEM, id: uid() };

    // Determine initial state based on items already in the request
    let initialIsManual = true;
    if (editingRequest?.items && editingRequest.items.length > 0) {
      const hasInventoryItem = editingRequest.items.some(i => i.inventoryItemId);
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
    if (!editingItem || !editingRequest) return;
    
    let updatedItems = [...(editingRequest.items || [])];
    const existingIndex = updatedItems.findIndex(i => i.id === editingItem.id);

    if (existingIndex > -1) {
        updatedItems[existingIndex] = editingItem;
    } else {
        updatedItems.push(editingItem);
    }

    setEditingRequest(prev => ({ ...prev, items: updatedItems }));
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
    if (!editingRequest) return;
    setEditingRequest(prev => ({
        ...prev,
        items: prev?.items?.filter(i => i.id !== itemId),
    }));
  };
  
  const handleUploadFiles = async () => {
    if (!uploadFiles || uploadFiles.length === 0 || !loggedInUser?.businessId || !editingRequest) return;
    setIsUploading(true);
    setCurrentFileIndex(0);

    const requestId = editingRequest.id || `temp_${Date.now()}`;
    const folderPath = `requests/${requestId}`;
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

    setEditingRequest(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
    
    setIsUploading(false);
    setUploadFiles(null);
    setIsUploadDialogOpen(false);
  };

  const handleSetManualItem = (manual: boolean) => {
    setIsManualItem(manual);
    if (manual && editingItem) {
        // Give a clean slate
        setEditingItem(prev => ({
            ...prev!,
            name: '',
            price: 0,
            inventoryItemId: null
        }));
        setItemTotalPrice(0);
    }
  };
  
  const tableData = useMemo<RequestRow[]>(() => {
    return requests
      .filter(req => req.jobOrderId) // Show all requests linked to a job order
      .map(req => {
        const assigneeNames = (req.assignedToIds || [])
            .map(id => users.find(u => u.id === id)?.name)
            .filter(Boolean)
            .join(', ');

        return {
            ...req,
            jobOrderNumber: jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber,
            requesterName: users.find(u => u.id === req.requestedById)?.name,
            assigneeName: assigneeNames,
        }
      });
  }, [requests, jobOrders, users]);
  
  const handleOpenPrintDialog = (request: Request) => {
    setRequestToPrint(request);
    setIsPrintDialogOpen(true);
  };

  const handleGeneratePdf = async () => {
    if (!printRef.current || !requestToPrint || !loggedInUser?.businessId) return;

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
        
        const fileName = `request-${requestToPrint.id.substring(0, 7)}.pdf`;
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

  const { isInventorySource, isManualSource } = useMemo(() => {
    if (!editingRequest?.items || editingRequest.items.length === 0) {
      return { isInventorySource: false, isManualSource: false };
    }
    const hasInventoryItem = editingRequest.items.some(i => i.inventoryItemId);
    const hasManualItem = editingRequest.items.some(i => !i.inventoryItemId);
    return { isInventorySource: hasInventoryItem, isManualSource: hasManualItem };
  }, [editingRequest?.items]);


  const columns = useMemo(() => getColumns(currency, handleOpenRequestDialog, handleOpenPrintDialog, handleDeleteRequest), [currency]);

  return (
    <div className="space-y-8">
      <PageHeader title="Job Requests" description="Create and manage requests for materials for a specific job." />
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar
          filterColumn="description"
          statuses={[
            { value: "Pending", label: "Pending" },
            { value: "For Review", label: "For Review" },
            { value: "Approved", label: "Approved" },
            { value: "Completed", label: "Completed" },
          ]}
          onDelete={handleBulkDelete}
        >
            <Button onClick={() => handleOpenRequestDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Request</Button>
        </DataTableToolbar>
      </DataTable>

      {/* Add/Edit Request Dialog */}
      <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequest?.id ? "Edit Request" : "Create New Request"}</DialogTitle>
          </DialogHeader>
          {editingRequest && (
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
                                        {editingRequest.jobOrderId && editingRequest.jobOrderId !== 'none'
                                            ? `#${jobOrders.find(jo => jo.id === editingRequest.jobOrderId)?.jobOrderNumber} - ${jobOrders.find(jo => jo.id === editingRequest.jobOrderId)?.customerName}`
                                            : "None (General Expense)"}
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
                                                    setEditingRequest(prev => ({...prev, jobOrderId: 'none'}));
                                                    setJobOrderPopover(false);
                                                }}
                                            >
                                                <Check
                                                    className={cn(
                                                        "mr-2 h-4 w-4",
                                                        (editingRequest.jobOrderId === 'none' || !editingRequest.jobOrderId) ? "opacity-100" : "opacity-0"
                                                    )}
                                                />
                                                None (General Expense)
                                            </CommandItem>
                                            {jobOrders.map(jo => (
                                                <CommandItem
                                                    key={jo.id}
                                                    value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                                    onSelect={() => {
                                                        setEditingRequest(prev => ({...prev, jobOrderId: jo.id}));
                                                        setJobOrderPopover(false);
                                                    }}
                                                >
                                                    <Check
                                                        className={cn(
                                                            "mr-2 h-4 w-4",
                                                            editingRequest.jobOrderId === jo.id ? "opacity-100" : "opacity-0"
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
                                        {editingRequest.assignedToIds && editingRequest.assignedToIds.length > 0
                                            ? editingRequest.assignedToIds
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
                                                const isSelected = editingRequest.assignedToIds?.includes(user.id);
                                                return (
                                                    <CommandItem
                                                        key={user.id}
                                                        onSelect={() => {
                                                            setEditingRequest(prev => {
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
                            placeholder="Provide a brief description for this request..."
                            value={editingRequest.description || ""}
                            onChange={(e) => setEditingRequest(prev => ({...prev, description: e.target.value}))}
                        />
                    </div>
                     <Separator />
                     <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <Label>Request Documents</Label>
                            <Button size="sm" variant="outline" type="button" onClick={() => setIsUploadDialogOpen(true)}>
                                <UploadCloud className="mr-2 h-4 w-4"/> Upload Document
                            </Button>
                        </div>
                        <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                            {(editingRequest.requestDocuments || []).length > 0 ? (
                                (editingRequest.requestDocuments || []).map(doc => {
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
                        <Label>Requested Items</Label>
                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                        </Button>
                    </div>
                    <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                        {editingRequest.items?.map(item => (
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
                         {(!editingRequest.items || editingRequest.items.length === 0) && (
                            <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                        )}
                    </div>
                     <div className="flex justify-end font-bold text-lg pr-2">
                        Total: {currency}{(editingRequest.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}
                    </div>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsRequestDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveRequest}>Save Request</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      {/* Add/Edit Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
              <DialogHeader><DialogTitle>Add/Edit Request Item</DialogTitle></DialogHeader>
              {editingItem && (
                  <div className="space-y-4 py-4">
                      <div className="flex items-center space-x-2">
                          <input type="radio" id="from-inventory" name="item-source" checked={!isManualItem} onChange={() => handleSetManualItem(false)} />
                          <Label htmlFor="from-inventory">Select from Inventory</Label>
                          <input type="radio" id="manual" name="item-source" checked={isManualItem} onChange={() => handleSetManualItem(true)} />
                          <Label htmlFor="manual">Add Manually</Label>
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
                                                            disabled={item.quantity <= 0}
                                                            className={item.quantity <= 0 ? "text-muted-foreground" : ""}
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
                  <DialogTitle>Upload Request Document</DialogTitle>
                  <DialogDescription>Select one or more files to associate with this request.</DialogDescription>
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
                  {requestToPrint && <PrintableRequest ref={printRef} data={requestToPrint} type="Request" />}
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
    </div>
  );
}
