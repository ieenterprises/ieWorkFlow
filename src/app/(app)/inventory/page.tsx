

"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MoreHorizontal, PlusCircle, Edit, Trash2, Search, Download, Settings, Upload, Loader2, Package, FileUp, File as FileIcon, ExternalLink } from "lucide-react";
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
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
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
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { InventoryItem, InventoryCategory, Request } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, setDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { RowSelectionState } from "@tanstack/react-table";
import FileIconComponent from '@/components/file-icon';


const EMPTY_INVENTORY_ITEM: Partial<InventoryItem> = {
  name: "",
  quantity: 1,
  price: 0,
  inventoryCategoryId: "",
  imageUrl: null,
  invoicePath: null,
};

const InventoryTable = ({ items, currency, onEdit, onDelete, onMove, onSelect, rowSelection, onPreviewInvoice }: { 
    items: InventoryItem[], 
    currency: string, 
    onEdit: (item: InventoryItem) => void, 
    onDelete: (id: string) => void, 
    onMove: (item: InventoryItem) => void,
    onSelect: (id: string, isSelected: boolean) => void,
    rowSelection: RowSelectionState,
    onPreviewInvoice: (item: InventoryItem) => void,
}) => (
    <div className="overflow-x-auto">
        <Table>
            <TableHeader>
            <TableRow>
                <TableHead padding="checkbox">
                    <Checkbox
                        checked={Object.keys(rowSelection).length === items.length && items.length > 0}
                        onCheckedChange={(value) => {
                            items.forEach(item => onSelect(item.id, !!value));
                        }}
                        aria-label="Select all"
                    />
                </TableHead>
                <TableHead>Image</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead>Invoice</TableHead>
                <TableHead className="text-right">Total Price</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
            </TableHeader>
            <TableBody>
            {items.length > 0 ? (
                items.map((item) => (
                <TableRow key={item.id} data-state={rowSelection[item.id] ? "selected" : ""}>
                    <TableCell padding="checkbox">
                        <Checkbox
                            checked={!!rowSelection[item.id]}
                            onCheckedChange={(value) => onSelect(item.id, !!value)}
                            aria-label="Select row"
                        />
                    </TableCell>
                    <TableCell>
                        <Avatar>
                            <AvatarImage src={item.imageUrl || "https://placehold.co/40x40.png"} alt={item.name} />
                            <AvatarFallback>{item.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">{item.name}</TableCell>
                    <TableCell className="text-right">{currency}{item.price.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{item.quantity}</TableCell>
                    <TableCell>
                        {item.invoicePath ? (
                             <Button variant="outline" size="sm" onClick={() => onPreviewInvoice(item)}>
                                <FileIcon className="mr-2 h-4 w-4" /> View
                            </Button>
                        ) : (
                            <span className="text-xs text-muted-foreground">N/A</span>
                        )}
                    </TableCell>
                    <TableCell className="text-right">{currency}{(item.price * item.quantity).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                        <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => onEdit(item)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onMove(item)}><Package className="mr-2 h-4 w-4" /> Move</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(item.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    </TableCell>
                </TableRow>
                ))
            ) : (
                <TableRow><TableCell colSpan={8} className="h-24 text-center">No inventory items found.</TableCell></TableRow>
            )}
            </TableBody>
        </Table>
    </div>
);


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

export default function InventoryPage() {
  const { inventory, inventoryCategories, loggedInUser, currency, addInventoryCategory, updateInventoryCategory, deleteInventoryCategory } = useSettings();
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  
  const [editingItem, setEditingItem] = useState<Partial<InventoryItem>>(EMPTY_INVENTORY_ITEM);
  const [totalPrice, setTotalPrice] = useState(0);

  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<InventoryCategory> | null>(null);

  const [isMoveItemDialogOpen, setIsMoveItemDialogOpen] = useState(false);
  const [itemToMove, setItemToMove] = useState<InventoryItem | null>(null);
  const [destinationCategoryId, setDestinationCategoryId] = useState<string>('');

  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  
  const [isSaving, setIsSaving] = useState(false);
  const [uploadFileState, setUploadFileState] = useState<File | null>(null);
  const [invoiceFileState, setInvoiceFileState] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [isInvoiceUploadDialogOpen, setIsInvoiceUploadDialogOpen] = useState(false);
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);

  useEffect(() => {
    if (inventoryCategories.length > 0 && !activeTab) {
      setActiveTab(inventoryCategories[0].id);
    }
  }, [inventoryCategories, activeTab]);

  useEffect(() => {
      if (editingItem) {
        const total = (editingItem.price || 0) * (editingItem.quantity || 0);
        setTotalPrice(total);
      }
  }, [editingItem]);

  const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPrice = parseFloat(e.target.value) || 0;
    setEditingItem(prev => ({...prev!, price: newPrice}));
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newQuantity = parseInt(e.target.value, 10) || 0;
      setEditingItem(prev => ({...prev!, quantity: newQuantity}));
  };
  
  const handleTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newTotal = parseFloat(e.target.value) || 0;
      setTotalPrice(newTotal);
      if (editingItem?.quantity && editingItem.quantity > 0) {
          const newPrice = newTotal / editingItem.quantity;
          setEditingItem(prev => ({...prev!, price: parseFloat(newPrice.toFixed(2))}));
      }
  };

  const filteredItems = useMemo(() => {
    let items = inventory;
    if (activeTab) {
      items = items.filter(item => item.inventoryCategoryId === activeTab);
    }
    if (!searchTerm) return items;
    
    const lowercasedTerm = searchTerm.toLowerCase();
    return items.filter(item =>
      item.name.toLowerCase().includes(lowercasedTerm)
    );
  }, [inventory, searchTerm, activeTab]);
  
  const handleOpenItemDialog = (item: Partial<InventoryItem> | null) => {
    const defaultCategoryId = activeTab || inventoryCategories[0]?.id;
    const itemToEdit = item ? { ...item } : { ...EMPTY_INVENTORY_ITEM, inventoryCategoryId: defaultCategoryId };
    setEditingItem(itemToEdit);
    setUploadFileState(null);
    setInvoiceFileState(null);
    setUploadProgress(0);
    setIsItemDialogOpen(true);
  };
  
  const handleOpenCategoryDialog = (category: Partial<InventoryCategory> | null) => {
    setEditingCategory(category || { name: "" });
    setIsCategoryDialogOpen(true);
  };

  const handleSaveItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingItem || !loggedInUser?.businessId) return;

    setIsSaving(true);
    setUploadProgress(0);
    
    const isNewItem = !editingItem.id;
    const itemId = editingItem.id || doc(collection(db, 'inventory')).id;
    
    let imageUrl = editingItem.imageUrl || null;
    let invoicePath = editingItem.invoicePath || null;
    
    try {
        if (uploadFileState) {
            const imagePath = `inventory_images/${itemId}`;
            await uploadFile(loggedInUser.businessId, imagePath, uploadFileState, setUploadProgress);
            imageUrl = await getPublicUrl(loggedInUser.businessId, `${imagePath}/${uploadFileState.name}`);
        }
        
        setUploadProgress(0);

        if (invoiceFileState) {
            const invoiceFilePath = `inventory_invoices/${itemId}`;
            await uploadFile(loggedInUser.businessId, invoiceFilePath, invoiceFileState, setUploadProgress);
            invoicePath = `${invoiceFilePath}/${invoiceFileState.name}`;
        }

        const itemData: Omit<InventoryItem, 'id'> = {
          name: editingItem.name || "",
          quantity: editingItem.quantity || 0,
          price: editingItem.price || 0,
          inventoryCategoryId: editingItem.inventoryCategoryId || "",
          imageUrl: imageUrl,
          invoicePath: invoicePath,
          businessId: loggedInUser.businessId,
        };

        if (isNewItem) {
            await setDoc(doc(db, 'inventory', itemId), itemData);
            toast({ title: "Item Created" });

            const requisitionData: Omit<Request, 'id' | 'businessId'> = {
                requestedById: loggedInUser.id,
                date: new Date().toISOString(),
                status: 'Pending',
                items: [{
                    id: `item_${Date.now()}`,
                    name: itemData.name,
                    quantity: itemData.quantity,
                    price: itemData.price,
                    inventoryItemId: itemId
                }],
                totalCost: itemData.quantity * itemData.price,
                description: `Auto-generated for new stock item: ${itemData.name}`
            };
            await addDoc(collection(db, 'requests'), {...requisitionData, businessId: loggedInUser.businessId });
            toast({ title: "Requisition Created", description: "An automatic purchase requisition has been recorded." });
            
        } else {
            await updateDoc(doc(db, 'inventory', editingItem.id!), itemData as any);
            toast({ title: "Item Updated" });
        }
        setIsItemDialogOpen(false);
    } catch (error: any) {
      toast({ title: "Error saving item", description: error.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      await deleteDoc(doc(db, 'inventory', itemId));
      toast({ title: "Item Deleted", variant: "destructive" });
    } catch (error: any) {
      toast({ title: "Error deleting item", description: error.message, variant: "destructive" });
    }
  };
  
  const handleSaveCategory = async () => {
    if (!editingCategory?.name) return;
    try {
        if(editingCategory.id) {
            await updateInventoryCategory(editingCategory.id, { name: editingCategory.name });
            toast({ title: "Category Updated" });
        } else {
            await addInventoryCategory({ name: editingCategory.name });
            toast({ title: "Category Added" });
        }
        setIsCategoryDialogOpen(false);
    } catch (error: any) {
        toast({ title: "Error saving category", description: error.message, variant: "destructive" });
    }
  };
  
  const handleDeleteCategory = async (categoryId: string) => {
    const success = await deleteInventoryCategory(categoryId);
    if (success) {
        toast({ title: "Category Deleted", variant: 'destructive' });
        // Set active tab to another category if the deleted one was active
        if (activeTab === categoryId) {
            const nextCategory = inventoryCategories.find(c => c.id !== categoryId);
            setActiveTab(nextCategory?.id || null);
        }
    } else {
        toast({ title: "Cannot Delete Category", description: "This category is in use by one or more inventory items.", variant: 'destructive'});
    }
  };

  const handleOpenMoveDialog = (item: InventoryItem) => {
    setItemToMove(item);
    setDestinationCategoryId(''); // Reset selection
    setIsMoveItemDialogOpen(true);
  };

  const handleConfirmMove = async () => {
    if (!itemToMove || !destinationCategoryId) {
      toast({ title: 'No destination selected', description: 'Please select a category to move the item to.', variant: 'destructive' });
      return;
    }

    try {
      await updateDoc(doc(db, 'inventory', itemToMove.id), {
        inventoryCategoryId: destinationCategoryId,
      });
      toast({ title: 'Item Moved', description: `"${itemToMove.name}" has been moved.` });
      setIsMoveItemDialogOpen(false);
      setItemToMove(null);
    } catch (error: any) {
      toast({ title: 'Error moving item', description: error.message, variant: 'destructive' });
    }
  };

  const handleRowSelection = (id: string, isSelected: boolean) => {
      setRowSelection(prev => {
          const newSelection = {...prev};
          if (isSelected) {
              newSelection[id] = true;
          } else {
              delete newSelection[id];
          }
          return newSelection;
      });
  };

  const handleUploadInvoice = async () => {
    if (!invoiceFile || !loggedInUser?.businessId || Object.keys(rowSelection).length === 0) {
      toast({ variant: 'destructive', title: 'Missing Information', description: 'Please select a file and at least one item.' });
      return;
    }

    setIsSaving(true);

    try {
      const invoiceId = `shared_${Date.now()}`;
      const folderPath = `inventory_invoices/${invoiceId}`;
      
      await uploadFile(loggedInUser.businessId, folderPath, invoiceFile, setUploadProgress);
      const filePath = `${folderPath}/${invoiceFile.name}`;

      const batch = writeBatch(db);
      const selectedItemIds = Object.keys(rowSelection);

      selectedItemIds.forEach(itemId => {
        const itemRef = doc(db, 'inventory', itemId);
        batch.update(itemRef, { invoicePath: filePath });
      });

      await batch.commit();

      toast({ title: "Invoice Uploaded", description: `Invoice associated with ${selectedItemIds.length} item(s).` });
      setIsInvoiceUploadDialogOpen(false);
      setInvoiceFile(null);
      setRowSelection({});
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error Uploading Invoice', description: error.message });
    } finally {
      setIsSaving(false);
    }
  };
  
  const handlePreviewInvoice = async (item: InventoryItem) => {
      if (!item.invoicePath || !loggedInUser?.businessId) return;
      try {
          const url = await getPublicUrl(loggedInUser.businessId, item.invoicePath);
          // Infer content type from file extension for the previewer
          const extension = item.invoicePath.split('.').pop()?.toLowerCase();
          let fileType = 'application/octet-stream'; // default
          if (extension === 'pdf') fileType = 'application/pdf';
          else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) fileType = `image/${extension}`;
          else if (['doc', 'docx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
          else if (['xls', 'xlsx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          else if (['ppt', 'pptx'].includes(extension || '')) fileType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
          
          setPreviewFile({
              url,
              name: item.invoicePath.split('/').pop() || 'Invoice',
              type: fileType, 
          });
          setIsPreviewDialogOpen(true);
      } catch (error: any) {
          toast({ variant: 'destructive', title: 'Error loading invoice', description: error.message });
      }
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Inventory" description="Manage your stock of items and materials." />
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle>Inventory Items</CardTitle>
              <CardDescription>All items available in your company.</CardDescription>
            </div>
            <div className="flex gap-2">
                <Button onClick={() => handleOpenCategoryDialog(null)} variant="outline" size="sm"><Settings className="mr-2 h-4 w-4" />Manage Categories</Button>
                <Button onClick={() => handleOpenItemDialog(null)} size="sm" disabled={inventoryCategories.length === 0}>
                    <PlusCircle className="mr-2 h-4 w-4" />Add Item
                </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
            {inventoryCategories.length > 0 ? (
                <Tabs value={activeTab || ""} onValueChange={setActiveTab}>
                    <div className="flex justify-between items-center mb-4 gap-4">
                        <TabsList className="overflow-x-auto whitespace-nowrap">
                            {inventoryCategories.map(cat => (
                                <TabsTrigger key={cat.id} value={cat.id}>{cat.name}</TabsTrigger>
                            ))}
                        </TabsList>
                        <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="relative w-full max-w-sm">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search items..."
                                    className="pl-9"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                            {Object.keys(rowSelection).length > 0 && (
                                <Button size="sm" variant="outline" onClick={() => setIsInvoiceUploadDialogOpen(true)}>
                                    <FileUp className="mr-2 h-4 w-4" />
                                    Upload Invoice ({Object.keys(rowSelection).length})
                                </Button>
                            )}
                        </div>
                    </div>
                     {inventoryCategories.map(cat => (
                        <TabsContent key={cat.id} value={cat.id}>
                            <InventoryTable 
                                items={filteredItems.filter(i => i.inventoryCategoryId === cat.id)} 
                                currency={currency} 
                                onEdit={handleOpenItemDialog} 
                                onDelete={handleDeleteItem}
                                onMove={handleOpenMoveDialog}
                                onSelect={handleRowSelection}
                                rowSelection={rowSelection}
                                onPreviewInvoice={handlePreviewInvoice}
                            />
                        </TabsContent>
                     ))}
                </Tabs>
            ) : (
                <div className="flex flex-col items-center justify-center h-48 text-center bg-muted/50 rounded-lg">
                    <p className="font-semibold text-lg">No inventory categories found.</p>
                    <p className="text-muted-foreground mb-4">Please add a category to start managing your inventory.</p>
                    <Button onClick={() => handleOpenCategoryDialog(null)} size="sm">
                        <PlusCircle className="mr-2 h-4 w-4" /> Add Your First Category
                    </Button>
                </div>
            )}
        </CardContent>
      </Card>
      
      {/* Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveItem}>
            <DialogHeader>
              <DialogTitle>{editingItem?.id ? 'Edit Item' : 'Add New Item'}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="item-name">Name</Label>
                <Input id="item-name" name="name" value={editingItem?.name || ''} onChange={e => setEditingItem(prev => ({...prev!, name: e.target.value}))} required />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="item-quantity">Quantity</Label>
                    <Input id="item-quantity" name="quantity" type="number" value={editingItem?.quantity || 0} onChange={handleQuantityChange} required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="item-price">Unit Price</Label>
                    <Input id="item-price" name="price" type="number" step="0.01" value={editingItem?.price || 0} onChange={handleUnitPriceChange} required />
                </div>
              </div>
               <div className="space-y-2">
                    <Label htmlFor="item-total-price">Total Price</Label>
                    <Input id="item-total-price" name="total-price" type="number" step="0.01" value={totalPrice} onChange={handleTotalPriceChange} />
                </div>
               <div className="space-y-2">
                <Label htmlFor="item-category">Category</Label>
                 <Select name="inventoryCategoryId" required value={editingItem?.inventoryCategoryId} onValueChange={value => setEditingItem(prev => ({...prev!, inventoryCategoryId: value}))}>
                    <SelectTrigger>
                        <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                        {inventoryCategories.map(cat => (
                            <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="item-image">Item Image</Label>
                <div className="flex items-center gap-4">
                    {editingItem?.imageUrl && <Image src={editingItem.imageUrl} alt="Current image" width={48} height={48} className="rounded-md object-cover" />}
                    <Input id="item-image" name="image" type="file" onChange={(e) => setUploadFileState(e.target.files?.[0] || null)} />
                </div>
              </div>
               <div className="space-y-2">
                <Label htmlFor="item-invoice">Item Invoice</Label>
                <Input id="item-invoice" name="invoice" type="file" onChange={(e) => setInvoiceFileState(e.target.files?.[0] || null)} />
              </div>
              {isSaving && <Progress value={uploadProgress} />}
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      
      {/* Category Management Dialog */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
          <DialogContent>
              <DialogHeader>
                  <DialogTitle>Manage Inventory Categories</DialogTitle>
                  <DialogDescription>Add, rename, or delete your inventory categories.</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                  <div className="flex items-center gap-2">
                      <Input 
                        placeholder={editingCategory?.id ? "Enter new name..." : "New category name..."} 
                        value={editingCategory?.name || ""}
                        onChange={(e) => setEditingCategory(prev => ({ ...prev, name: e.target.value }))}
                      />
                      <Button onClick={handleSaveCategory}>{editingCategory?.id ? "Update" : "Add"}</Button>
                      {editingCategory?.id && <Button variant="ghost" onClick={() => setEditingCategory({ name: "" })}>Cancel Edit</Button>}
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2 pr-2">
                    {inventoryCategories.map(cat => (
                        <div key={cat.id} className="flex items-center justify-between p-2 rounded-md bg-muted/50">
                            <span className="font-medium">{cat.name}</span>
                            <div className="flex gap-2">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenCategoryDialog(cat)}><Edit className="h-4 w-4" /></Button>
                                 <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-7 w-7"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          This will delete the "{cat.name}" category. This action cannot be undone and will only work if no items are currently in this category.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={() => handleDeleteCategory(cat.id)}>Confirm Delete</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                            </div>
                        </div>
                    ))}
                  </div>
              </div>
          </DialogContent>
      </Dialog>

      {/* Move Item Dialog */}
      <Dialog open={isMoveItemDialogOpen} onOpenChange={setIsMoveItemDialogOpen}>
          <DialogContent className="sm:max-w-md">
              <DialogHeader>
                  <DialogTitle>Move Item</DialogTitle>
                  <DialogDescription>Move "{itemToMove?.name}" to a different category.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                  <div className="space-y-2">
                      <Label htmlFor="destination-category">New Category</Label>
                      <Select value={destinationCategoryId} onValueChange={setDestinationCategoryId}>
                          <SelectTrigger id="destination-category">
                              <SelectValue placeholder="Select a destination..." />
                          </SelectTrigger>
                          <SelectContent>
                              {inventoryCategories
                                .filter(cat => cat.id !== itemToMove?.inventoryCategoryId)
                                .map(cat => (
                                    <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                ))
                              }
                          </SelectContent>
                      </Select>
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsMoveItemDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleConfirmMove}>Move Item</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
      
      {/* Upload Invoice Dialog */}
      <Dialog open={isInvoiceUploadDialogOpen} onOpenChange={setIsInvoiceUploadDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Shared Invoice</DialogTitle>
            <DialogDescription>
              This invoice will be associated with {Object.keys(rowSelection).length} selected item(s).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <Label htmlFor="invoice-file">Invoice File</Label>
            <Input id="invoice-file" type="file" onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)} />
            {isSaving && <Progress value={uploadProgress} />}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsInvoiceUploadDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleUploadInvoice} disabled={!invoiceFile || isSaving}>
              {isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin"/> Uploading...</> : 'Upload and Associate'}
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
    </div>
  );
}

// Minimal Avatar components for this page to avoid extra imports if not needed elsewhere
const Avatar = ({ children, className }: { children: React.ReactNode, className?: string }) => (
    <div className={`relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full ${className}`}>
        {children}
    </div>
);

const AvatarImage = ({ src, alt }: { src: string, alt: string }) => (
    <Image src={src} alt={alt} fill className="aspect-square h-full w-full object-cover" />
);

const AvatarFallback = ({ children }: { children: React.ReactNode }) => (
    <span className="flex h-full w-full items-center justify-center rounded-full bg-muted">
        {children}
    </span>
);

    



    