
"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { format } from "date-fns";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { Request, RequestItem, DocumentReference, InventoryItem } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, MoreHorizontal, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, PackagePlus, ShoppingCart, Printer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { uploadFile } from "@/lib/firebase-storage";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";

const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUISITION: Partial<Request> = {
  jobOrderId: "",
  requestedById: "",
  assignedToId: "",
  vendorName: "",
  date: new Date().toISOString(),
  status: "Pending",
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

export default function RequisitionsPage() {
  const { requests, setRequests, inventory, inventoryCategories, setInventory, users, loggedInUser, currency, jobOrders } = useSettings();
  const [isRequisitionDialogOpen, setIsRequisitionDialogOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Partial<Request> | null>(null);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);
  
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

  const { toast } = useToast();

  const isPrivilegedUser = useMemo(() => {
    if (!loggedInUser) return false;
    const privilegedRoles = ['Owner', 'Administrator', 'Manager'];
    return privilegedRoles.includes(loggedInUser.department);
  }, [loggedInUser]);

  const sortedRequisitions = useMemo(() => {
    return [...requests].filter(r => {
        // Show true requisitions (no job order)
        if (!r.jobOrderId) {
            return true;
        }
        // Show requests that have at least one manually added item
        if (r.items.some(item => item.inventoryItemId === null)) {
            return true;
        }
        return false;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests]);

  const handleOpenRequisitionDialog = (requisition: Partial<Request> | null) => {
    const initialRequisition = requisition ? { ...requisition } : { ...EMPTY_REQUISITION, requestedById: loggedInUser?.id };
    setEditingRequisition(initialRequisition);
    setIsRequisitionDialogOpen(true);
  };
  
  const handleSaveRequisition = async () => {
    if (!editingRequisition || !loggedInUser?.businessId) return;

    const totalCost = editingRequisition.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0;
    
    const requisitionData = {
        ...editingRequisition,
        jobOrderId: editingRequisition.jobOrderId === 'none' ? '' : editingRequisition.jobOrderId,
        totalCost,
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

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_REQUISITION_ITEM, id: uid() };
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
  
  const handleDeleteItem = (itemId: string) => {
    if (!editingRequisition) return;
    setEditingRequisition(prev => ({
        ...prev,
        items: prev?.items?.filter(i => i.id !== itemId),
    }));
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
                const defaultCategory = inventoryCategories.find(cat => cat.name === 'Uncategorized') || inventoryCategories[0];
                const newItem: Omit<InventoryItem, 'id'> = {
                    name: item.name,
                    quantity: quantityToAdd,
                    price: item.price,
                    inventoryCategoryId: defaultCategory?.id || '',
                    businessId: businessId,
                    type: "Raw Material",
                };
                batch.set(newInventoryItemRef, newItem);
            }
        }
        
        const requisitionRef = doc(db, 'requests', requisitionToMove.id);
        batch.update(requisitionRef, { status: 'Completed' });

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

  const handlePrint = () => {
    const content = printRef.current;
    if (content) {
      const printWindow = window.open('', '', 'height=800,width=800');
      if (printWindow) {
        printWindow.document.write('<html><head><title>Print Requisition</title>');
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

  return (
    <div className="space-y-8">
      <PageHeader title="Requisitions" description="Manage all purchasing requisitions for inventory stock." />
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Stock Requisitions</CardTitle>
            <Button onClick={() => handleOpenRequisitionDialog(null)}><ShoppingCart className="mr-2 h-4 w-4" /> New Requisition</Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Job Order</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Requested By</TableHead>
                <TableHead>Assigned To</TableHead>
                {isPrivilegedUser && <TableHead>Total Cost</TableHead>}
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRequisitions.length > 0 ? sortedRequisitions.map(req => {
                const requester = users.find(u => u.id === req.requestedById);
                const assignee = users.find(u => u.id === req.assignedToId);
                const jobOrder = jobOrders.find(jo => jo.id === req.jobOrderId);

                return (
                  <TableRow key={req.id}>
                    <TableCell>{format(new Date(req.date), 'MMM d, yyyy')}</TableCell>
                    <TableCell>{jobOrder ? `#${jobOrder.jobOrderNumber}` : 'For Stock'}</TableCell>
                    <TableCell>{req.vendorName || 'N/A'}</TableCell>
                    <TableCell className="max-w-[200px] truncate">{req.description || "N/A"}</TableCell>
                    <TableCell>{requester?.name || 'N/A'}</TableCell>
                    <TableCell>{assignee?.name || 'Unassigned'}</TableCell>
                    {isPrivilegedUser && <TableCell>{currency}{req.totalCost.toFixed(2)}</TableCell>}
                    <TableCell><Badge variant={req.status === 'Approved' ? 'default' : req.status === 'Completed' ? 'secondary' : 'outline'}>{req.status}</Badge></TableCell>
                    <TableCell className="text-right">
                       <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent>
                                <DropdownMenuItem onSelect={() => handleOpenRequisitionDialog(req)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => handleOpenPrintDialog(req)}><Printer className="mr-2 h-4 w-4" /> Print</DropdownMenuItem>
                                {req.status === 'Approved' && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onSelect={() => handleOpenMoveToInventoryDialog(req)}>
                                      <PackagePlus className="mr-2 h-4 w-4" /> Move to Inventory
                                    </DropdownMenuItem>
                                  </>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteRequisition(req.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              }) : (
                <TableRow><TableCell colSpan={isPrivilegedUser ? 9 : 8} className="h-24 text-center">No stock requisitions found.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      {/* Add/Edit Requisition Dialog */}
      <Dialog open={isRequisitionDialogOpen} onOpenChange={setIsRequisitionDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequisition?.id ? "Edit Requisition" : "Create New Requisition"}</DialogTitle>
             <DialogDescription>Create a requisition to replenish inventory stock.</DialogDescription>
          </DialogHeader>
          {editingRequisition && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
                <div className="space-y-4">
                     <div className="space-y-2">
                        <Label htmlFor="job-order">Job Order (Optional)</Label>
                        <Select
                            value={editingRequisition.jobOrderId || 'none'}
                            onValueChange={(value) => setEditingRequisition(prev => ({...prev, jobOrderId: value}))}
                        >
                            <SelectTrigger id="job-order"><SelectValue/></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">None (For Stock)</SelectItem>
                                {jobOrders.map(jo => (
                                    <SelectItem key={jo.id} value={jo.id}>
                                        #{jo.jobOrderNumber} - {jo.customerName}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="vendor-name">Vendor Name (Supplier)</Label>
                        <Input 
                            id="vendor-name"
                            placeholder="Enter supplier name..."
                            value={editingRequisition.vendorName || ""}
                            onChange={(e) => setEditingRequisition(prev => ({...prev, vendorName: e.target.value}))}
                        />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="assign-to">Assign To</Label>
                        <Select
                            value={editingRequisition.assignedToId}
                            onValueChange={(value) => setEditingRequisition(prev => ({...prev, assignedToId: value}))}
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
                            placeholder="Provide a brief description for this requisition..."
                            value={editingRequisition.description || ""}
                            onChange={(e) => setEditingRequisition(prev => ({...prev, description: e.target.value}))}
                        />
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
                        This will add the remaining quantity of items to your main inventory and mark this requisition as 'Completed'. This action cannot be undone.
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
                <DialogDescription>Review the document before printing.</DialogDescription>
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
                <Button onClick={handlePrint}><Printer className="mr-2 h-4 w-4" /> Print Document</Button>
            </DialogFooter>
            </DialogContent>
      </Dialog>
    </div>
  );
}
