
"use client";

import { useState, useMemo } from "react";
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
import { Request, RequestItem, DocumentReference, Payment, PaymentStatus, Supplier } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, Edit, Trash2, XCircle, UploadCloud, Check, ChevronsUpDown, ExternalLink } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { getColumns, type GeneralExpenseRow } from "./columns";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { cn } from "@/lib/utils";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { getPublicUrl } from "@/lib/firebase-storage";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_EXPENSE: Partial<Request> = {
  jobOrderId: "GENERAL_EXPENSE",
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

const EMPTY_ITEM: RequestItem = {
  id: uid(),
  name: "",
  quantity: 1,
  price: 0,
  inventoryItemId: null,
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

export default function GeneralExpensesPage() {
  const { requests, setRequests, users, loggedInUser, currency, suppliers, addSupplier } = useSettings();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Partial<Request> | null>(null);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ requisition?: any } | null>(null);
  
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);

  const { toast } = useToast();

  const isPrivilegedUser = useMemo(() => {
    if (!loggedInUser) return false;
    const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
    return privilegedRoles.includes(loggedInUser.department);
  }, [loggedInUser]);

  const tableData = useMemo<GeneralExpenseRow[]>(() => {
    return requests
      .filter(req => req.jobOrderId === 'GENERAL_EXPENSE')
      .map(req => {
        const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        const assigneeNames = (req.assignedToIds || [])
            .map(id => users.find(u => u.id === id)?.name)
            .filter(Boolean)
            .join(', ');
        return {
          ...req,
          amountPaid,
          requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
          assigneeName: assigneeNames || 'Unassigned',
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, users]);

  const handleOpenDialog = (expense: Partial<Request> | null) => {
    const initialExpense = expense ? { ...expense } : { ...EMPTY_EXPENSE, requestedById: loggedInUser?.id };
    setEditingExpense(initialExpense);
    setIsDialogOpen(true);
  };
  
  const handleSaveExpense = async () => {
    if (!editingExpense || !loggedInUser?.businessId) return;

    const totalCost = editingExpense.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0;
    const totalPaid = (editingExpense.payments || []).reduce((acc, p) => acc + p.amount, 0);

    let paymentStatus: PaymentStatus = editingExpense.paymentStatus || 'Unpaid';
    if (totalCost > 0 && totalPaid >= totalCost) {
        paymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        paymentStatus = 'Partially Paid';
    } else {
        paymentStatus = 'Unpaid';
    }
    
    const expenseData = {
        ...editingExpense,
        jobOrderId: "GENERAL_EXPENSE",
        totalCost,
        paymentStatus,
        businessId: loggedInUser.businessId,
    };

    try {
        if (editingExpense.id) {
            await updateDoc(doc(db, 'requests', editingExpense.id), expenseData as any);
            toast({ title: "Expense Updated" });
        } else {
            await addDoc(collection(db, 'requests'), expenseData);
            toast({ title: "Expense Recorded" });
        }
        setIsDialogOpen(false);
        setEditingExpense(null);
    } catch(error: any) {
        toast({ title: "Error saving expense", description: error.message, variant: "destructive" });
    }
  };

  const handleDelete = async (expenseId: string) => {
    try {
        await deleteDoc(doc(db, 'requests', expenseId));
        toast({ title: "Expense Deleted", variant: "destructive" });
    } catch (error: any) {
        toast({ title: "Error deleting expense", description: error.message, variant: "destructive" });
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
        title: `${selectedIds.length} expense(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
      toast({
        title: "Error deleting expenses",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_ITEM, id: uid() };
    setEditingItem(newItem);
    setItemTotalPrice((newItem.price || 0) * (newItem.quantity || 0));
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
    if (!editingItem || !editingExpense) return;
    let updatedItems = [...(editingExpense.items || [])];
    const existingIndex = updatedItems.findIndex(i => i.id === editingItem.id);
    if (existingIndex > -1) {
        updatedItems[existingIndex] = editingItem;
    } else {
        updatedItems.push(editingItem);
    }
    setEditingExpense(prev => ({ ...prev, items: updatedItems }));
    setIsItemDialogOpen(false);
    setEditingItem(null);
  };
  
  const handleDeleteItem = (itemId: string) => {
    if (!editingExpense) return;
    setEditingExpense(prev => ({
        ...prev,
        items: prev?.items?.filter(i => i.id !== itemId),
    }));
  };

  const handleOpenUploadDialog = () => {
    if (!editingExpense) return;
    setUploadContext({ requisition: { id: editingExpense.id || `temp-${Date.now()}` } });
    setIsUploadDialogOpen(true);
  };
  
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!editingExpense) return;
      setEditingExpense(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
  };

  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find(s => s.id === vendorId);
    if (vendor) {
        setEditingExpense(prev => ({ ...prev, vendorId: vendor.id, vendorName: vendor.name }));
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
      const newSupplier = await addSupplier({ name, email, phone });
      toast({ title: "Supplier Created", description: `"${name}" has been added to your client base.` });
      setIsNewVendorDialogOpen(false);
      setVendorPopoverOpen(false);
      
      const newSuppliers = [...suppliers, newSupplier];
      const createdSupplier = newSuppliers.find(s => s.name === name);
      if (createdSupplier) {
          handleSelectVendor(createdSupplier.id);
      }
      setNewVendorName('');

    } catch (error: any) {
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };
  
  const handlePreviewInvoice = async (requisition: Request) => {
    if (!requisition.requestDocuments || requisition.requestDocuments.length === 0 || !loggedInUser?.businessId) {
        toast({ variant: 'destructive', title: 'No Invoice Found', description: 'This expense does not have any documents attached.' });
        return;
    }
    const invoiceDoc = requisition.requestDocuments[0];
    const invoicePath = typeof invoiceDoc === 'string' ? invoiceDoc : invoiceDoc.path;

    try {
        const url = await getPublicUrl(loggedInUser.businessId, invoicePath);
        const extension = invoicePath.split('.').pop()?.toLowerCase();
        let fileType = 'application/octet-stream';
        if (extension === 'pdf') fileType = 'application/pdf';
        else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
        
        setPreviewFile({ url, name: invoicePath.split('/').pop() || 'Invoice', type: fileType });
        setIsPreviewDialogOpen(true);
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error Loading Invoice', description: error.message });
    }
  };

  const columns = useMemo(() => getColumns({ currency, isPrivilegedUser, handleOpenDialog, handleDelete, onPreviewInvoice: handlePreviewInvoice }), [currency, isPrivilegedUser]);

  return (
    <div className="space-y-8">
      <PageHeader title="General Expenses" description="Record and manage non-stock operational expenses." />
      
      <DataTable
        columns={columns}
        data={tableData}
      >
        <DataTableToolbar 
          filterColumn="description"
          onDelete={handleBulkDelete}
        >
            <Button onClick={() => handleOpenDialog(null)}><PlusCircle className="mr-2 h-4 w-4" /> New Expense</Button>
        </DataTableToolbar>
      </DataTable>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingExpense?.id ? "Edit Expense" : "Record New Expense"}</DialogTitle>
          </DialogHeader>
          {editingExpense && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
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
                                        {editingExpense.vendorName || "Select or create a supplier..."}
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
                                                    <Check className={cn("mr-2 h-4 w-4", editingExpense.vendorId === s.id ? "opacity-100" : "opacity-0")}/>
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
                        <Label htmlFor="assign-to">Approved By</Label>
                        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={popoverOpen}
                                    className="w-full justify-between"
                                >
                                    <span className="truncate">
                                        {editingExpense.assignedToIds && editingExpense.assignedToIds.length > 0
                                            ? editingExpense.assignedToIds.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ')
                                            : "Select approvers..."}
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
                                                const isSelected = editingExpense.assignedToIds?.includes(user.id);
                                                return (
                                                    <CommandItem
                                                        key={user.id}
                                                        onSelect={() => {
                                                            setEditingExpense(prev => {
                                                                const newAssignedToIds = isSelected
                                                                    ? prev?.assignedToIds?.filter(id => id !== user.id)
                                                                    : [...(prev?.assignedToIds || []), user.id];
                                                                return { ...prev, assignedToIds: newAssignedToIds };
                                                            });
                                                        }}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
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
                            placeholder="e.g., Office Rent for November, Diesel for Generator"
                            value={editingExpense.description || ""}
                            onChange={(e) => setEditingExpense(prev => ({...prev, description: e.target.value}))}
                        />
                    </div>
                     <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <Label>Invoice/Receipt</Label>
                            <Button size="sm" variant="outline" type="button" onClick={handleOpenUploadDialog}>
                                <UploadCloud className="mr-2 h-4 w-4"/> Upload Document
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="space-y-2">
                   <div className="flex justify-between items-center">
                        <Label>Expense Items</Label>
                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                            <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                        </Button>
                    </div>
                    <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                        {editingExpense.items?.map(item => (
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
                         {(!editingExpense.items || editingExpense.items.length === 0) && (
                            <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                        )}
                    </div>
                     <div className="flex justify-end font-bold text-lg pr-2">
                        Total: {currency}{(editingExpense.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}
                    </div>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleSaveExpense}>Save Expense</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
              <DialogHeader><DialogTitle>Add/Edit Expense Item</DialogTitle></DialogHeader>
              {editingItem && (
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="item-name">Item/Service Name</Label>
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
      
      {uploadContext && (
        <DocumentUploadDialog
            isOpen={isUploadDialogOpen}
            onOpenChange={setIsUploadDialogOpen}
            requisition={uploadContext.requisition}
            onUploadComplete={handleUploadComplete}
        />
      )}
      
       <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
            <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col">
                {previewFile && (
                    <>
                        <DialogHeader><DialogTitle>{previewFile.name}</DialogTitle></DialogHeader>
                        <div className="mt-4 flex-1 overflow-auto"><PreviewContent fileUrl={previewFile.url} fileType={previewFile.type} /></div>
                        <DialogFooter className="mt-4 flex-shrink-0"><Button variant="outline" onClick={() => setIsPreviewDialogOpen(false)}>Close</Button></DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
        
        <Dialog open={isNewVendorDialogOpen} onOpenChange={setIsNewVendorDialogOpen}>
            <DialogContent>
            <form onSubmit={handleSaveNewVendor}>
                <DialogHeader><DialogTitle>Create New Supplier</DialogTitle><DialogDescription>Add a new supplier to your client base.</DialogDescription></DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2"><Label htmlFor="new-vendor-name">Name</Label><Input id="new-vendor-name" name="name" defaultValue={newVendorName} required /></div>
                    <div className="space-y-2"><Label htmlFor="new-vendor-email">Email</Label><Input id="new-vendor-email" name="email" type="email" /></div>
                    <div className="space-y-2"><Label htmlFor="new-vendor-phone">Phone</Label><Input id="new-vendor-phone" name="phone" /></div>
                </div>
                <DialogFooter><Button variant="outline" type="button" onClick={() => setIsNewVendorDialogOpen(false)}>Cancel</Button><Button type="submit">Save Supplier</Button></DialogFooter>
            </form>
            </DialogContent>
        </Dialog>
    </div>
  );
}
