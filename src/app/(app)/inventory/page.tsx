"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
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
import { MoreHorizontal, PlusCircle, Edit, Trash2, Search, Download, Settings, Upload, Loader2, Package, FileUp, File as FileIcon, ExternalLink, PackagePlus, ShoppingCart, XCircle, Check, Warehouse, UploadCloud, Undo2, Send, Eye, ImageIcon, Save, Camera } from "lucide-react";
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
import { InventoryItem, InventoryCategory, Request, RequestItem, DocumentReference } from "@/lib/types";
import { collection, addDoc, updateDoc, deleteDoc, doc, setDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import FileIconComponent from '@/components/file-icon';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { cn } from "@/lib/utils";


const EMPTY_INVENTORY_ITEM: Partial<InventoryItem> = {
  name: "",
  quantity: 1,
  price: 0,
  inventoryCategoryId: "",
  imageUrl: null,
  invoicePath: null,
};

type MovingItem = RequestItem & {
    inventoryCategoryId?: string;
    imageFile?: File | null;
    waybillPath?: string | null;
};


const InventoryTable = ({ 
    items, 
    currency, 
    selectedItems,
    onSelectionChange,
    onEdit, 
    onDelete, 
    onMove,
    onMoveToRequisition,
    onPreviewInvoice,
    onPreviewImage,
    onPreview,
    isOutOfStock 
}: { 
    items: InventoryItem[], 
    currency: string, 
    selectedItems: Set<string>,
    onSelectionChange: (id: string, isSelected: boolean) => void,
    onEdit: (item: InventoryItem, mode: 'edit' | 'add-stock') => void, 
    onDelete: (id: string) => void, 
    onMove: (item: InventoryItem) => void,
    onMoveToRequisition: (item: InventoryItem) => void,
    onPreviewInvoice: (item: InventoryItem) => void,
    onPreviewImage: (item: InventoryItem) => void,
    onPreview: (item: InventoryItem) => void,
    isOutOfStock?: boolean;
}) => {
    
    const isAllSelected = items.length > 0 && items.every(item => selectedItems.has(item.id));
    
    const handleSelectAll = (isChecked: boolean) => {
        items.forEach(item => onSelectionChange(item.id, isChecked));
    };

    return (
    <div className="overflow-x-auto">
        <Table>
            <TableHeader>
            <TableRow>
                <TableHead className="w-12">
                   <Checkbox
                        checked={isAllSelected}
                        onCheckedChange={(value) => handleSelectAll(!!value)}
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
                <TableRow key={item.id} data-state={selectedItems.has(item.id) && "selected"}>
                     <TableCell>
                        <Checkbox
                            checked={selectedItems.has(item.id)}
                            onCheckedChange={(checked) => onSelectionChange(item.id, !!checked)}
                            aria-label="Select row"
                        />
                    </TableCell>
                    <TableCell onClick={() => item.imageUrl && onPreviewImage(item)} className={cn(item.imageUrl && "cursor-pointer hover:opacity-80 transition-opacity")}>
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
                        <DropdownMenuItem onClick={() => onEdit(item, 'add-stock')}><PackagePlus className="mr-2 h-4 w-4" /> Add Stock</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onEdit(item, 'edit')}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        {!isOutOfStock && (
                            <>
                                <DropdownMenuItem onClick={() => onMove(item)}><Package className="mr-2 h-4 w-4" /> Move Category</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onMoveToRequisition(item)}><Send className="mr-2 h-4 w-4"/> Move to Requisition</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => onPreview(item)}>
                                    <Eye className="mr-2 h-4 w-4" /> Preview Item
                                </DropdownMenuItem>
                            </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(item.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    </TableCell>
                </TableRow>
                ))
            ) : (
                <TableRow><TableCell colSpan={8} className="h-24 text-center">No items in this category.</TableCell></TableRow>
            )}
            </TableBody>
        </Table>
    </div>
)};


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
            <FileIconComponent item={{ type: 'file', metadata: { contentType: fileType } } as any} className="w-16 h-16 text-muted-foreground mb-4" />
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
  const { inventory, inventoryCategories, loggedInUser, currency, addInventoryCategory, updateInventoryCategory, deleteInventoryCategory, requests, moveRequisitionToInventory, addRequest, updateInventoryItem, jobOrders } = useSettings();
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'new' | 'edit' | 'add-stock'>('new');
  
  const [editingItem, setEditingItem] = useState<Partial<InventoryItem>>(EMPTY_INVENTORY_ITEM);
  const [originalItem, setOriginalItem] = useState<InventoryItem | null>(null);
  const [totalPrice, setTotalPrice] = useState(0);

  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<InventoryCategory> | null>(null);

  const [isMoveItemDialogOpen, setIsMoveItemDialogOpen] = useState(false);
  const [itemToMove, setItemToMove] = useState<InventoryItem | null>(null);
  const [destinationCategoryId, setDestinationCategoryId] = useState<string>('');
  
  const [isConfirmMoveDialogOpen, setIsConfirmMoveDialogOpen] = useState(false);
  const [requisitionToMove, setRequisitionToMove] = useState<Request | null>(null);
  const [movingItems, setMovingItems] = useState<MovingItem[]>([]);

  const [isMultiUpdateDialogOpen, setIsMultiUpdateDialogOpen] = useState(false);
  const [itemsToUpdate, setItemsToUpdate] = useState<InventoryItem[]>([]);
  const [multiUpdateQuantities, setMultiUpdateQuantities] = useState<Record<string, number>>({});
  const [multiUpdatePrices, setMultiUpdatePrices] = useState<Record<string, number>>({});
  const [multiUpdateTotalPrices, setMultiUpdateTotalPrices] = useState<Record<string, number>>({});
  const [multiUpdateInvoices, setMultiUpdateInvoices] = useState<Record<string, File>>({});

  const [selectedItems, setSelectedItems] = useState(new Set<string>());

  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();
  
  const [isSaving, setIsSaving] = useState(false);
  const [uploadFileState, setUploadFileState] = useState<File | null>(null);
  const [invoiceFileState, setInvoiceFileState] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ item: MovingItem, requisition: Request } | null>(null);

  const [isMoveToReqDialogOpen, setIsMoveToReqDialogOpen] = useState(false);
  const [itemToMoveToReq, setItemToMoveToReq] = useState<InventoryItem | null>(null);
  const [requisitionQuantity, setRequisitionQuantity] = useState(1);

  const [isItemPreviewDialogOpen, setIsItemPreviewDialogOpen] = useState(false);
  const [itemToPreview, setItemToPreview] = useState<InventoryItem | null>(null);

  const [previewImageFile, setPreviewImageFile] = useState<File | null>(null);
  const [previewInvoiceFile, setPreviewInvoiceFile] = useState<File | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);

  const [isCameraCaptureOpen, setIsCameraCaptureOpen] = useState(false);
  const [cameraCaptureTarget, setCameraCaptureTarget] = useState<'image' | 'invoice' | null>(null);

  // New states for multi-move to requisition
  const [isMultiMoveToReqDialogOpen, setIsMultiMoveToReqDialogOpen] = useState(false);
  const [itemsToMoveToReq, setItemsToMoveToReq] = useState<InventoryItem[]>([]);
  const [requisitionQuantities, setRequisitionQuantities] = useState<Record<string, number>>({});
  const [multiReqDescription, setMultiReqDescription] = useState('');
  const [multiReqJobId, setMultiReqJobId] = useState<string>('none');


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
  
  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  const requisitionsAwaitingStocking = useMemo(() => {
    return requests
      .filter(req => req.isPurchaseForStock && !req.isMovedToInventory)
      .map(req => {
        const updatedItems = req.items.map(item => ({
          ...item,
          quantity: item.quantity - (item.utilizedQuantity || 0)
        }));

        return {
          ...req,
          items: updatedItems,
        };
      });
  }, [requests]);

  const inStockItems = useMemo(() => inventory.filter(item => item.quantity > 0), [inventory]);
  const outOfStockItems = useMemo(() => inventory.filter(item => item.quantity <= 0), [inventory]);

  const filteredInStockItems = useMemo(() => {
    return inStockItems.filter(item => 
        (!activeTab || item.inventoryCategoryId === activeTab) &&
        (!searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [inStockItems, searchTerm, activeTab]);

  const filteredOutOfStockItems = useMemo(() => {
    return outOfStockItems.filter(item => 
        (!activeTab || item.inventoryCategoryId === activeTab) &&
        (!searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [outOfStockItems, searchTerm, activeTab]);


  const handleOpenMoveRequisitionDialog = (req: Request) => {
    setRequisitionToMove(req);
    const itemsToMove: MovingItem[] = req.items.map(item => ({
        ...item,
        inventoryCategoryId: inventory.find(inv => inv.name === item.name)?.inventoryCategoryId || inventoryCategories[0]?.id || '',
        imageFile: null,
        waybillPath: null,
    }));
    setMovingItems(itemsToMove);
    setIsConfirmMoveDialogOpen(true);
  };
  
  const handleConfirmMoveRequisition = async () => {
    if (!requisitionToMove || movingItems.some(item => !item.waybillPath)) {
        toast({ title: "Waybill Required", description: "An incoming waybill must be uploaded for every item being stocked.", variant: "destructive" });
        return;
    }
    setIsSaving(true);
    try {
      await moveRequisitionToInventory(requisitionToMove, movingItems);
      toast({ title: "Inventory Updated", description: "Requisition items have been moved to inventory." });
    } catch (error: any) {
      toast({ title: "Error", description: `Could not move items to inventory: ${error.message}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
      setIsConfirmMoveDialogOpen(false);
      setRequisitionToMove(null);
      setMovingItems([]);
    }
  };

  const handleMovingItemChange = (itemId: string, field: 'price' | 'quantity' | 'inventoryCategoryId', value: number | string) => {
    setMovingItems(prev => prev.map(item => {
        if (item.id === itemId) {
            return { ...item, [field]: value };
        }
        return item;
    }));
  };

  const handleMovingItemTotalPriceChange = (itemId: string, totalPrice: number) => {
    setMovingItems(prev => prev.map(item => {
        if (item.id === itemId) {
            const quantity = item.quantity || 1;
            const newPrice = quantity > 0 ? parseFloat((totalPrice / quantity).toFixed(2)) : 0;
            return { ...item, price: newPrice };
        }
        return item;
    }));
  };
  
  const handleOpenWaybillUpload = (item: MovingItem, requisition: Request) => {
    setUploadContext({ item, requisition });
    setIsUploadDialogOpen(true);
  };

  const handleWaybillUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!uploadContext) return;
      const waybillPath = uploadedPaths[0]?.path;
      if (waybillPath) {
          setMovingItems(prev => prev.map(item => 
              item.id === uploadContext.item.id ? { ...item, waybillPath } : item
          ));
      }
      setIsUploadDialogOpen(false);
      setUploadContext(null);
  };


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

  const handleOpenItemDialog = (item: Partial<InventoryItem> | null, mode: 'new' | 'edit' | 'add-stock' = 'new') => {
    setDialogMode(mode);

    if (mode === 'new') {
        const defaultCategoryId = activeTab || inventoryCategories[0]?.id;
        setEditingItem({ ...EMPTY_INVENTORY_ITEM, inventoryCategoryId: defaultCategoryId });
        setOriginalItem(null);
    } else if (item) {
        setOriginalItem(item as InventoryItem);
        // For 'add-stock', we open the dialog with the item's info but clear the quantity to be added.
        setEditingItem({ ...item, quantity: mode === 'add-stock' ? 0 : item.quantity });
    }
    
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

    const itemId = dialogMode === 'new' ? doc(collection(db, 'inventory')).id : originalItem!.id;
    let imageUrl = originalItem?.imageUrl || editingItem.imageUrl || null;
    let invoicePath = originalItem?.invoicePath || editingItem.invoicePath || null;
    
    try {
        if (uploadFileState) {
            const imagePath = `inventory_images/${itemId}/${uploadFileState.name}`;
            await uploadFile(loggedInUser.businessId, `inventory_images/${itemId}`, uploadFileState, p => setUploadProgress(10 + p * 0.4));
            imageUrl = await getPublicUrl(loggedInUser.businessId, imagePath);
        }

        setUploadProgress(50);

        if (invoiceFileState) {
            const invoiceFilePath = `inventory_invoices/${itemId}/${invoiceFileState.name}`;
            await uploadFile(loggedInUser.businessId, `inventory_invoices/${itemId}`, invoiceFileState, p => setUploadProgress(50 + p * 0.5));
            invoicePath = invoiceFilePath;
        }
        
        setUploadProgress(100);

        const quantityToAdd = editingItem.quantity || 0;
        let finalItemData;

        if (dialogMode === 'add-stock' && originalItem) {
            const finalQuantity = (originalItem.quantity || 0) + quantityToAdd;
            finalItemData = {
                ...originalItem,
                price: editingItem.price || originalItem.price,
                imageUrl, // Use the potentially updated URL
                invoicePath, // Use the potentially updated path
                quantity: finalQuantity,
            };
        } else if (dialogMode === 'edit' && originalItem) {
            finalItemData = {
                ...originalItem,
                name: editingItem.name || "",
                quantity: editingItem.quantity || 0,
                price: editingItem.price || 0,
                inventoryCategoryId: editingItem.inventoryCategoryId || "",
                imageUrl, // Use the potentially updated URL
                invoicePath, // Use the potentially updated path
            };
        } else { // 'new' mode
            finalItemData = {
                id: itemId,
                name: editingItem.name || "",
                quantity: editingItem.quantity || 0,
                price: editingItem.price || 0,
                inventoryCategoryId: editingItem.inventoryCategoryId || "",
                imageUrl,
                invoicePath,
                businessId: loggedInUser.businessId,
            };
        }
        
        const { id, ...dataToSave } = finalItemData;

        if (dialogMode === 'new') {
            await setDoc(doc(db, 'inventory', itemId), dataToSave);
            toast({ title: "Item Created" });
        } else {
            await updateDoc(doc(db, 'inventory', itemId), dataToSave);
            toast({ title: `Item ${dialogMode === 'edit' ? 'Updated' : 'Stock Added'}` });
        }

        setIsItemDialogOpen(false);
    } catch (error: any) {
        toast({ title: "Error saving item", description: error.message, variant: "destructive" });
    } finally {
        setIsSaving(false);
        setUploadProgress(0);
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
  
  const handleBulkDelete = async () => {
    const idsToDelete = Array.from(selectedItems);
    if (idsToDelete.length === 0) return;

    const batch = writeBatch(db);
    idsToDelete.forEach(id => {
        batch.delete(doc(db, 'inventory', id));
    });

    try {
        await batch.commit();
        toast({ title: `${idsToDelete.length} item(s) deleted`, variant: "destructive" });
        setSelectedItems(new Set());
    } catch (error: any) {
        toast({ title: "Error deleting items", description: error.message, variant: "destructive" });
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

  const handlePreviewImage = async (item: InventoryItem) => {
      if (!item.imageUrl) return;
      setPreviewFile({
          url: item.imageUrl,
          name: item.name,
          type: 'image/jpeg', 
      });
      setIsPreviewDialogOpen(true);
  };
  
    const handleOpenItemPreview = (item: InventoryItem) => {
        setItemToPreview(item);
        setPreviewImageFile(null);
        setPreviewInvoiceFile(null);
        setIsItemPreviewDialogOpen(true);
    };

    const handleSavePreviewChanges = async () => {
        if (!itemToPreview || !loggedInUser?.businessId) return;
    
        const originalItem = inventory.find(i => i.id === itemToPreview.id);
        if (!originalItem) return;
    
        setIsUpdatingPreview(true);
    
        let finalImageUrl = itemToPreview.imageUrl;
        let finalInvoicePath = itemToPreview.invoicePath;
    
        try {
            // Handle Image Upload/Removal
            if (previewImageFile) {
                const imagePath = `inventory_images/${itemToPreview.id}/${previewImageFile.name}`;
                await uploadFile(loggedInUser.businessId, `inventory_images/${itemToPreview.id}`, previewImageFile, () => {});
                finalImageUrl = await getPublicUrl(loggedInUser.businessId, imagePath);
            } else if (!itemToPreview.imageUrl && originalItem.imageUrl) {
                // Image was removed
                finalImageUrl = null;
                // TODO: Add logic to delete from storage if needed
            }
    
            // Handle Invoice Upload/Removal
            if (previewInvoiceFile) {
                const invoicePath = `inventory_invoices/${itemToPreview.id}/${previewInvoiceFile.name}`;
                await uploadFile(loggedInUser.businessId, `inventory_invoices/${itemToPreview.id}`, previewInvoiceFile, () => {});
                finalInvoicePath = invoicePath;
            } else if (!itemToPreview.invoicePath && originalItem.invoicePath) {
                // Invoice was removed
                finalInvoicePath = null;
                 // TODO: Add logic to delete from storage if needed
            }
            
            await updateInventoryItem(itemToPreview.id, {
                imageUrl: finalImageUrl,
                invoicePath: finalInvoicePath
            });
    
            setItemToPreview(prev => prev ? { ...prev, imageUrl: finalImageUrl, invoicePath: finalInvoicePath } : null);
            
            toast({ title: "Item Updated" });
            setIsItemPreviewDialogOpen(false);
        } catch (error: any) {
            toast({ title: "Update Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsUpdatingPreview(false);
        }
    };

  const handleMultiUpdateSelection = (item: InventoryItem) => {
    setItemsToUpdate(prev => {
        const isSelected = prev.some(i => i.id === item.id);
        if (isSelected) {
            return prev.filter(i => i.id !== item.id);
        } else {
            return [...prev, item];
        }
    });
  };

  const handleMultiStockUpdate = async () => {
    if (itemsToUpdate.length === 0 || !loggedInUser) {
        toast({ title: "No items selected", description: "Please select items to update.", variant: "destructive" });
        return;
    }
    setIsSaving(true);
    const batch = writeBatch(db);
    const requisitionItems: RequestItem[] = [];

    for (const item of itemsToUpdate) {
        const quantityToAdd = multiUpdateQuantities[item.id] || 0;
        const newPrice = multiUpdatePrices[item.id] !== undefined ? multiUpdatePrices[item.id] : item.price;
        const invoiceFile = multiUpdateInvoices[item.id];
        let newInvoicePath = item.invoicePath;

        if (invoiceFile) {
            try {
                const invoiceFilePath = `inventory_invoices/${item.id}/${invoiceFile.name}`;
                await uploadFile(loggedInUser.businessId, `inventory_invoices/${item.id}`, invoiceFile, () => {}); // No progress tracking for now in batch
                newInvoicePath = invoiceFilePath;
            } catch (error) {
                 toast({ title: `Invoice Upload Failed`, description: `Could not upload invoice for ${item.name}.`, variant: "destructive" });
                 // Continue to update stock even if invoice fails
            }
        }
        
        if (quantityToAdd > 0) {
            const newTotalQuantity = item.quantity + quantityToAdd;
            const itemRef = doc(db, 'inventory', item.id);
            batch.update(itemRef, { 
                quantity: newTotalQuantity, 
                price: newPrice,
                invoicePath: newInvoicePath // Update invoice path
            });

            requisitionItems.push({
                id: `item_${Date.now()}_${item.id}`,
                name: item.name,
                quantity: quantityToAdd,
                price: newPrice,
                inventoryItemId: item.id
            });
        }
    }
    
    if (requisitionItems.length > 0) {
        const totalCost = requisitionItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
        const requisitionData: Omit<Request, 'id' | 'businessId'> = {
            requestedById: loggedInUser.id,
            date: new Date().toISOString(),
            status: 'Pending',
            items: requisitionItems,
            totalCost: totalCost,
            description: `Auto-generated for multiple stock update`
        };
        const newReqRef = doc(collection(db, 'requests'));
        batch.set(newReqRef, {...requisitionData, businessId: loggedInUser.businessId });
    }

    try {
        await batch.commit();
        toast({ title: "Stock Updated", description: `${itemsToUpdate.length} item(s) have been updated.` });
        setIsMultiUpdateDialogOpen(false);
        setItemsToUpdate([]);
        setMultiUpdateQuantities({});
        setMultiUpdatePrices({});
        setMultiUpdateTotalPrices({});
        setMultiUpdateInvoices({});
    } catch (error: any) {
        toast({ title: "Error updating stock", description: error.message, variant: "destructive" });
    } finally {
        setIsSaving(false);
    }
  };

  const handleOpenMoveToRequisitionDialog = (item: InventoryItem) => {
    setItemToMoveToReq(item);
    setRequisitionQuantity(1);
    setIsMoveToReqDialogOpen(true);
  };
  
  const handleConfirmMoveToRequisition = async () => {
    if (!itemToMoveToReq || requisitionQuantity <= 0 || !loggedInUser) {
        toast({ variant: 'destructive', title: 'Invalid Quantity', description: 'Please enter a valid quantity to requisition.' });
        return;
    }
    
    setIsSaving(true);
    try {
        const requisitionItem: RequestItem = {
            id: `item_${Date.now()}`,
            name: itemToMoveToReq.name,
            quantity: requisitionQuantity,
            price: itemToMoveToReq.price,
            inventoryItemId: null, // Critical: This makes it a purchase
        };

        const requisitionData: Omit<Request, 'id' | 'businessId'> & { isMovedFromStock?: boolean } = {
            requestedById: loggedInUser.id,
            date: new Date().toISOString(),
            status: 'Pending',
            items: [requisitionItem],
            totalCost: requisitionQuantity * itemToMoveToReq.price,
            description: `Purchase record for existing stock: ${itemToMoveToReq.name}`,
            isStockRequisition: false,
            isMovedFromStock: true, // Add this flag
        };

        await addRequest(requisitionData);
        toast({ title: 'Requisition Created', description: `A purchase record for ${requisitionQuantity} of ${itemToMoveToReq.name} has been created.`});

        setIsMoveToReqDialogOpen(false);
        setItemToMoveToReq(null);
    } catch (error: any) {
        toast({ title: 'Error', description: `Could not create requisition: ${error.message}`, variant: 'destructive'});
    } finally {
        setIsSaving(false);
    }
  };
  
  const handleOpenMultiMoveToReqDialog = () => {
    const selected = inStockItems.filter(item => selectedItems.has(item.id));
    if (selected.length === 0) {
        toast({ title: "No items selected", description: "Please select one or more items from the stock table.", variant: "destructive" });
        return;
    }
    setItemsToMoveToReq(selected);
    const initialQuantities: Record<string, number> = {};
    selected.forEach(item => {
        initialQuantities[item.id] = 1;
    });
    setRequisitionQuantities(initialQuantities);
    setMultiReqDescription(`Requisition for ${selected.length} item(s)`);
    setMultiReqJobId('none');
    setIsMultiMoveToReqDialogOpen(true);
  };
  
  const handleConfirmMultiMoveToRequisition = async () => {
    if (itemsToMoveToReq.length === 0 || !loggedInUser) {
        toast({ variant: 'destructive', title: 'Invalid Selection', description: 'No items selected to requisition.' });
        return;
    }

    if (!multiReqDescription) {
        toast({ variant: 'destructive', title: 'Description Required', description: 'Please provide a description for the requisition.' });
        return;
    }

    setIsSaving(true);
    try {
        const requisitionItems: RequestItem[] = itemsToMoveToReq.map(item => {
            const quantity = requisitionQuantities[item.id] || 0;
            if (quantity <= 0) {
                throw new Error(`Quantity for "${item.name}" must be greater than zero.`);
            }
            return {
                id: `item_${Date.now()}_${item.id}`,
                name: item.name,
                quantity: quantity,
                price: item.price,
                inventoryItemId: null, // Critical: This makes it a purchase request
            };
        }).filter(item => item.quantity > 0);

        if (requisitionItems.length === 0) {
             throw new Error("No items with valid quantities to requisition.");
        }

        const totalCost = requisitionItems.reduce((acc, item) => acc + item.price * item.quantity, 0);

        const requisitionData: Omit<Request, 'id' | 'businessId'> = {
            requestedById: loggedInUser.id,
            date: new Date().toISOString(),
            status: 'Pending',
            items: requisitionItems,
            totalCost: totalCost,
            description: multiReqDescription,
            isStockRequisition: false,
            isMovedFromStock: true, // Flag to indicate it originated from stock items
            jobOrderId: multiReqJobId === 'none' ? '' : multiReqJobId,
        };
        
        await addRequest(requisitionData);

        toast({ title: 'Purchase Requisition Created', description: `A purchase requisition for ${requisitionItems.length} item(s) has been created.`});
        
        setIsMultiMoveToReqDialogOpen(false);
        setItemsToMoveToReq([]);
        setRequisitionQuantities({});
        setSelectedItems(new Set());

    } catch (error: any) {
        toast({ title: 'Error', description: `Could not create requisition: ${error.message}`, variant: 'destructive'});
    } finally {
        setIsSaving(false);
    }
  };
  
  const handleMultiReqQuantityChange = (itemId: string, value: number) => {
    setRequisitionQuantities(prev => ({ ...prev, [itemId]: value }));
  };

  const getDialogTitle = () => {
    switch (dialogMode) {
      case 'new': return 'Add New Item';
      case 'edit': return 'Edit Item';
      case 'add-stock': return `Add Stock to "${originalItem?.name}"`;
      default: return 'Inventory Item';
    }
  };

  const handleMultiPriceChange = (itemId: string, field: 'unit' | 'total', value: number) => {
    const qty = multiUpdateQuantities[itemId] || 0;

    if (field === 'unit') {
        const newUnitPrice = value;
        const newTotalPrice = qty * newUnitPrice;
        setMultiUpdatePrices(prev => ({ ...prev, [itemId]: newUnitPrice }));
        setMultiUpdateTotalPrices(prev => ({ ...prev, [itemId]: newTotalPrice }));
    } else { // field === 'total'
        const newTotalPrice = value;
        const newUnitPrice = qty > 0 ? parseFloat((newTotalPrice / qty).toFixed(2)) : 0;
        setMultiUpdatePrices(prev => ({ ...prev, [itemId]: newUnitPrice }));
        setMultiUpdateTotalPrices(prev => ({ ...prev, [itemId]: newTotalPrice }));
    }
  };

  const handleMultiQuantityChange = (itemId: string, value: number) => {
    const newQuantity = value;
    const unitPrice = multiUpdatePrices[itemId] || itemsToUpdate.find(i => i.id === itemId)?.price || 0;
    const newTotalPrice = newQuantity * unitPrice;
    setMultiUpdateQuantities(prev => ({ ...prev, [itemId]: newQuantity }));
    if(multiUpdatePrices[itemId] !== undefined) {
      setMultiUpdateTotalPrices(prev => ({ ...prev, [itemId]: newTotalPrice }));
    }
  };
  
  const handleMultiInvoiceChange = (itemId: string, file: File | null) => {
    setMultiUpdateInvoices(prev => {
      const newInvoices = { ...prev };
      if (file) {
        newInvoices[itemId] = file;
      } else {
        delete newInvoices[itemId];
      }
      return newInvoices;
    });
  };

   const handleSelectionChange = (id: string, isSelected: boolean) => {
        setSelectedItems(prev => {
            const newSelection = new Set(prev);
            if (isSelected) {
                newSelection.add(id);
            } else {
                newSelection.delete(id);
            }
            return newSelection;
        });
    };

    const handleRemoveFromStockingQueue = async (requisitionId: string) => {
        try {
            await updateDoc(doc(db, "requests", requisitionId), { isPurchaseForStock: false });
            toast({ title: "Requisition Removed", description: "The requisition has been removed from the stocking queue." });
        } catch (error: any) {
            toast({ title: "Error", description: `Could not remove requisition from queue: ${error.message}`, variant: "destructive" });
        }
    };

    const handleCapturedFile = (file: File) => {
        if (cameraCaptureTarget === 'image') {
            setUploadFileState(file);
        } else if (cameraCaptureTarget === 'invoice') {
            setInvoiceFileState(file);
        }
        setCameraCaptureTarget(null);
    };


  return (
    <div className="space-y-8">
      <PageHeader title="Inventory" description="Manage your stock of items and materials." />
      
      <Card>
        <CardHeader>
            <CardTitle>Requisitions Awaiting Stocking</CardTitle>
            <CardDescription>Approved purchase requisitions waiting to be added to the inventory.</CardDescription>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Items</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {requisitionsAwaitingStocking.length > 0 ? (
                        requisitionsAwaitingStocking.map(req => (
                            <TableRow key={req.id}>
                                <TableCell>{new Date(req.date).toLocaleDateString()}</TableCell>
                                <TableCell>{req.description}</TableCell>
                                <TableCell>{req.items.length}</TableCell>
                                <TableCell className="text-right space-x-2">
                                     <Button size="sm" variant="outline" onClick={() => handleRemoveFromStockingQueue(req.id)}>
                                        <Undo2 className="mr-2 h-4 w-4" /> Remove from Queue
                                    </Button>
                                    <Button size="sm" onClick={() => handleOpenMoveRequisitionDialog(req)}>
                                        <Warehouse className="mr-2 h-4 w-4" /> Move to Inventory
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))
                    ) : (
                        <TableRow>
                            <TableCell colSpan={4} className="text-center h-24">No requisitions awaiting stocking.</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </CardContent>
      </Card>
      
      <Separator />

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <CardTitle>In Stock Items</CardTitle>
              <CardDescription>All items available in your company with a quantity greater than zero.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
                {selectedItems.size > 0 && (
                    <Button onClick={handleOpenMultiMoveToReqDialog} variant="outline" size="sm">
                        <ShoppingCart className="mr-2 h-4 w-4" /> Move to Requisition ({selectedItems.size})
                    </Button>
                )}
                {canBulkDelete && selectedItems.size > 0 && (
                     <Button onClick={handleBulkDelete} variant="destructive" size="sm">
                        <Trash2 className="mr-2 h-4 w-4" /> Delete ({selectedItems.size})
                    </Button>
                )}
                <Button onClick={() => handleOpenCategoryDialog(null)} variant="outline" size="sm"><Settings className="mr-2 h-4 w-4" />Manage Categories</Button>
                <Button onClick={() => setIsMultiUpdateDialogOpen(true)} variant="outline" size="sm" disabled={inventory.length === 0}>
                    <ShoppingCart className="mr-2 h-4 w-4" /> Update Stocks
                </Button>
                <Button onClick={() => handleOpenItemDialog(null, 'new')} size="sm" disabled={inventoryCategories.length === 0}>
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
                        </div>
                    </div>
                     {inventoryCategories.map(cat => (
                        <TabsContent key={cat.id} value={cat.id}>
                            <InventoryTable 
                                items={filteredInStockItems.filter(item => item.inventoryCategoryId === cat.id)} 
                                currency={currency}
                                selectedItems={selectedItems}
                                onSelectionChange={handleSelectionChange} 
                                onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                                onDelete={handleDeleteItem}
                                onMove={handleOpenMoveDialog}
                                onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                                onPreviewInvoice={handlePreviewInvoice}
                                onPreviewImage={handlePreviewImage}
                                onPreview={handleOpenItemPreview}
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
      
      <Separator />

      <Card>
        <CardHeader>
          <CardTitle>Out of Stock Items</CardTitle>
          <CardDescription>Items with a quantity of zero. Add stock to move them back to your main inventory.</CardDescription>
        </CardHeader>
        <CardContent>
           {inventoryCategories.length > 0 ? (
                <Tabs value={activeTab || ""} onValueChange={setActiveTab}>
                     {inventoryCategories.map(cat => (
                        <TabsContent key={`out-of-stock-${cat.id}`} value={cat.id}>
                            <InventoryTable 
                                items={filteredOutOfStockItems.filter(item => item.inventoryCategoryId === cat.id)} 
                                currency={currency}
                                selectedItems={selectedItems}
                                onSelectionChange={handleSelectionChange} 
                                onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                                onDelete={handleDeleteItem}
                                onMove={handleOpenMoveDialog}
                                onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                                onPreviewInvoice={handlePreviewInvoice}
                                onPreviewImage={handlePreviewImage}
                                onPreview={handleOpenItemPreview}
                                isOutOfStock={true}
                            />
                        </TabsContent>
                     ))}
                </Tabs>
            ) : null}
        </CardContent>
      </Card>
      
      {/* Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveItem}>
            <DialogHeader>
              <DialogTitle>{getDialogTitle()}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="item-name">Name</Label>
                <Input id="item-name" name="name" value={editingItem?.name || ''} onChange={e => setEditingItem(prev => ({...prev!, name: e.target.value}))} required disabled={dialogMode === 'add-stock'} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="item-quantity">{dialogMode === 'add-stock' ? 'Quantity to Add' : 'Quantity'}</Label>
                    <Input id="item-quantity" name="quantity" type="number" value={editingItem?.quantity || ''} onChange={handleQuantityChange} required placeholder="0" />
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
                 <Select name="inventoryCategoryId" required value={editingItem?.inventoryCategoryId} onValueChange={value => setEditingItem(prev => ({...prev!, inventoryCategoryId: value}))} disabled={dialogMode === 'add-stock'}>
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
                <div className="flex items-center gap-2">
                            {editingItem?.imageUrl && <Image src={editingItem.imageUrl} alt="Current image" width={64} height={64} className="rounded-md object-contain border p-1" />}
                            <Input id="item-image" name="image" type="file" accept="image/*" onChange={(e) => setUploadFileState(e.target.files?.[0] || null)} className="max-w-xs" />
                            <Button type="button" variant="outline" size="icon" onClick={() => { setCameraCaptureTarget('image'); setIsCameraCaptureOpen(true); }}>
                                <Camera className="h-4 w-4" />
                            </Button>
                             {editingItem?.imageUrl && (
                                <Button variant="ghost" size="sm" onClick={() => setEditingItem(p => ({...p!, imageUrl: null}))}>
                                    <Trash2 className="mr-2 h-4 w-4 text-destructive" /> Remove
                                </Button>
                            )}
                            </div>
              </div>
               <div className="space-y-2">
                <Label htmlFor="item-invoice">Item Invoice</Label>
                 <div className="flex items-center gap-2">
                    {editingItem?.invoicePath && <Button variant="outline" size="sm" type="button" onClick={() => handlePreviewInvoice(editingItem as InventoryItem)}>{editingItem.invoicePath.split('/').pop()}</Button>}
                    <Input id="item-invoice" name="invoice" type="file" onChange={(e) => setInvoiceFileState(e.target.files?.[0] || null)} className="max-w-xs" />
                    <Button type="button" variant="outline" size="icon" onClick={() => { setCameraCaptureTarget('invoice'); setIsCameraCaptureOpen(true); }}>
                        <Camera className="h-4 w-4" />
                    </Button>
                    {editingItem?.invoicePath && <Button variant="ghost" size="sm" onClick={() => setEditingItem(p => ({...p!, invoicePath: null}))}><Trash2 className="mr-2 h-4 w-4 text-destructive" /></Button>}
                </div>
              </div>
              {isSaving && <Progress value={uploadProgress} className="mt-2" />}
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
                  <DialogTitle>Move Item Category</DialogTitle>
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
      
      {/* Move to Requisition Dialog */}
        <Dialog open={isMoveToReqDialogOpen} onOpenChange={setIsMoveToReqDialogOpen}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Move to Requisition</DialogTitle>
                    <DialogDescription>Create a requisition record for an item already in stock.</DialogDescription>
                </DialogHeader>
                <div className="py-4 space-y-4">
                    <p>Item: <span className="font-semibold">{itemToMoveToReq?.name}</span></p>
                    <div className="space-y-2">
                        <Label htmlFor="req-quantity">Quantity to Requisition</Label>
                        <Input 
                            id="req-quantity" 
                            type="number" 
                            value={requisitionQuantity}
                            onChange={(e) => setRequisitionQuantity(Number(e.target.value))}
                            max={itemToMoveToReq?.quantity}
                            min={1}
                        />
                         <p className="text-xs text-muted-foreground mt-2">Available in stock: {itemToMoveToReq?.quantity}</p>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsMoveToReqDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirmMoveToRequisition} disabled={isSaving}>
                        {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Send className="mr-2 h-4 w-4"/>}
                        Create Requisition
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>

      {/* Multi-item Move to Requisition Dialog */}
      <Dialog open={isMultiMoveToReqDialogOpen} onOpenChange={setIsMultiMoveToReqDialogOpen}>
          <DialogContent className="max-w-2xl">
              <DialogHeader>
                  <DialogTitle>Move Multiple Items to Requisition</DialogTitle>
                  <DialogDescription>Create a single purchase requisition for re-ordering multiple selected stock items.</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-2">
                  <div className="space-y-2">
                      <Label htmlFor="multi-req-desc">Requisition Description</Label>
                      <Input id="multi-req-desc" value={multiReqDescription} onChange={(e) => setMultiReqDescription(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                      <Label htmlFor="multi-req-job">Job Association (Optional)</Label>
                      <Select value={multiReqJobId} onValueChange={setMultiReqJobId}>
                          <SelectTrigger id="multi-req-job"><SelectValue /></SelectTrigger>
                          <SelectContent>
                              <SelectItem value="none">None</SelectItem>
                              {jobOrders.map(jo => (
                                  <SelectItem key={jo.id} value={jo.id}>#{jo.jobOrderNumber} - {jo.customerName}</SelectItem>
                              ))}
                          </SelectContent>
                      </Select>
                  </div>
                  <Separator />
                  <h4 className="font-medium">Items to Requisition</h4>
                  <div className="space-y-3">
                      {itemsToMoveToReq.map(item => (
                          <div key={item.id} className="grid grid-cols-3 gap-4 items-start p-3 border rounded-md">
                              <div className="col-span-2">
                                <p className="font-medium truncate">{item.name}</p>
                                <p className="text-xs text-muted-foreground">Available: {item.quantity}</p>
                              </div>
                              <div className="space-y-1">
                                  <Label htmlFor={`req-qty-${item.id}`} className="text-xs">Re-order Qty</Label>
                                  <Input
                                      id={`req-qty-${item.id}`}
                                      type="number"
                                      value={requisitionQuantities[item.id] || 1}
                                      onChange={(e) => handleMultiReqQuantityChange(item.id, Number(e.target.value))}
                                      min={1}
                                      className="h-8"
                                  />
                              </div>
                          </div>
                      ))}
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsMultiMoveToReqDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleConfirmMultiMoveToRequisition} disabled={isSaving}>
                      {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Send className="mr-2 h-4 w-4"/>}
                      Create Requisition
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>


      {/* Multiple Stock Update Dialog */}
      <Dialog open={isMultiUpdateDialogOpen} onOpenChange={setIsMultiUpdateDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Multiple Stock Update</DialogTitle>
            <DialogDescription>Select items from your inventory to update their stock levels and prices.</DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start">
                  <PlusCircle className="mr-2 h-4 w-4" /> Select Items...
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                <Command>
                  <CommandInput placeholder="Search inventory..." />
                  <CommandList>
                    <CommandEmpty>No items found.</CommandEmpty>
                    <CommandGroup>
                      {inventory.map((item) => (
                        <CommandItem
                          key={item.id}
                          onSelect={() => handleMultiUpdateSelection(item)}
                        >
                          {itemsToUpdate.some(i => i.id === item.id) ? (
                            <div className="mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary bg-primary text-primary-foreground">
                              <Check className="h-4 w-4" />
                            </div>
                          ) : (
                            <div className="mr-2 h-4 w-4 rounded-sm border border-primary" />
                          )}
                          {item.name}
                          <span className="ml-auto text-xs text-muted-foreground">({item.quantity} in stock)</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <div className="space-y-2">
              <h4 className="font-medium">Selected Items</h4>
              {itemsToUpdate.length > 0 ? (
                <ScrollArea className="h-64 pr-4">
                    <div className="space-y-3">
                    {itemsToUpdate.map((item) => (
                        <div key={item.id} className="grid grid-cols-12 gap-2 items-start p-3 border rounded-md">
                            <span className="col-span-12 sm:col-span-3 truncate font-medium pt-2">{item.name}</span>
                            <div className="col-span-6 sm:col-span-2 space-y-1">
                                <Label htmlFor={`qty-${item.id}`} className="text-xs">Qty to Add</Label>
                                <Input
                                    id={`qty-${item.id}`}
                                    type="number"
                                    placeholder="0"
                                    className="h-8"
                                    value={multiUpdateQuantities[item.id] || ''}
                                    onChange={(e) => handleMultiQuantityChange(item.id, Number(e.target.value))}
                                />
                            </div>
                            <div className="col-span-6 sm:col-span-3 space-y-1">
                                <Label htmlFor={`price-${item.id}`} className="text-xs">New Unit Price</Label>
                                <Input
                                    id={`price-${item.id}`}
                                    type="number"
                                    step="0.01"
                                    placeholder={item.price.toFixed(2)}
                                    className="h-8"
                                    value={multiUpdatePrices[item.id] ?? item.price}
                                    onChange={(e) => handleMultiPriceChange(item.id, 'unit', Number(e.target.value))}
                                />
                            </div>
                             <div className="col-span-10 sm:col-span-3 space-y-1">
                                <Label htmlFor={`total-price-${item.id}`} className="text-xs">Total Price</Label>
                                <Input
                                    id={`total-price-${item.id}`}
                                    type="number"
                                    step="0.01"
                                    className="h-8"
                                    value={multiUpdateTotalPrices[item.id] ?? ''}
                                    onChange={(e) => handleMultiPriceChange(item.id, 'total', Number(e.target.value))}
                                />
                            </div>
                            <div className="col-span-12 sm:col-span-11 sm:col-start-4 space-y-1">
                                <Label htmlFor={`invoice-${item.id}`} className="text-xs">Invoice</Label>
                                <Input
                                    id={`invoice-${item.id}`}
                                    type="file"
                                    className="h-8"
                                    onChange={(e) => handleMultiInvoiceChange(item.id, e.target.files ? e.target.files[0] : null)}
                                />
                            </div>
                            <div className="col-span-2 sm:col-span-1 text-right">
                                <Button variant="ghost" size="icon" className="h-7 w-7 mt-5" onClick={() => handleMultiUpdateSelection(item)}>
                                    <XCircle className="h-4 w-4 text-destructive" />
                                </Button>
                            </div>
                        </div>
                    ))}
                    </div>
                </ScrollArea>
              ) : (
                <div className="h-24 flex items-center justify-center text-sm text-muted-foreground border rounded-md">
                  No items selected yet.
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsMultiUpdateDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleMultiStockUpdate} disabled={isSaving || itemsToUpdate.length === 0}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save & Create Requisition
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
        
        {/* Confirm Move Requisition Dialog */}
        <Dialog open={isConfirmMoveDialogOpen} onOpenChange={setIsConfirmMoveDialogOpen}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>Move Requisition to Inventory</DialogTitle>
                    <DialogDescription>
                        Confirm quantities, prices, and upload documents before adding items to your main inventory.
                    </DialogDescription>
                </DialogHeader>
                <ScrollArea className="max-h-[60vh]">
                <div className="py-4 space-y-4 pr-6">
                    {movingItems.map(item => (
                        <div key={item.id} className="space-y-4 p-4 border rounded-lg">
                            <h4 className="font-semibold">{item.name}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor={`move-qty-${item.id}`}>Quantity</Label>
                                    <Input
                                        id={`move-qty-${item.id}`}
                                        type="number"
                                        value={item.quantity}
                                        onChange={(e) => handleMovingItemChange(item.id, 'quantity', Number(e.target.value))}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`move-price-${item.id}`}>Unit Price</Label>
                                    <Input
                                        id={`move-price-${item.id}`}
                                        type="number"
                                        step="0.01"
                                        value={item.price}
                                        onChange={(e) => handleMovingItemChange(item.id, 'price', Number(e.target.value))}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`move-total-${item.id}`}>Total Price</Label>
                                    <Input
                                        id={`move-total-${item.id}`}
                                        type="number"
                                        step="0.01"
                                        value={(item.price * item.quantity).toFixed(2)}
                                        onChange={(e) => handleMovingItemTotalPriceChange(item.id, Number(e.target.value))}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor={`move-category-${item.id}`}>Category</Label>
                                <Select value={item.inventoryCategoryId} onValueChange={(value) => handleMovingItemChange(item.id, 'inventoryCategoryId', value)}>
                                    <SelectTrigger><SelectValue placeholder="Select category..." /></SelectTrigger>
                                    <SelectContent>
                                        {inventoryCategories.map(cat => (
                                            <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor={`move-waybill-${item.id}`}>Incoming Waybill (Required)</Label>
                                     <Button
                                        id={`move-waybill-${item.id}`}
                                        variant="outline"
                                        type="button"
                                        className="w-full justify-start"
                                        onClick={() => requisitionToMove && handleOpenWaybillUpload(item, requisitionToMove)}
                                    >
                                        <UploadCloud className="mr-2 h-4 w-4" />
                                        {item.waybillPath ? item.waybillPath.split('/').pop() : 'Upload Waybill'}
                                    </Button>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor={`move-image-${item.id}`}>Item Image</Label>
                                    <Input 
                                      id={`move-image-${item.id}`} 
                                      type="file" 
                                      accept="image/*"
                                      onChange={(e) => setMovingItems(prev => prev.map(i => i.id === item.id ? {...i, imageFile: e.target.files ? e.target.files[0] : null} : i))}
                                    />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
                </ScrollArea>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setIsConfirmMoveDialogOpen(false)}>Cancel</Button>
                    <Button onClick={handleConfirmMoveRequisition} disabled={isSaving}>
                        {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Confirm & Move
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        
      {/* Item Preview Dialog */}
      <Dialog open={isItemPreviewDialogOpen} onOpenChange={setIsItemPreviewDialogOpen}>
        <DialogContent className="sm:max-w-md">
            <DialogHeader>
                <DialogTitle>Item Details</DialogTitle>
                <DialogDescription>Preview and manage files for {itemToPreview?.name}</DialogDescription>
            </DialogHeader>
            {itemToPreview && (
                <div className="py-4 space-y-4">
                    <div className="space-y-1 text-sm">
                        <p><span className="font-semibold text-muted-foreground">Name:</span> {itemToPreview.name}</p>
                        <p><span className="font-semibold text-muted-foreground">Category:</span> {inventoryCategories.find(c => c.id === itemToPreview.inventoryCategoryId)?.name || 'N/A'}</p>
                        <p><span className="font-semibold text-muted-foreground">Quantity:</span> {itemToPreview.quantity}</p>
                        <p><span className="font-semibold text-muted-foreground">Unit Price:</span> {currency}{itemToPreview.price.toFixed(2)}</p>
                        <p><span className="font-semibold text-muted-foreground">Total Value:</span> {currency}{(itemToPreview.quantity * itemToPreview.price).toFixed(2)}</p>
                    </div>

                    <Separator />
                     <div className="space-y-4">
                        <h4 className="font-medium">Manage Files</h4>
                        <div className="space-y-2">
                            <Label>Item Image</Label>
                            {itemToPreview.imageUrl ? (
                                <div className="flex items-center gap-2">
                                    <div className="relative w-16 h-16 rounded-md overflow-hidden bg-muted border">
                                    <Image src={itemToPreview.imageUrl} alt={itemToPreview.name} fill className="object-contain" />
                                    </div>
                                    <Button variant="destructive" size="sm" onClick={() => setItemToPreview(prev => prev ? {...prev, imageUrl: null} : null)}>Remove</Button>
                                </div>
                            ) : (
                                <Input type="file" accept="image/*" onChange={(e) => setPreviewImageFile(e.target.files?.[0] || null)} />
                            )}
                        </div>
                        <div className="space-y-2">
                            <Label>Invoice Document</Label>
                            {itemToPreview.invoicePath ? (
                                <div className="flex items-center gap-2">
                                    <Button variant="outline" className="flex-1 justify-start truncate" onClick={() => handlePreviewInvoice(itemToPreview)}>
                                        <FileIcon className="mr-2 h-4 w-4" /> {itemToPreview.invoicePath.split('/').pop()}
                                    </Button>
                                    <Button variant="destructive" size="sm" onClick={() => setItemToPreview(prev => prev ? {...prev, invoicePath: null} : null)}>Remove</Button>
                                </div>
                            ) : (
                                <Input type="file" onChange={(e) => setPreviewInvoiceFile(e.target.files?.[0] || null)} />
                            )}
                        </div>
                    </div>
                </div>
            )}
            <DialogFooter>
                <Button variant="outline" onClick={() => setIsItemPreviewDialogOpen(false)}>Close</Button>
                <Button onClick={handleSavePreviewChanges} disabled={isUpdatingPreview}>
                    {isUpdatingPreview ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Save className="mr-2 h-4 w-4" />}
                    Save Changes
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
        
        {uploadContext && (
            <DocumentUploadDialog
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                requisition={uploadContext.requisition}
                onUploadComplete={handleWaybillUploadComplete}
            />
        )}

        <CameraCaptureDialog
            open={isCameraCaptureOpen}
            onOpenChange={setIsCameraCaptureOpen}
            onCapture={handleCapturedFile}
        />
    </div>
  );
}

// Minimal Avatar components for this page to avoid extra imports if not needed elsewhere
const Avatar = ({ children, className, onClick }: { children: React.ReactNode, className?: string, onClick?: () => void }) => (
    <div className={`relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full ${className}`} onClick={onClick}>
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
