
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { format, subDays, addDays } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Request, RequestItem, InventoryItem, DocumentReference } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, Printer, Calendar as CalendarIcon, Download } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { uploadFile } from "@/lib/firebase-storage";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DateRange } from "react-day-picker";
import Papa from "papaparse";

import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, RequestRow } from "./columns";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUEST: Partial<Request> = {
  jobOrderId: "",
  requestedById: "",
  assignedToId: "",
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

const statuses = [
  { value: "Pending", label: "Pending" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
  { value: "Completed", label: "Completed" },
];

export default function RequestsPage() {
  const { requests, setRequests, jobOrders, users, inventory, loggedInUser, currency } = useSettings();
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState<Partial<Request> | null>(null);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  
  const [isManualItem, setIsManualItem] = useState(true);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<FileList | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [requestToPrint, setRequestToPrint] = useState<Request | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  const { toast } = useToast();
  
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: subDays(new Date(), 29),
    to: new Date(),
  })
  
  const [filteredData, setFilteredData] = useState<RequestRow[]>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const tableData = useMemo(() => {
    return requests.map(req => ({
      ...req,
      jobOrderNumber: jobOrders.find(jo => jo.id === req.jobOrderId)?.jobOrderNumber,
      requesterName: users.find(u => u.id === req.requestedById)?.name,
      assigneeName: users.find(u => u.id === req.assignedToId)?.name,
    }));
  }, [requests, jobOrders, users]);
  
  const handleOpenRequestDialog = (request: Partial<Request> | null) => {
    const initialRequest = request ? { ...request } : { ...EMPTY_REQUEST, requestedById: loggedInUser?.id };
    setEditingRequest(initialRequest);
    setIsRequestDialogOpen(true);
  };
  
  const handleSaveRequest = async () => {
    if (!editingRequest || !loggedInUser?.businessId || !editingRequest.jobOrderId) {
        toast({ title: "Job Order Required", description: "Please select a job order for this request.", variant: "destructive" });
        return;
    }

    const totalCost = editingRequest.items?.reduce((acc, item) => acc + (item.price * item.quantity), 0) || 0;
    
    const requestData = {
        ...editingRequest,
        totalCost,
        businessId: loggedInUser.businessId,
    };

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
    if (selectedIds.length === 0) return;
    const batch = writeBatch(db);
    selectedIds.forEach(id => {
      batch.delete(doc(db, 'requests', id));
    });
    try {
      await batch.commit();
      toast({ title: `${selectedIds.length} request(s) deleted`, variant: 'destructive' });
    } catch (error: any) {
      toast({ title: "Error during bulk delete", description: error.message, variant: "destructive" });
    }
  };

  const handleExport = (table: any) => {
    const dataToExport = table.getFilteredRowModel().rows.map((row: any) => {
        const original = row.original;
        return {
            Date: format(new Date(original.date), 'yyyy-MM-dd'),
            'Job Order': original.jobOrderNumber,
            Description: original.description,
            'Requested By': original.requesterName,
            'Assigned To': original.assigneeName,
            'Total Cost': original.totalCost.toFixed(2),
            Status: original.status,
        };
    });

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `requests_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: "Export Complete", description: "Request list has been downloaded." });
  };


  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_REQUEST_ITEM, id: uid() };
    setEditingItem(newItem);
    setItemTotalPrice((newItem.price || 0) * (newItem.quantity || 0));
    setIsManualItem(!newItem.inventoryItemId);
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
        setEditingItem(prev => ({
            ...prev!,
            name: '',
            price: 0,
            inventoryItemId: null
        }));
        setItemTotalPrice(0);
    }
  };

  const handleOpenPrintDialog = (request: Request) => {
    setRequestToPrint(request);
    setIsPrintDialogOpen(true);
  };

  const handlePrint = () => {
    const content = printRef.current;
    if (content) {
      const printWindow = window.open('', '', 'height=800,width=800');
      if (printWindow) {
        printWindow.document.write('<html><head><title>Print Request</title>');
        printWindow.document.write('<link rel="stylesheet" href="/globals.css" type="text/css" />');
        printWindow.document.write('<style>@media print { body { -webkit-print-color-adjust: exact; } @page { size: A4; margin: 20mm; } }</style>');
        printWindow.document.write('</head><body>');
        printWindow.document.write(content.innerHTML);
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 250);
      }
    }
  };
  
  const columns = useMemo(() => getColumns(currency, handleOpenRequestDialog, handleOpenPrintDialog, handleDeleteRequest), [currency]);

  return (
    <div className="space-y-8">
      <PageHeader title="Job Requests" description="Create and manage requests for materials for a specific job." />
      <Card>
        <CardContent className="pt-6">
            <DataTable columns={columns} data={tableData}>
                <DataTableToolbar
                    table={table}
                    filterColumn="jobOrderNumber"
                    statuses={statuses}
                >
                    <div className="flex items-center space-x-2">
                        <Popover>
                            <PopoverTrigger asChild>
                            <Button
                                id="date"
                                variant={"outline"}
                                className={cn(
                                "w-[300px] justify-start text-left font-normal",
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

                        <Button onClick={() => handleExport(table)} variant="outline" size="sm" className="ml-auto hidden h-8 lg:flex">
                           <Download className="mr-2 h-4 w-4" />
                           Export
                        </Button>

                        <Button onClick={() => handleOpenRequestDialog(null)} size="sm">
                            <PlusCircle className="mr-2 h-4 w-4" /> New Request
                        </Button>
                    </div>
                </DataTableToolbar>
            </DataTable>
        </CardContent>
      </Card>
      
      {/* Add/Edit Request Dialog */}
      <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequest?.id ? "Edit Request" : "Create New Request"}</DialogTitle>
          </DialogHeader>
          {editingRequest && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="job-order">Job Order</Label>
                        <Select
                            required
                            value={editingRequest.jobOrderId}
                            onValueChange={(value) => setEditingRequest(prev => ({...prev, jobOrderId: value}))}
                        >
                            <SelectTrigger id="job-order"><SelectValue placeholder="Select a job order..."/></SelectTrigger>
                            <SelectContent>
                                {jobOrders.map(jo => (
                                    <SelectItem key={jo.id} value={jo.id}>
                                        #{jo.jobOrderNumber} - {jo.customerName}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="assign-to">Assign To</Label>
                        <Select
                            value={editingRequest.assignedToId}
                            onValueChange={(value) => setEditingRequest(prev => ({...prev, assignedToId: value}))}
                        >
                            <SelectTrigger id="assign-to"><SelectValue placeholder="Assign to an employee..."/></SelectTrigger>
                            <SelectContent>
                                {users.map(user => (
                                    <SelectItem key={user.id} value={user.id}>
                                        {user.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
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
                               <Select onValueChange={handleInventoryItemSelect} value={editingItem.inventoryItemId || undefined}>
                                <SelectTrigger><SelectValue placeholder="Select an item..." /></SelectTrigger>
                                <SelectContent>
                                    {inventory.map(item => (
                                        <SelectItem key={item.id} value={item.id}>
                                            {item.name} ({item.quantity} in stock)
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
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
            <DialogDescription>Review the document before printing.</DialogDescription>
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
            <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Print Document</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
