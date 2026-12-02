"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import { PageHeader } from "@/components/page-header";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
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
import { Badge } from "@/components/ui/badge";
import { MoreHorizontal, PlusCircle, Edit, Trash2, Search, Download, Settings, Upload, Loader2, Package, FileUp, File as FileIcon, ExternalLink, PackagePlus, ShoppingCart, XCircle, Check, Warehouse, UploadCloud, Undo2, Send, Eye, ImageIcon, Save, Camera, LayoutGrid, List, AlertTriangle, UserCheck, TrendingDown, RefreshCw, Clock, CheckCircle, Store, ChevronsUpDown, Paperclip, Boxes, FileSpreadsheet, FileText, Folder, Landmark, X, Layers } from "lucide-react";
import { format } from "date-fns";
import { Switch } from "@/components/ui/switch";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { FileManagerPickerModal, SelectedFileReference } from "@/components/file-manager-picker-modal";
import { AddMultipleInventoryItemsDialog } from "@/components/add-multiple-inventory-items-dialog";
import { StockInAndIssueDialog } from "@/components/stock-in-and-issue-dialog";
import { combineUploadedFiles } from "@/lib/pdf-merge-utils";
import { syncRequestItemsWithInventory } from "@/lib/inventory-reversal-utils";
import { MonthlyStockUsageAuditModal } from "@/components/monthly-stock-usage-audit-modal";
import { downloadInventoryTemplate, exportInventoryToCSV } from "@/components/inventory-import-modal";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { hasActionPermission } from "@/lib/permissions";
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
import { InventoryItem, InventoryCategory, Request, RequestItem, DocumentReference, PaymentStatus, Payment, Supplier } from "@/lib/types";
import { SUPPORTED_CURRENCIES, getCurrencySymbol, convertToBaseCurrency } from "@/lib/currency";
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
import { Textarea } from "@/components/ui/textarea";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { cn, sanitizeFirestoreData } from "@/lib/utils";


const EMPTY_INVENTORY_ITEM: Partial<InventoryItem> = {
  name: "",
  quantity: 1,
  price: 0,
  currency: "NGN",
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
    exchangeRates,
    selectedItems,
    onSelectionChange,
    onEdit, 
    onDelete, 
    onMove,
    onMoveToRequisition,
    onPreviewInvoice,
    onPreviewImage,
    onPreview,
    onGenerateRestock,
    onToggleAssetType,
    isFixedAssetView,
    isOutOfStock,
    categories = []
}: { 
    items: InventoryItem[], 
    currency: string, 
    exchangeRates?: Record<string, number>,
    categories?: InventoryCategory[],
    selectedItems: Set<string>,
    onSelectionChange: (id: string, isSelected: boolean) => void,
    onEdit: (item: InventoryItem, mode: 'edit' | 'add-stock') => void, 
    onDelete: (id: string) => void, 
    onMove: (item: InventoryItem) => void,
    onMoveToRequisition: (item: InventoryItem) => void,
    onPreviewInvoice: (item: InventoryItem) => void,
    onPreviewImage: (item: InventoryItem) => void,
    onPreview: (item: InventoryItem) => void,
    onGenerateRestock?: (item: InventoryItem) => void,
    onToggleAssetType?: (item: InventoryItem) => void,
    isFixedAssetView?: boolean,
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
                    <TableCell className="font-medium">
                        <div className="flex flex-col gap-0.5">
                            <div className="flex items-center gap-2">
                                <span>{item.name}</span>
                                {isFixedAssetView && (
                                    <Badge variant="secondary" className="text-[10px] bg-indigo-100 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-200">
                                        Fixed Asset
                                    </Badge>
                                )}
                            </div>
                            {categories && categories.length > 0 && (
                                <span className="text-[11px] text-muted-foreground font-normal">
                                    {categories.find(c => c.id === item.inventoryCategoryId)?.name || "Uncategorized"}
                                </span>
                            )}
                        </div>
                    </TableCell>
                    <TableCell className="text-right">
                        <div>{getCurrencySymbol(item.currency || currency)}{(item.price || 0).toFixed(2)}</div>
                        {item.currency && item.currency !== currency && (
                            <div className="text-[10px] text-muted-foreground font-mono">
                                ≈ {getCurrencySymbol(currency)}{convertToBaseCurrency(item.price || 0, item.currency, currency, exchangeRates, item.exchangeRate).baseAmount.toFixed(2)}
                            </div>
                        )}
                    </TableCell>
                    <TableCell className="text-right">
                        {item.quantity < 0 ? (
                            <Badge variant="destructive" className="bg-rose-600 text-white font-mono font-bold text-xs">
                                Deficit: {item.quantity}
                            </Badge>
                        ) : item.quantity === 0 ? (
                            <Badge variant="outline" className="border-rose-300 text-rose-700 bg-rose-50 text-[11px]">
                                0 in stock
                            </Badge>
                        ) : (
                            <span className="font-semibold">{item.quantity}</span>
                        )}
                    </TableCell>
                    <TableCell>
                        {item.invoicePath ? (
                             <Button variant="outline" size="sm" onClick={() => onPreviewInvoice(item)}>
                                <FileIcon className="mr-2 h-4 w-4" /> View
                            </Button>
                        ) : (
                            <span className="text-xs text-muted-foreground">N/A</span>
                        )}
                    </TableCell>
                    <TableCell className="text-right">
                        <div className={cn(item.quantity < 0 && "text-rose-600 font-semibold")}>
                            {getCurrencySymbol(item.currency || currency)}{((item.price || 0) * (item.quantity || 0)).toFixed(2)}
                        </div>
                        {item.currency && item.currency !== currency && (
                            <div className="text-[10px] text-muted-foreground font-mono">
                                ≈ {getCurrencySymbol(currency)}{convertToBaseCurrency((item.price || 0) * (item.quantity || 0), item.currency, currency, exchangeRates, item.exchangeRate).baseAmount.toFixed(2)}
                            </div>
                        )}
                    </TableCell>
                    <TableCell className="text-right">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                        <Button aria-haspopup="true" size="icon" variant="ghost">
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => onEdit(item, 'add-stock')}><PackagePlus className="mr-2 h-4 w-4" /> {isFixedAssetView ? 'Add Units' : 'Add Stock'}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onEdit(item, 'edit')}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        {onToggleAssetType && (
                            <DropdownMenuItem onClick={() => onToggleAssetType(item)}>
                                <Warehouse className="mr-2 h-4 w-4 text-indigo-600" />
                                {isFixedAssetView ? "Move to Store Stock (Current Asset)" : "Move to Fixed Assets (Non-Current)"}
                            </DropdownMenuItem>
                        )}
                        {onGenerateRestock && (
                            <DropdownMenuItem onClick={() => onGenerateRestock(item)}>
                                <PackagePlus className="mr-2 h-4 w-4 text-blue-600" /> {isFixedAssetView ? 'Generate Asset Purchase Requisition' : 'Generate Restock Requisition'}
                            </DropdownMenuItem>
                        )}
                        {!isFixedAssetView && (
                            <DropdownMenuItem onClick={() => onMove(item)}><Package className="mr-2 h-4 w-4" /> Move Category</DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => onMoveToRequisition(item)}><Send className="mr-2 h-4 w-4 text-emerald-600"/> Generate Issuance Requisition</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onPreview(item)}>
                            <Eye className="mr-2 h-4 w-4" /> Preview Item
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(item.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    </TableCell>
                </TableRow>
                ))
            ) : (
                <TableRow><TableCell colSpan={8} className="h-24 text-center">{isFixedAssetView ? 'No company fixed assets found.' : 'No items in this category.'}</TableCell></TableRow>
            )}
            </TableBody>
        </Table>
    </div>
)};

const InventoryGrid = ({ 
    items, 
    currency, 
    exchangeRates,
    categories = [],
    selectedItems,
    onSelectionChange,
    onEdit, 
    onDelete, 
    onMove,
    onMoveToRequisition,
    onPreviewInvoice,
    onPreviewImage,
    onPreview,
    onGenerateRestock,
    onToggleAssetType,
    isFixedAssetView,
    isOutOfStock 
}: { 
    items: InventoryItem[], 
    currency: string, 
    exchangeRates?: Record<string, number>,
    categories?: InventoryCategory[],
    selectedItems: Set<string>,
    onSelectionChange: (id: string, isSelected: boolean) => void,
    onEdit: (item: InventoryItem, mode: 'edit' | 'add-stock') => void, 
    onDelete: (id: string) => void, 
    onMove: (item: InventoryItem) => void,
    onMoveToRequisition: (item: InventoryItem) => void,
    onPreviewInvoice: (item: InventoryItem) => void,
    onPreviewImage: (item: InventoryItem) => void,
    onPreview: (item: InventoryItem) => void,
    onGenerateRestock?: (item: InventoryItem) => void,
    onToggleAssetType?: (item: InventoryItem) => void,
    isFixedAssetView?: boolean,
    isOutOfStock?: boolean;
}) => {
    const isAllSelected = items.length > 0 && items.every(item => selectedItems.has(item.id));
    
    const handleSelectAll = (isChecked: boolean) => {
        items.forEach(item => onSelectionChange(item.id, isChecked));
    };

    if (items.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground border rounded-xl bg-muted/10">
                <Package className="h-10 w-10 text-muted-foreground/50 mb-2" />
                <p className="font-semibold text-foreground">No items in this category.</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">No items matching your search or active filter were found.</p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {/* Grid Select-All Bar */}
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-muted/40 border text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                    <Checkbox
                        id={`grid-select-all-${isOutOfStock ? 'out' : 'in'}`}
                        checked={isAllSelected}
                        onCheckedChange={(val) => handleSelectAll(Boolean(val))}
                        aria-label="Select all items in grid"
                    />
                    <label 
                        htmlFor={`grid-select-all-${isOutOfStock ? 'out' : 'in'}`}
                        className="cursor-pointer font-medium select-none text-foreground"
                    >
                        Select All in Category ({items.length} {items.length === 1 ? 'item' : 'items'})
                    </label>
                </div>
                {selectedItems.size > 0 && (
                    <span className="font-semibold text-primary">
                        {items.filter(i => selectedItems.has(i.id)).length} selected
                    </span>
                )}
            </div>

            {/* Product Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {items.map((item) => {
                    const isSelected = selectedItems.has(item.id);
                    const cat = categories.find(c => c.id === item.inventoryCategoryId);
                    const totalVal = item.price * item.quantity;

                    return (
                        <div
                            key={item.id}
                            className={cn(
                                "group relative flex flex-col justify-between p-4 rounded-xl border bg-card text-card-foreground shadow-xs transition-all duration-200 hover:shadow-md",
                                isSelected
                                    ? "border-primary ring-2 ring-primary/20 bg-primary/[0.02]"
                                    : "border-border hover:border-primary/40",
                                isOutOfStock && "opacity-85 bg-muted/20"
                            )}
                        >
                            <div>
                                {/* Top Row: Checkbox, Category Badge, Stock Status */}
                                <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Checkbox
                                            checked={isSelected}
                                            onCheckedChange={(checked) => onSelectionChange(item.id, Boolean(checked))}
                                            aria-label={`Select ${item.name}`}
                                        />
                                        <span className="text-[11px] font-medium text-muted-foreground truncate max-w-[110px] bg-muted/60 px-2 py-0.5 rounded-md">
                                            {cat?.name || "Uncategorized"}
                                        </span>
                                    </div>
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            "text-[10px] font-semibold border-0 px-2 py-0.5 shrink-0",
                                            item.quantity > 5
                                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                                : item.quantity > 0
                                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                                : item.quantity < 0
                                                ? "bg-rose-600 text-white font-bold"
                                                : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                        )}
                                    >
                                        {item.quantity > 0 ? `${item.quantity} in stock` : item.quantity < 0 ? `Deficit: ${item.quantity} (Needs Restock)` : "Out of stock (0)"}
                                    </Badge>
                                </div>

                                {/* Thumbnail Area */}
                                <div
                                    onClick={() => item.imageUrl ? onPreviewImage(item) : onPreview(item)}
                                    className="h-36 w-full rounded-lg bg-muted/40 border flex items-center justify-center overflow-hidden mb-3 relative group-hover:bg-muted/60 transition-colors cursor-pointer"
                                    title="Click to view image"
                                >
                                    {item.imageUrl ? (
                                        <img
                                            src={item.imageUrl}
                                            alt={item.name}
                                            className="h-full w-full object-contain p-2 group-hover:scale-105 transition-transform duration-200"
                                        />
                                    ) : (
                                        <div className="flex flex-col items-center justify-center text-muted-foreground/60">
                                            <Package className="h-10 w-10 stroke-[1.5] mb-1" />
                                            <span className="text-[10px] text-muted-foreground font-medium">No Image</span>
                                        </div>
                                    )}

                                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                        <div className="bg-background/90 text-foreground text-[11px] font-medium px-2.5 py-1 rounded-md shadow-xs flex items-center gap-1.5 backdrop-blur-xs">
                                            <Eye className="h-3.5 w-3.5" /> Preview
                                        </div>
                                    </div>
                                </div>

                                {/* Item Name */}
                                <h4
                                    className="text-sm font-semibold text-foreground leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-primary transition-colors cursor-pointer"
                                    onClick={() => onPreview(item)}
                                    title={item.name}
                                >
                                    {item.name}
                                </h4>

                                {/* Price & Stock Stats */}
                                <div className="mt-2.5 pt-2 border-t space-y-1.5 text-xs">
                                    <div className="flex justify-between items-center text-muted-foreground">
                                        <span>Unit Price:</span>
                                        <div className="text-right">
                                            <span className="font-bold text-foreground">
                                                {getCurrencySymbol(item.currency || currency)}{(item.price || 0).toFixed(2)}
                                            </span>
                                            {item.currency && item.currency !== currency && (
                                                <div className="text-[10px] text-muted-foreground font-mono">
                                                    ≈ {getCurrencySymbol(currency)}{convertToBaseCurrency(item.price || 0, item.currency, currency, exchangeRates, item.exchangeRate).baseAmount.toFixed(2)}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-center text-muted-foreground">
                                        <span>Quantity:</span>
                                        <span className={cn(
                                            "font-semibold",
                                            item.quantity < 0 ? "text-rose-600 font-bold" : item.quantity === 0 ? "text-amber-600 font-semibold" : "text-foreground"
                                        )}>
                                            {item.quantity < 0 ? `Deficit: ${item.quantity}` : `${item.quantity} units`}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center text-muted-foreground">
                                        <span>Total Value:</span>
                                        <div className="text-right">
                                            <span className="font-bold text-primary">
                                                {getCurrencySymbol(item.currency || currency)}{totalVal.toFixed(2)}
                                            </span>
                                            {item.currency && item.currency !== currency && (
                                                <div className="text-[10px] text-muted-foreground font-mono">
                                                    ≈ {getCurrencySymbol(currency)}{convertToBaseCurrency(totalVal, item.currency, currency, exchangeRates, item.exchangeRate).baseAmount.toFixed(2)}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    {item.invoicePath && (
                                        <div className="flex justify-between items-center pt-1 border-t text-muted-foreground">
                                            <span className="text-[11px]">Invoice:</span>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-1.5 text-[11px] text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 gap-1"
                                                onClick={() => onPreviewInvoice(item)}
                                            >
                                                <FileIcon className="h-3 w-3" /> View
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Card Footer Actions */}
                            <div className="pt-3 border-t mt-3 flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1">
                                    {item.quantity <= 0 ? (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2 text-xs gap-1 border-blue-300 text-blue-700 bg-blue-50/50 hover:bg-blue-100 dark:bg-blue-950/30 font-semibold"
                                            onClick={() => onGenerateRestock ? onGenerateRestock(item) : onEdit(item, 'add-stock')}
                                            title="Generate Restock Requisition"
                                        >
                                            <PackagePlus className="h-3.5 w-3.5 text-blue-600" />
                                            <span>Restock</span>
                                        </Button>
                                    ) : (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2 text-xs gap-1 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300 dark:hover:bg-emerald-950/30"
                                            onClick={() => onEdit(item, 'add-stock')}
                                            title="Add stock"
                                        >
                                            <PackagePlus className="h-3.5 w-3.5" />
                                            <span>Stock</span>
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-8 px-2 text-xs gap-1 hover:bg-primary/5 hover:text-primary"
                                        onClick={() => onEdit(item, 'edit')}
                                        title="Edit item"
                                    >
                                        <Edit className="h-3.5 w-3.5" />
                                        <span>Edit</span>
                                    </Button>
                                </div>

                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8">
                                            <MoreHorizontal className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                        <DropdownMenuItem onClick={() => onEdit(item, 'add-stock')}>
                                            <PackagePlus className="mr-2 h-4 w-4" /> {isFixedAssetView ? 'Add Units' : 'Add Stock'}
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => onEdit(item, 'edit')}>
                                            <Edit className="mr-2 h-4 w-4" /> Edit
                                        </DropdownMenuItem>
                                        {onToggleAssetType && (
                                            <DropdownMenuItem onClick={() => onToggleAssetType(item)}>
                                                <Warehouse className="mr-2 h-4 w-4 text-indigo-600" />
                                                {isFixedAssetView ? "Move to Store Stock (Current Asset)" : "Move to Fixed Assets (Non-Current)"}
                                            </DropdownMenuItem>
                                        )}
                                        {onGenerateRestock && (
                                            <DropdownMenuItem onClick={() => onGenerateRestock(item)}>
                                                <PackagePlus className="mr-2 h-4 w-4 text-blue-600" /> {isFixedAssetView ? 'Generate Asset Purchase Requisition' : 'Generate Restock Requisition'}
                                            </DropdownMenuItem>
                                        )}
                                        {!isFixedAssetView && (
                                            <DropdownMenuItem onClick={() => onMove(item)}>
                                                <Package className="mr-2 h-4 w-4" /> Move Category
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuItem onClick={() => onMoveToRequisition(item)}>
                                            <Send className="mr-2 h-4 w-4 text-emerald-600"/> Generate Issuance Requisition
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => onPreview(item)}>
                                            <Eye className="mr-2 h-4 w-4" /> Preview Item
                                        </DropdownMenuItem>
                                        {item.invoicePath && (
                                            <DropdownMenuItem onClick={() => onPreviewInvoice(item)}>
                                                <FileIcon className="mr-2 h-4 w-4" /> View Invoice
                                            </DropdownMenuItem>
                                        )}
                                        {item.imageUrl && (
                                            <DropdownMenuItem onClick={() => onPreviewImage(item)}>
                                                <ImageIcon className="mr-2 h-4 w-4" /> View Image
                                            </DropdownMenuItem>
                                        )}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem className="text-destructive" onClick={() => onDelete(item.id)}>
                                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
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
  const { inventory, inventoryCategories, loggedInUser, currency, exchangeRates, addInventoryCategory, updateInventoryCategory, deleteInventoryCategory, requests, moveRequisitionToInventory, addRequest, updateInventoryItem, jobOrders, users, suppliers, expenseCategories, paymentTypes, addSupplier, departments } = useSettings();
  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [isAddMultipleItemsOpen, setIsAddMultipleItemsOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'new' | 'edit' | 'add-stock'>('new');

  const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
  const canManageInventory = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_INVENTORY', userRole), [loggedInUser, userRole]);
  
  const [editingItem, setEditingItem] = useState<Partial<InventoryItem>>(EMPTY_INVENTORY_ITEM);
  const [originalItem, setOriginalItem] = useState<InventoryItem | null>(null);
  const [totalPrice, setTotalPrice] = useState(0);
  const [singleAcquisitionSource, setSingleAcquisitionSource] = useState<
    'OPENING_STOCK' | 'DIRECT_PURCHASE_PAID' | 'DIRECT_PURCHASE_UNPAID'
  >('OPENING_STOCK');
  const [singleVendorName, setSingleVendorName] = useState<string>('');
  const [singleVendorId, setSingleVendorId] = useState<string>('');
  const [singleVendorPopoverOpen, setSingleVendorPopoverOpen] = useState(false);
  const [singleVendorSearch, setSingleVendorSearch] = useState('');
  const [singlePaymentMethod, setSinglePaymentMethod] = useState<string>('Bank Transfer');

  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<InventoryCategory> | null>(null);

  const [isMoveItemDialogOpen, setIsMoveItemDialogOpen] = useState(false);
  const [itemToMove, setItemToMove] = useState<InventoryItem | null>(null);
  const [destinationCategoryId, setDestinationCategoryId] = useState<string>('');
  const [inventoryItemToDelete, setInventoryItemToDelete] = useState<InventoryItem | null>(null);
  const [isBulkDeleteInventoryOpen, setIsBulkDeleteInventoryOpen] = useState(false);

  const promptDeleteItem = (itemId: string) => {
    const item = inventory.find(i => i.id === itemId);
    if (item) {
      setInventoryItemToDelete(item);
    } else {
      handleDeleteItem(itemId);
    }
  };
  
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
  const [outOfStockActiveTab, setOutOfStockActiveTab] = useState<string>("all");
  const [outOfStockSearchTerm, setOutOfStockSearchTerm] = useState<string>("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("inventory_view_mode");
      if (saved === "grid" || saved === "list") {
        setViewMode(saved as "grid" | "list");
      }
    } catch {}
  }, []);

  const handleSetViewMode = (mode: "grid" | "list") => {
    setViewMode(mode);
    try {
      localStorage.setItem("inventory_view_mode", mode);
    } catch {}
  };
  const { toast } = useToast();
  
  const [isSaving, setIsSaving] = useState(false);
  const [uploadFileState, setUploadFileState] = useState<File | null>(null);
  const [invoiceFileState, setInvoiceFileState] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ item: MovingItem, requisition: Request } | null>(null);


  const [isItemPreviewDialogOpen, setIsItemPreviewDialogOpen] = useState(false);
  const [itemToPreview, setItemToPreview] = useState<InventoryItem | null>(null);

  const [previewImageFile, setPreviewImageFile] = useState<File | null>(null);
  const [previewInvoiceFile, setPreviewInvoiceFile] = useState<File | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);

  const [isCameraCaptureOpen, setIsCameraCaptureOpen] = useState(false);
  const [cameraCaptureTarget, setCameraCaptureTarget] = useState<'image' | 'invoice' | null>(null);

  const [isFmPickerOpen, setIsFmPickerOpen] = useState(false);
  const [fmPickerTarget, setFmPickerTarget] = useState<'image' | 'invoice' | null>(null);

  const handleFmFileConfirm = (selectedFiles: SelectedFileReference[]) => {
    if (selectedFiles.length === 0) return;
    const file = selectedFiles[0];

    if (fmPickerTarget === 'invoice') {
      if (itemToPreview) {
        setItemToPreview(prev => prev ? { ...prev, invoicePath: file.path } : null);
      } else {
        setEditingItem(prev => ({ ...prev, invoicePath: file.path }));
      }
      toast({ title: "Invoice Linked", description: `Linked "${file.name}" from File Manager.` });
    } else if (fmPickerTarget === 'image') {
      if (itemToPreview) {
        setItemToPreview(prev => prev ? { ...prev, imageUrl: file.url } : null);
      } else {
        setEditingItem(prev => ({ ...prev, imageUrl: file.url }));
      }
      toast({ title: "Image Linked", description: `Linked "${file.name}" from File Manager.` });
    }
    setIsFmPickerOpen(false);
    setFmPickerTarget(null);
  };

  // Requisition Creation State (from inventory items)
  const [isCreateRequisitionDialogOpen, setIsCreateRequisitionDialogOpen] = useState(false);
  const [requisitionFormData, setRequisitionFormData] = useState<Partial<Request> | null>(null);
  const [reqApprovalMode, setReqApprovalMode] = useState<"ALREADY_APPROVED" | "PENDING_APPROVAL">("PENDING_APPROVAL");
  const [reqApprovedById, setReqApprovedById] = useState<string>("");
  const [reqIsDirectAmount, setReqIsDirectAmount] = useState<boolean>(false);
  const [reqVendorPopoverOpen, setReqVendorPopoverOpen] = useState(false);
  const [reqVendorSearch, setReqVendorSearch] = useState("");
  const [reqJobOrderPopoverOpen, setReqJobOrderPopoverOpen] = useState(false);
  const [reqAssignToPopoverOpen, setReqAssignToPopoverOpen] = useState(false);
  const [isReqPosOpen, setIsReqPosOpen] = useState(false);
  const [isReqUploadDialogOpen, setIsReqUploadDialogOpen] = useState(false);
  const [isReqNewVendorDialogOpen, setIsReqNewVendorDialogOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");

  // Add/Edit item dialog in requisition
  const [isReqItemDialogOpen, setIsReqItemDialogOpen] = useState(false);
  const [editingReqItem, setEditingReqItem] = useState<RequestItem | null>(null);
  const [isReqItemManual, setIsReqItemManual] = useState(true);
  const [reqItemInventoryPopover, setReqItemInventoryPopover] = useState(false);
  const [reqItemInventorySearch, setReqItemInventorySearch] = useState("");

  // New states for multi-move to requisition
  const [isMultiMoveToReqDialogOpen, setIsMultiMoveToReqDialogOpen] = useState(false);
  const [itemsToMoveToReq, setItemsToMoveToReq] = useState<InventoryItem[]>([]);
  const [requisitionQuantities, setRequisitionQuantities] = useState<Record<string, number>>({});
  const [multiReqDescription, setMultiReqDescription] = useState('');
  const [multiReqJobId, setMultiReqJobId] = useState<string>('none');

  const [isStockInAndIssueOpen, setIsStockInAndIssueOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);

  const handleExportAllInventory = () => {
    if (inventory.length === 0) {
      toast({
        title: "No Inventory to Export",
        description: "Your inventory list is currently empty.",
      });
      return;
    }
    exportInventoryToCSV(inventory, inventoryCategories);
    toast({
      title: "Inventory Exported",
      description: `Exported ${inventory.length} item(s) to CSV.`,
    });
  };

  const handleExportSelectedInventory = () => {
    const selected = inventory.filter((item) => selectedItems.has(item.id));
    if (selected.length === 0) {
      toast({
        title: "No Items Selected",
        description: "Please select at least one item to export.",
      });
      return;
    }
    exportInventoryToCSV(selected, inventoryCategories);
    toast({
      title: "Selected Items Exported",
      description: `Exported ${selected.length} selected item(s) to CSV.`,
    });
  };


  const [inventorySection, setInventorySection] = useState<'store-stock' | 'fixed-assets'>('store-stock');

  const nonCurrentCategoryIds = useMemo(() => {
    return new Set(
      inventoryCategories
        .filter(c => {
          const n = (c.name || '').trim().toLowerCase();
          return n.includes('non-current') || n.includes('fixed asset') || n.includes('company asset');
        })
        .map(c => c.id)
    );
  }, [inventoryCategories]);

  const storeCategories = useMemo(() => {
    const filtered = inventoryCategories.filter(c => !nonCurrentCategoryIds.has(c.id));
    return filtered.length > 0 ? filtered : inventoryCategories;
  }, [inventoryCategories, nonCurrentCategoryIds]);

  const capexRequests = useMemo(() => {
    return requests.filter(req => {
      if (req.status === 'Rejected') return false;
      if (req.expenditureType === 'CAPEX' || req.expenseCategoryId === 'MANUAL_ASSET') return true;
      const cat = expenseCategories.find(c => c.id === req.expenseCategoryId);
      return cat?.type === 'Non-Current Asset (for Balance Sheet)';
    });
  }, [requests, expenseCategories]);

  const capexAssetNames = useMemo(() => {
    return new Set(
      capexRequests
        .flatMap(req => [
          req.description?.trim().toLowerCase(),
          ...(req.items || []).map(it => it.name?.trim().toLowerCase())
        ])
        .filter(Boolean) as string[]
    );
  }, [capexRequests]);

  const isFixedAssetInventoryItem = useCallback((item: InventoryItem) => {
    if (item.isNonCurrentAsset === true) return true;
    if (item.inventoryCategoryId && nonCurrentCategoryIds.has(item.inventoryCategoryId)) return true;
    if (item.isNonCurrentAsset === false) return false;
    if (item.name && capexAssetNames.has(item.name.trim().toLowerCase())) return true;
    return false;
  }, [nonCurrentCategoryIds, capexAssetNames]);

  const storeInventory = useMemo(() => inventory.filter(item => !isFixedAssetInventoryItem(item)), [inventory, isFixedAssetInventoryItem]);
  const fixedAssetsInventory = useMemo(() => inventory.filter(item => isFixedAssetInventoryItem(item)), [inventory, isFixedAssetInventoryItem]);

  const filteredFixedAssetsItems = useMemo(() => {
    return fixedAssetsInventory.filter(item =>
      !searchTerm || item.name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [fixedAssetsInventory, searchTerm]);

  // Identify any CAPEX requests in Asset Register that are not yet in fixedAssetsInventory
  const unsyncedCapexRequests = useMemo(() => {
    const existingNames = new Set(fixedAssetsInventory.map(i => (i.name || '').trim().toLowerCase()));
    return capexRequests.filter(req => {
      const itemName = (req.items?.[0]?.name || req.description || '').trim().toLowerCase();
      return itemName && !existingNames.has(itemName);
    });
  }, [capexRequests, fixedAssetsInventory]);

  // Identify 0-price duplicate items where another item with the same name has price > 0
  const zeroPriceDuplicateIds = useMemo(() => {
    const pricedNames = new Set(
      inventory.filter(i => (i.price || 0) > 0).map(i => (i.name || '').trim().toLowerCase())
    );
    return inventory
      .filter(i => (i.price || 0) === 0 && pricedNames.has((i.name || '').trim().toLowerCase()))
      .map(i => i.id);
  }, [inventory]);

  // Auto-heal: detect completed or issued "FROM_STOCK" requests that had no inventory records
  // (e.g. created via Direct Amount with items: []) and ensure their deficit items exist in the Inventory Out of Stock / Uncategorized section.
  const syncedDeficitReqIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!loggedInUser?.businessId || !inventory || !requests || requests.length === 0) return;

    const uncategorizedCat = inventoryCategories.find(
      c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized'
    );
    const targetCatId = uncategorizedCat?.id || 'uncategorized';

    const syncMissingDeficits = async () => {
      for (const req of requests) {
        if (syncedDeficitReqIdsRef.current.has(req.id)) continue;

        const isFromStockReq =
          req.requestAssociation === 'FROM_STOCK' ||
          req.jobOrderId === 'FROM_STOCK' ||
          Boolean(req.isStockRequisition) ||
          Boolean(req.isMovedFromStock);

        if (!isFromStockReq) continue;

        const isCompletedOrIssued =
          req.status === 'Completed' ||
          Boolean(req.receivedById) ||
          Boolean(req.issuedById);

        const cleanDesc = (req.description || '')
          .replace(/\[.*?\]/g, '')
          .replace(/\(.*?\)/g, '')
          .trim();

        // Case 1: items array is empty on a FROM_STOCK request (e.g. created via Direct Amount before fix)
        if ((!req.items || req.items.length === 0) && cleanDesc) {
          syncedDeficitReqIdsRef.current.add(req.id);
          const normName = cleanDesc.toLowerCase();
          const matchedInv = inventory.find(
            inv => (inv.name || '').trim().toLowerCase() === normName && !inv.isNonCurrentAsset
          );

          if (isCompletedOrIssued) {
            // It was issued out! If inventory item doesn't exist, create it as deficit (-1)
            if (!matchedInv) {
              try {
                const newInvRef = await addDoc(collection(db, 'inventory'), sanitizeFirestoreData({
                  name: cleanDesc,
                  quantity: -1,
                  price: req.totalCost || 0,
                  inventoryCategoryId: targetCatId,
                  businessId: loggedInUser.businessId,
                  createdAt: req.date || new Date().toISOString(),
                  isNonCurrentAsset: false,
                  imageUrl: null,
                  invoicePath: null,
                }));
                await updateDoc(doc(db, 'requests', req.id), sanitizeFirestoreData({
                  items: [
                    {
                      id: `item_${Date.now()}`,
                      name: cleanDesc,
                      quantity: 1,
                      utilizedQuantity: 1,
                      price: req.totalCost || 0,
                      inventoryItemId: newInvRef.id,
                    },
                  ],
                }));
              } catch (e) {
                console.error('Failed to auto-heal deficit inventory item:', e);
              }
            } else {
              // Item exists in inventory, ensure request items links to it
              try {
                await updateDoc(doc(db, 'requests', req.id), sanitizeFirestoreData({
                  items: [
                    {
                      id: `item_${Date.now()}`,
                      name: cleanDesc,
                      quantity: 1,
                      utilizedQuantity: 1,
                      price: req.totalCost || matchedInv.price || 0,
                      inventoryItemId: matchedInv.id,
                    },
                  ],
                }));
              } catch (e) {
                console.error('Failed to link request item to existing inventory:', e);
              }
            }
          } else {
            // Not yet issued, backfill items array so stock movement and tables display it properly
            try {
              await updateDoc(doc(db, 'requests', req.id), sanitizeFirestoreData({
                items: [
                  {
                    id: `item_${Date.now()}`,
                    name: cleanDesc,
                    quantity: 1,
                    price: req.totalCost || 0,
                    inventoryItemId: matchedInv?.id || null,
                  },
                ],
              }));
            } catch (e) {
              console.error('Failed to backfill request items:', e);
            }
          }
        } else if (isCompletedOrIssued && req.items && req.items.length > 0) {
          // Case 2: Request was completed/issued, but one or more items don't exist in inventory
          for (const item of req.items) {
            const normName = (item.name || '').trim().toLowerCase();
            if (!normName) continue;
            const matchedInv = inventory.find(
              inv =>
                (item.inventoryItemId && inv.id === item.inventoryItemId) ||
                (inv.name || '').trim().toLowerCase() === normName
            );
            if (!matchedInv) {
              syncedDeficitReqIdsRef.current.add(req.id);
              try {
                const qty = item.utilizedQuantity || item.quantity || 1;
                const newInvRef = await addDoc(collection(db, 'inventory'), sanitizeFirestoreData({
                  name: item.name.trim(),
                  quantity: -qty,
                  price: item.price || 0,
                  inventoryCategoryId: targetCatId,
                  businessId: loggedInUser.businessId,
                  createdAt: req.date || new Date().toISOString(),
                  isNonCurrentAsset: false,
                  imageUrl: null,
                  invoicePath: null,
                }));
                const updatedItems = req.items.map(it =>
                  it.id === item.id ? { ...it, inventoryItemId: newInvRef.id } : it
                );
                await updateDoc(doc(db, 'requests', req.id), sanitizeFirestoreData({
                  items: updatedItems,
                }));
              } catch (e) {
                console.error('Failed to auto-heal missing deficit item from completed request:', e);
              }
            }
          }
        }
      }
    };

    syncMissingDeficits();
  }, [loggedInUser?.businessId, requests, inventory, inventoryCategories]);

  useEffect(() => {
    if (storeCategories.length > 0 && (!activeTab || nonCurrentCategoryIds.has(activeTab))) {
      setActiveTab(storeCategories[0].id);
    }
  }, [storeCategories, activeTab, nonCurrentCategoryIds]);

  useEffect(() => {
      if (editingItem) {
        const total = (editingItem.price || 0) * (editingItem.quantity || 0);
        setTotalPrice(total);
      }
  }, [editingItem]);
  
  const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

  const requisitionsAwaitingStocking = useMemo(() => {
    return requests
      .filter(req => (req.requestAssociation === 'FOR_STOCK' || req.isPurchaseForStock) && !req.isMovedToInventory)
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

  const inStockItems = useMemo(() => storeInventory.filter(item => item.quantity > 0), [storeInventory]);
  const outOfStockItems = useMemo(() => storeInventory.filter(item => item.quantity <= 0), [storeInventory]);
  const deficitItems = useMemo(() => storeInventory.filter(item => item.quantity < 0), [storeInventory]);

  const duplicateItemGroups = useMemo(() => {
    const map = new Map<string, InventoryItem[]>();
    (storeInventory || []).forEach((item) => {
      const key = (item.name || "").trim().toLowerCase();
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    });
    return Array.from(map.entries())
      .filter(([_, items]) => items.length > 1)
      .map(([_, items]) => {
        const totalQty = items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
        const displayName = items[0]?.name || "";
        return { name: displayName, items, totalQty };
      });
  }, [storeInventory]);

  const [isMergingDuplicates, setIsMergingDuplicates] = useState(false);

  const handleMergeDuplicateItems = async () => {
    if (duplicateItemGroups.length === 0 || !loggedInUser?.businessId) return;
    setIsMergingDuplicates(true);
    try {
      const batch = writeBatch(db);
      for (const group of duplicateItemGroups) {
        const sorted = [...group.items].sort((a, b) => (Number(b.quantity) || 0) - (Number(a.quantity) || 0));
        const primary = sorted[0];
        const duplicates = sorted.slice(1);
        const combinedQty = group.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
        const latestPrice = group.items.map((it) => Number(it.price) || 0).filter((p) => p > 0).pop() || Number(primary.price) || 0;
        const invoicePath = group.items.find((it) => it.invoicePath)?.invoicePath || primary.invoicePath || null;
        const imageUrl = group.items.find((it) => it.imageUrl)?.imageUrl || primary.imageUrl || null;

        batch.update(doc(db, "inventory", primary.id), {
          quantity: combinedQty,
          price: latestPrice,
          invoicePath,
          imageUrl,
        });

        for (const dup of duplicates) {
          batch.delete(doc(db, "inventory", dup.id));
        }
      }

      await batch.commit();

      const names = duplicateItemGroups.map((g) => `"${g.name}" (${g.totalQty} units total)`).join(", ");
      toast({
        title: "Duplicates Merged Successfully!",
        description: `Combined separate cards for ${names}. Counts and inventory valuation are now unified.`,
      });
    } catch (err: any) {
      console.error("Failed to merge duplicate items:", err);
      toast({
        title: "Merge Failed",
        description: err.message || "Failed to merge duplicate items.",
        variant: "destructive",
      });
    } finally {
      setIsMergingDuplicates(false);
    }
  };

  const ensureNonCurrentCategoryId = async (): Promise<string> => {
    const existing = inventoryCategories.find(c => {
      const n = (c.name || '').trim().toLowerCase();
      return n === 'non-current assets' || n === 'fixed assets';
    });
    if (existing) return existing.id;
    const newRef = await addDoc(collection(db, 'inventory_categories'), {
      name: 'Non-Current Assets',
      businessId: loggedInUser!.businessId,
    });
    return newRef.id;
  };

  const handleToggleFixedAsset = async (item: InventoryItem) => {
    if (!canManageInventory || !loggedInUser?.businessId) {
      toast({ title: "Permission Denied", description: "You do not have permission to reclassify items.", variant: "destructive" });
      return;
    }
    const currentlyFixed = isFixedAssetInventoryItem(item);
    try {
      if (currentlyFixed) {
        const targetStoreCatId = storeCategories[0]?.id || item.inventoryCategoryId;
        await updateDoc(doc(db, 'inventory', item.id), {
          isNonCurrentAsset: false,
          inventoryCategoryId: targetStoreCatId,
        });
        toast({
          title: "Moved to Store Stock & Consumables",
          description: `"${item.name}" is now classified as Current Asset (Store Stock) on the Balance Sheet.`,
        });
      } else {
        const nonCurrentCatId = await ensureNonCurrentCategoryId();
        await updateDoc(doc(db, 'inventory', item.id), {
          isNonCurrentAsset: true,
          inventoryCategoryId: nonCurrentCatId,
        });
        toast({
          title: "Moved to Fixed Assets & Equipment",
          description: `"${item.name}" is now classified as a Non-Current Asset on the Balance Sheet.`,
        });
      }
    } catch (error: any) {
      toast({ title: "Error Reclassifying Item", description: error.message, variant: "destructive" });
    }
  };

  const handleSyncAssetRegisterToInventory = async () => {
    if (!loggedInUser?.businessId || unsyncedCapexRequests.length === 0) return;
    setIsSaving(true);
    try {
      const nonCurrentCatId = await ensureNonCurrentCategoryId();
      let syncedCount = 0;
      for (const req of unsyncedCapexRequests) {
        const itemsToSync = req.items && req.items.length > 0
          ? req.items
          : [{ id: `item_${Date.now()}`, name: req.description || 'Fixed Asset', quantity: 1, price: req.totalCost || 0, inventoryItemId: null }];
        for (const it of itemsToSync) {
          await addDoc(collection(db, 'inventory'), {
            name: it.name,
            quantity: Math.max(1, it.quantity || 1),
            price: it.price || req.totalCost || 0,
            inventoryCategoryId: nonCurrentCatId,
            businessId: loggedInUser.businessId,
            createdAt: req.date || new Date().toISOString(),
            isNonCurrentAsset: true,
            assetRequestId: req.id,
            imageUrl: null,
            invoicePath: null,
          });
          syncedCount++;
        }
      }
      toast({
        title: "Asset Register Synced",
        description: `Synced ${syncedCount} fixed asset(s) from the Asset Register into Fixed Assets & Equipment.`,
      });
    } catch (error: any) {
      toast({ title: "Error Syncing Assets", description: error.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCleanZeroDuplicates = async () => {
    if (zeroPriceDuplicateIds.length === 0) return;
    const batch = writeBatch(db);
    zeroPriceDuplicateIds.forEach(id => {
      batch.delete(doc(db, 'inventory', id));
    });
    try {
      await batch.commit();
      toast({
        title: "Duplicates Cleaned Up",
        description: `Removed ${zeroPriceDuplicateIds.length} duplicate ₦0.00 entry(ies).`,
      });
    } catch (error: any) {
      toast({ title: "Error Cleaning Duplicates", description: error.message, variant: "destructive" });
    }
  };

  const handleGenerateRestockForItem = (item: InventoryItem) => {
    const isFixedAsset = isFixedAssetInventoryItem(item);
    handleOpenCreateRequisition([item], isFixedAsset ? "NON_CURRENT_ASSET" : "FOR_STOCK");
  };

  const handleGenerateBulkRestockForDeficits = () => {
    const deficits = storeInventory.filter(i => i.quantity < 0);
    if (deficits.length === 0) {
      toast({ title: "No Deficits Found", description: "There are currently no items in negative stock." });
      return;
    }
    handleOpenCreateRequisition(deficits, "FOR_STOCK");
  };

  const isItemUncategorized = useCallback((item: InventoryItem) => {
    if (!item.inventoryCategoryId) return true;
    const catId = item.inventoryCategoryId.trim().toLowerCase();
    if (catId === "" || catId === "uncategorized" || catId === "null" || catId === "undefined" || catId === "general") return true;
    return !storeCategories.some(c => c.id === item.inventoryCategoryId && c.id !== "uncategorized" && c.name.toLowerCase() !== "uncategorized");
  }, [storeCategories]);

  const uncategorizedOutOfStockCount = useMemo(() => {
    return outOfStockItems.filter(isItemUncategorized).length;
  }, [outOfStockItems, isItemUncategorized]);

  const filteredInStockItems = useMemo(() => {
    return inStockItems.filter(item => {
      if (searchTerm && !item.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
      if (!activeTab) return true;
      if (activeTab === "uncategorized") return isItemUncategorized(item);
      return !isItemUncategorized(item) && item.inventoryCategoryId === activeTab;
    });
  }, [inStockItems, searchTerm, activeTab, isItemUncategorized]);

  const filteredOutOfStockItems = useMemo(() => {
    return outOfStockItems.filter(item => {
      if (outOfStockSearchTerm && !item.name.toLowerCase().includes(outOfStockSearchTerm.toLowerCase())) {
        return false;
      }
      if (outOfStockActiveTab === "all") {
        return true;
      }
      if (outOfStockActiveTab === "uncategorized") {
        return isItemUncategorized(item);
      }
      return !isItemUncategorized(item) && item.inventoryCategoryId === outOfStockActiveTab;
    });
  }, [outOfStockItems, outOfStockSearchTerm, outOfStockActiveTab, isItemUncategorized]);


  const handleOpenMoveRequisitionDialog = (req: Request) => {
    setRequisitionToMove(req);
    const itemsToMove: MovingItem[] = req.items.map(item => {
        const match = inventory.find(inv => 
          (item.inventoryItemId && inv.id === item.inventoryItemId) ||
          inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        return {
          ...item,
          inventoryItemId: item.inventoryItemId || match?.id || null,
          inventoryCategoryId: match?.inventoryCategoryId || storeCategories[0]?.id || '',
          imageFile: null,
          waybillPath: null,
        };
    });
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
          console.error("Application error:", error);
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

  const handleOpenItemDialog = (item: Partial<InventoryItem> | null, mode: 'new' | 'edit' | 'add-stock' = 'new', forceFixedAsset?: boolean) => {
    if (!canManageInventory) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to manage inventory items.",
        variant: "destructive",
      });
      return;
    }
    setDialogMode(mode);

    if (mode === 'new') {
        const isFixed = forceFixedAsset !== undefined ? forceFixedAsset : inventorySection === 'fixed-assets';
        const nonCurrentCat = inventoryCategories.find(c => nonCurrentCategoryIds.has(c.id));
        const defaultCategoryId = isFixed
          ? (nonCurrentCat?.id || storeCategories[0]?.id || '')
          : (activeTab || storeCategories[0]?.id || '');
        setEditingItem({ ...EMPTY_INVENTORY_ITEM, inventoryCategoryId: defaultCategoryId, isNonCurrentAsset: isFixed });
        setOriginalItem(null);
    } else if (item) {
        setOriginalItem(item as InventoryItem);
        const isFixed = isFixedAssetInventoryItem(item as InventoryItem);
        // For 'add-stock', we open the dialog with the item's info but clear the quantity to be added.
        setEditingItem({ ...item, isNonCurrentAsset: isFixed, quantity: mode === 'add-stock' ? 0 : item.quantity });
    }
    
    setUploadFileState(null);
    setInvoiceFileState(null);
    setUploadProgress(0);
    setSingleAcquisitionSource('OPENING_STOCK');
    setSingleVendorName('');
    setSingleVendorId('');
    setSingleVendorSearch('');
    setSingleVendorPopoverOpen(false);
    setSinglePaymentMethod('Bank Transfer');
    setIsItemDialogOpen(true);
  };
  
  const handleOpenCategoryDialog = (category: Partial<InventoryCategory> | null) => {
    if (!canManageInventory) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to manage inventory categories.",
        variant: "destructive",
      });
      return;
    }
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

        const isFixed = Boolean(editingItem.isNonCurrentAsset);
        const itemCurrency = editingItem.currency || originalItem?.currency || currency || "NGN";
        const itemExchangeRate = editingItem.exchangeRate || originalItem?.exchangeRate || (exchangeRates && exchangeRates[itemCurrency]) || 1;
        let categoryIdToSave = editingItem.inventoryCategoryId || "";
        if (isFixed) {
            categoryIdToSave = await ensureNonCurrentCategoryId();
        } else if (!categoryIdToSave || nonCurrentCategoryIds.has(categoryIdToSave)) {
            categoryIdToSave = storeCategories[0]?.id || categoryIdToSave;
        }

        const quantityToAdd = editingItem.quantity || 0;
        let finalItemData;

        if (dialogMode === 'add-stock' && originalItem) {
            const finalQuantity = (originalItem.quantity || 0) + quantityToAdd;
            finalItemData = {
                ...originalItem,
                price: editingItem.price || originalItem.price,
                currency: itemCurrency,
                exchangeRate: itemExchangeRate,
                imageUrl,
                invoicePath,
                quantity: finalQuantity,
                isNonCurrentAsset: isFixed,
            };
        } else if (dialogMode === 'edit' && originalItem) {
            finalItemData = {
                ...originalItem,
                name: editingItem.name || "",
                quantity: editingItem.quantity || 0,
                price: editingItem.price || 0,
                currency: itemCurrency,
                exchangeRate: itemExchangeRate,
                inventoryCategoryId: categoryIdToSave,
                imageUrl,
                invoicePath,
                isNonCurrentAsset: isFixed,
            };
        } else { // 'new' mode
            finalItemData = {
                id: itemId,
                name: editingItem.name || "",
                quantity: editingItem.quantity || 0,
                price: editingItem.price || 0,
                currency: itemCurrency,
                exchangeRate: itemExchangeRate,
                inventoryCategoryId: categoryIdToSave,
                imageUrl,
                invoicePath,
                businessId: loggedInUser.businessId,
                createdAt: new Date().toISOString(),
                isNonCurrentAsset: isFixed,
            };
        }
        
        const { id, ...dataToSave } = finalItemData;

        let createdPoNumber = '';
        const costToRecord = (editingItem.price || 0) * (dialogMode === 'add-stock' ? quantityToAdd : (editingItem.quantity || 0));

        if (!isFixed && (dialogMode === 'new' || dialogMode === 'add-stock')) {
            (dataToSave as any).stockAcquisitionType = singleAcquisitionSource;
            if (costToRecord > 0 && (singleAcquisitionSource === 'DIRECT_PURCHASE_PAID' || singleAcquisitionSource === 'DIRECT_PURCHASE_UNPAID')) {
                const nextPo = generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });
                createdPoNumber = nextPo;
                const isPaid = singleAcquisitionSource === 'DIRECT_PURCHASE_PAID';
                const effectiveVendor = singleVendorName.trim() || (isPaid ? 'Direct Store Purchase' : 'Store Supplier');
                (dataToSave as any).purchaseOrderNumber = nextPo;
                (dataToSave as any).vendorName = effectiveVendor;

                await addDoc(collection(db, 'requests'), {
                    purchaseOrderNumber: nextPo,
                    currency: itemCurrency,
                    exchangeRate: itemExchangeRate,
                    requestAssociation: 'FOR_STOCK',
                    description: `Direct Store Purchase: ${(editingItem.name || originalItem?.name || 'Store Item').trim()}`,
                    totalCost: costToRecord,
                    vendorName: effectiveVendor,
                    vendorId: singleVendorId || undefined,
                    items: [{
                        id: `item_${Date.now()}`,
                        name: (editingItem.name || originalItem?.name || 'Store Item').trim(),
                        quantity: dialogMode === 'add-stock' ? quantityToAdd : (editingItem.quantity || 1),
                        price: editingItem.price || 0,
                        inventoryItemId: itemId,
                    }],
                    date: new Date().toISOString(),
                    requestedById: loggedInUser.id,
                    createdBy: loggedInUser.id,
                    status: 'Approved',
                    paymentStatus: isPaid ? 'Fully Paid' : 'Unpaid',
                    payments: isPaid
                        ? [{ id: `pmt_${Date.now()}`, amount: costToRecord, currency: itemCurrency, exchangeRate: itemExchangeRate, date: new Date().toISOString(), method: singlePaymentMethod || 'Bank Transfer' }]
                        : [],
                    isMovedToInventory: true,
                    businessId: loggedInUser.businessId,
                    createdAt: new Date().toISOString(),
                });
            } else if (costToRecord > 0 && singleAcquisitionSource === 'OPENING_STOCK') {
                try {
                    await addDoc(collection(db, 'generalJournalLedgerEntries'), {
                        date: new Date().toISOString(),
                        description: `Opening Stock Equity: ${(editingItem.name || originalItem?.name || 'Store Item').trim()} (${dialogMode === 'add-stock' ? quantityToAdd : editingItem.quantity} units @ ${editingItem.price})`,
                        totalCost: costToRecord,
                        currency: itemCurrency,
                        exchangeRate: itemExchangeRate,
                        baseTotalCost: convertToBaseCurrency(costToRecord, itemCurrency, currency, exchangeRates, itemExchangeRate).baseAmount,
                        items: [{
                            id: itemId,
                            name: (editingItem.name || originalItem?.name || 'Store Item').trim(),
                            quantity: dialogMode === 'add-stock' ? quantityToAdd : (editingItem.quantity || 1),
                            price: editingItem.price || 0,
                            inventoryItemId: itemId,
                        }],
                        status: 'Completed',
                        requestedById: loggedInUser.id,
                        manualEntryCategory: 'capital',
                        isOpeningStockEquity: true,
                        businessId: loggedInUser.businessId,
                        createdAt: new Date().toISOString(),
                    });
                } catch (err) {
                    console.warn('Could not record opening stock equity in journal:', err);
                }
            }
        }

        if (dialogMode === 'new') {
            await setDoc(doc(db, 'inventory', itemId), dataToSave);
            // If created as a Fixed Asset directly from Inventory and not yet in Asset Register, also register it as a Non-Current Asset
            if (isFixed && editingItem.name && !capexAssetNames.has(editingItem.name.trim().toLowerCase())) {
                const assetExpCat = expenseCategories.find(c => c.type === 'Non-Current Asset (for Balance Sheet)');
                const nextPo = generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });
                await addDoc(collection(db, 'requests'), {
                    purchaseOrderNumber: nextPo,
                    requestAssociation: 'GENERAL_EXPENSE',
                    expenseCategoryId: assetExpCat?.id || 'MANUAL_ASSET',
                    expenseCategoryName: assetExpCat?.name || 'Non-Current Assets',
                    expenditureType: 'CAPEX',
                    description: editingItem.name.trim(),
                    totalCost: (editingItem.price || 0) * Math.max(1, editingItem.quantity || 1),
                    items: [{
                        id: `item_${Date.now()}`,
                        name: editingItem.name.trim(),
                        quantity: Math.max(1, editingItem.quantity || 1),
                        price: editingItem.price || 0,
                        inventoryItemId: itemId,
                    }],
                    date: new Date().toISOString(),
                    requestedById: loggedInUser.id,
                    createdBy: loggedInUser.id,
                    status: 'Approved',
                    paymentStatus: 'Unpaid',
                    payments: [],
                    excludeFromRequisitions: true,
                    isMovedToInventory: true,
                    businessId: loggedInUser.businessId,
                    createdAt: new Date().toISOString(),
                });
            }
            let successDesc = undefined;
            if (!isFixed) {
                if (singleAcquisitionSource === 'DIRECT_PURCHASE_PAID') {
                    successDesc = `Added to inventory. Generated Paid Purchase Order #${createdPoNumber}.`;
                } else if (singleAcquisitionSource === 'DIRECT_PURCHASE_UNPAID') {
                    successDesc = `Added to inventory. Generated Accounts Payable PO #${createdPoNumber}.`;
                } else {
                    successDesc = "Recorded under Owner's Capital (Opening Stock Equity).";
                }
            }
            toast({
                title: isFixed ? "Fixed Asset Created" : "Store Item Created",
                description: successDesc,
            });
        } else {
            await updateDoc(doc(db, 'inventory', itemId), dataToSave);
            let successDesc = undefined;
            if (dialogMode === 'add-stock' && !isFixed) {
                if (singleAcquisitionSource === 'DIRECT_PURCHASE_PAID') {
                    successDesc = `Stock added. Generated Paid Purchase Order #${createdPoNumber}.`;
                } else if (singleAcquisitionSource === 'DIRECT_PURCHASE_UNPAID') {
                    successDesc = `Stock added. Generated Accounts Payable PO #${createdPoNumber}.`;
                } else {
                    successDesc = "Stock recorded under Owner's Capital (Opening Stock Equity).";
                }
            }
            toast({
                title: dialogMode === 'edit' ? 'Item Updated' : 'Stock Added',
                description: successDesc,
            });
        }

        setIsItemDialogOpen(false);
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error saving item", description: error.message, variant: "destructive" });
    } finally {
        setIsSaving(false);
        setUploadProgress(0);
    }
};


  const handleDeleteItem = async (itemId: string) => {
    if (!canManageInventory) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to delete inventory items.",
        variant: "destructive",
      });
      return;
    }
    try {
      const targetItem = inventory.find(i => i.id === itemId);
      await archiveAndSoftDelete({
        collectionName: 'inventory',
        id: itemId,
        docData: targetItem,
        user: loggedInUser,
        businessId: loggedInUser?.businessId,
      });
      toast({ title: "Item Deleted", variant: "destructive" });
    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error deleting item", description: error.message, variant: "destructive" });
    }
  };
  
  const handleBulkDelete = async () => {
    const idsToDelete = Array.from(selectedItems);
    if (idsToDelete.length === 0) return;

    try {
        for (const id of idsToDelete) {
          const targetItem = inventory.find(i => i.id === id);
          await archiveAndSoftDelete({
            collectionName: 'inventory',
            id,
            docData: targetItem,
            user: loggedInUser,
            businessId: loggedInUser?.businessId,
          });
        }
        toast({ title: `${idsToDelete.length} item(s) deleted`, variant: "destructive" });
        setSelectedItems(new Set());
    } catch (error: any) {
          console.error("Application error:", error);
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
          console.error("Application error:", error);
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
          console.error("Application error:", error);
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
            console.error("Application error:", error);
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
              console.error("Application error:", error);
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
                  console.error("Application error:", error);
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
            description: `Auto-generated for multiple stock update`,
            paymentStatus: 'Unpaid',
            payments: [],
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
          console.error("Application error:", error);
        toast({ title: "Error updating stock", description: error.message, variant: "destructive" });
    } finally {
        setIsSaving(false);
    }
  };

  const handleOpenCreateRequisition = (
    itemsToUse?: InventoryItem[],
    associationType: "FOR_STOCK" | "FROM_STOCK" | "NON_CURRENT_ASSET" = "FROM_STOCK"
  ) => {
    const selected = itemsToUse && itemsToUse.length > 0
      ? itemsToUse
      : inventory.filter(item => selectedItems.has(item.id));

    const isFromStock = associationType === "FROM_STOCK";

    const reqItems: RequestItem[] = selected.map(item => ({
      id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: item.name,
      quantity: (associationType === "FOR_STOCK" && item.quantity < 0) ? Math.abs(item.quantity) : 1,
      price: isFromStock ? 0 : (item.price || 0),
      inventoryItemId: item.id,
    }));

    const totalCost = isFromStock
      ? 0
      : reqItems.reduce((acc, it) => acc + (it.price * it.quantity), 0);

    const itemSummary = selected.map(i => i.name).slice(0, 3).join(', ') + (selected.length > 3 ? '...' : '');
    const defaultDescription = selected.length > 0
      ? isFromStock
        ? `Stock issuance requisition for ${selected.length} item(s): ${itemSummary}`
        : associationType === "NON_CURRENT_ASSET"
          ? `Non-current asset purchase requisition for ${itemSummary}`
          : `Restock requisition for ${selected.length} stock item(s): ${itemSummary}`
      : "";

    setRequisitionFormData({
      purchaseOrderNumber: generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests }),
      date: new Date().toISOString(),
      requestedById: loggedInUser?.id || "",
      assignedToIds: [],
      requestAssociation: associationType,
      jobOrderId: "",
      vendorName: "",
      vendorId: "",
      vendorAddress: "",
      expenseCategoryId: "",
      description: defaultDescription,
      items: reqItems,
      totalCost,
      paymentStatus: "Unpaid",
      payments: [],
      requestDocuments: [],
      status: "Pending",
    });

    setReqApprovalMode("PENDING_APPROVAL");
    setReqApprovedById("");
    setReqIsDirectAmount(false);
    setIsCreateRequisitionDialogOpen(true);
  };

  const handleOpenMoveToRequisitionDialog = (item: InventoryItem) => {
    handleOpenCreateRequisition([item], "FROM_STOCK");
  };

  const handleOpenMultiMoveToReqDialog = () => {
    handleOpenCreateRequisition(undefined, "FROM_STOCK");
  };

  const handleConfirmReqPosPicks = (picks: SelectedInventoryPick[]) => {
    if (!requisitionFormData) return;
    const isFromStock = requisitionFormData.requestAssociation === 'FROM_STOCK';
    const existing = [...(requisitionFormData.items || [])];
    picks.forEach((pick) => {
      const newItem: RequestItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: pick.name,
        quantity: pick.quantity,
        price: isFromStock ? 0 : pick.price,
        inventoryItemId: pick.inventoryItemId,
      };
      const idx = existing.findIndex((m) => m.inventoryItemId && m.inventoryItemId === newItem.inventoryItemId);
      if (idx > -1) {
        existing[idx] = {
          ...existing[idx],
          quantity: existing[idx].quantity + newItem.quantity,
          price: isFromStock ? 0 : (newItem.price || existing[idx].price || 0),
        };
      } else {
        existing.push(newItem);
      }
    });
    const newTotal = isFromStock ? 0 : existing.reduce((sum, it) => sum + (it.price * it.quantity), 0);
    setRequisitionFormData((prev) => ({
      ...prev!,
      items: existing,
      totalCost: newTotal,
    }));
    setIsReqPosOpen(false);
    toast({
      title: isFromStock ? "Inventory Stock Selected" : "Restock Items Added",
      description: `Added ${picks.length} item(s) to requisition.`,
    });
  };

  const handleOpenReqItemDialog = (item: RequestItem | null) => {
    if (item) {
      setEditingReqItem({ ...item });
      setIsReqItemManual(!item.inventoryItemId);
    } else {
      setEditingReqItem({
        id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: "",
        quantity: 1,
        price: 0,
        inventoryItemId: null,
      });
      setIsReqItemManual(true);
    }
    setIsReqItemDialogOpen(true);
  };

  const handleSaveReqItem = () => {
    if (!editingReqItem || !editingReqItem.name.trim()) {
      toast({ title: "Name required", description: "Please enter an item name.", variant: "destructive" });
      return;
    }
    setRequisitionFormData((prev) => {
      const existing = [...(prev?.items || [])];
      const idx = existing.findIndex((i) => i.id === editingReqItem.id);
      if (idx > -1) {
        existing[idx] = editingReqItem;
      } else {
        existing.push(editingReqItem);
      }
      return { ...prev!, items: existing };
    });
    setIsReqItemDialogOpen(false);
    setEditingReqItem(null);
  };

  const handleDeleteReqItem = (itemId: string) => {
    setRequisitionFormData((prev) => ({
      ...prev!,
      items: (prev?.items || []).filter((i) => i.id !== itemId),
    }));
  };

  const handleAddReqPayment = () => {
    if (!requisitionFormData) return;
    const newPayment: Payment = {
      id: `pay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      amount: 0,
      date: new Date().toISOString(),
      method: paymentTypes?.[0]?.name || "Cash",
    };
    setRequisitionFormData((prev) => ({
      ...prev!,
      payments: [...(prev?.payments || []), newPayment],
    }));
  };

  const handleReqPaymentChange = (paymentId: string, field: "amount" | "date" | "method", value: string | number) => {
    setRequisitionFormData((prev) => {
      const updated = (prev?.payments || []).map((p) => {
        if (p.id === paymentId) {
          return { ...p, [field]: value };
        }
        return p;
      });
      return { ...prev!, payments: updated };
    });
  };

  const handleRemoveReqPayment = (paymentId: string) => {
    setRequisitionFormData((prev) => ({
      ...prev!,
      payments: (prev?.payments || []).filter((p) => p.id !== paymentId),
    }));
  };

  const handleReqDocumentUploadComplete = (uploadedPaths: DocumentReference[]) => {
    setRequisitionFormData((prev) => ({
      ...prev!,
      requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths],
    }));
  };

  const handleSaveRequisitionForm = async () => {
    if (!requisitionFormData || !loggedInUser) return;

    let finalItems: RequestItem[] = requisitionFormData.items || [];
    let finalTotalCost: number;

    const isForStock = requisitionFormData.requestAssociation === "FOR_STOCK";
    const isFromStock = requisitionFormData.requestAssociation === "FROM_STOCK";
    const isNonCurrentAsset = requisitionFormData.requestAssociation === "NON_CURRENT_ASSET";

    if (isFromStock) {
      if (finalItems.length === 0 && !reqIsDirectAmount) {
        toast({ title: "Items Required", description: "Please pick items from stock using the POS catalog or add items.", variant: "destructive" });
        return;
      }
      finalItems = finalItems.map((it) => {
        const unitPrice = (it.price && it.price > 0)
          ? it.price
          : inventory.find(inv => inv.id === it.inventoryItemId || inv.name.toLowerCase() === it.name.toLowerCase())?.price || 0;
        return { ...it, price: unitPrice };
      });
      finalTotalCost = finalItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

      if (!reqIsDirectAmount && loggedInUser?.businessId) {
        const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
        const targetCatId = uncategorizedCat?.id || 'uncategorized';
        for (let i = 0; i < finalItems.length; i++) {
          const it = finalItems[i];
          if (!it.inventoryItemId) {
            const normName = (it.name || "").trim().toLowerCase();
            const matched = inventory.find(
              inv => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
            );
            if (matched) {
              finalItems[i] = { ...it, inventoryItemId: matched.id };
            } else if (normName) {
              try {
                const newInvRef = await addDoc(collection(db, "inventory"), {
                  name: it.name.trim(),
                  quantity: 0,
                  price: it.price || 0,
                  inventoryCategoryId: targetCatId,
                  businessId: loggedInUser.businessId,
                  createdAt: new Date().toISOString(),
                  isNonCurrentAsset: false,
                  imageUrl: null,
                  invoicePath: null,
                });
                finalItems[i] = { ...it, inventoryItemId: newInvRef.id };
              } catch (err) {
                console.error("Error auto-registering item into inventory:", err);
              }
            }
          }
        }
      }
    } else if (reqIsDirectAmount) {
      finalTotalCost = requisitionFormData.totalCost || 0;
      finalItems = [
        {
          id: `item_${Date.now()}`,
          name: requisitionFormData.description || (isNonCurrentAsset ? "Non-Current Asset Purchase" : "General Expenditure"),
          quantity: 1,
          price: finalTotalCost,
          inventoryItemId: null,
        },
      ];
    } else {
      if (finalItems.length === 0) {
        toast({ title: "Items Required", description: "Please add at least one item to the requisition.", variant: "destructive" });
        return;
      }
      finalTotalCost = finalItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

      if ((isForStock || isFromStock) && !reqIsDirectAmount && loggedInUser?.businessId) {
        try {
          const syncResult = await syncRequestItemsWithInventory({
            originalReq: editingRequisitionId ? requests.find(r => r.id === editingRequisitionId) : null,
            updatedItems: finalItems,
            requestAssociation: requisitionFormData.requestAssociation,
            businessId: loggedInUser.businessId,
            inventoryCatalog: inventory,
            defaultCategoryId: inventoryCategories[0]?.id || "uncategorized",
          });
          finalItems = syncResult.updatedItems;
        } catch (syncErr) {
          console.warn("Could not sync items with inventory:", syncErr);
        }
      }
    }

    const totalPaid = (requisitionFormData.payments || []).reduce((acc, p) => acc + (p.amount || 0), 0);
    let finalPaymentStatus: PaymentStatus = requisitionFormData.paymentStatus || "Unpaid";
    if (finalTotalCost > 0 && totalPaid >= finalTotalCost) {
      finalPaymentStatus = "Fully Paid";
    } else if (totalPaid > 0) {
      finalPaymentStatus = "Partially Paid";
    } else {
      finalPaymentStatus = requisitionFormData.paymentStatus || "Unpaid";
    }

    const isAlreadyApproved = reqApprovalMode === "ALREADY_APPROVED";
    
    const finalAssignedToIds = (requisitionFormData.assignedToIds || []).filter((id) => id && id !== "NONE");
    const finalApprovedById = (isAlreadyApproved && reqApprovedById && reqApprovedById !== "NONE") ? reqApprovedById : "";
    const approver = finalApprovedById ? users.find((u) => u.id === finalApprovedById) : null;
    const approverName = approver?.name || "Admin";

    const poNumber = requisitionFormData.purchaseOrderNumber || generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests });

    setIsSaving(true);
    try {
      const reqData: Omit<Request, "id" | "businessId"> = {
        purchaseOrderNumber: poNumber,
        date: requisitionFormData.date || new Date().toISOString(),
        requestedById: (requisitionFormData.requestedById && requisitionFormData.requestedById !== "NONE") ? requisitionFormData.requestedById : "",
        jobOrderId: (isNonCurrentAsset || isForStock) ? "" : (requisitionFormData.jobOrderId || ""),
        requestAssociation: requisitionFormData.requestAssociation || "FOR_STOCK",
        expenditureType: isNonCurrentAsset ? "CAPEX" : "Expense",
        expenseCategoryName: isNonCurrentAsset ? "Non-Current Asset (for Balance Sheet)" : undefined,
        vendorName: isFromStock ? "—" : (requisitionFormData.vendorName || ""),
        vendorId: isFromStock ? "" : (requisitionFormData.vendorId || ""),
        vendorAddress: isFromStock ? "" : (requisitionFormData.vendorAddress || ""),
        assignedToIds: finalAssignedToIds,
        expenseCategoryId: requisitionFormData.expenseCategoryId || "",
        description: requisitionFormData.description || (
          isFromStock
            ? `Stock issuance requisition for ${finalItems.length} item(s)`
            : isNonCurrentAsset
              ? `Non-current asset purchase requisition for ${finalItems.length} item(s)`
              : `Purchase requisition for ${finalItems.length} item(s)`
        ),
        items: finalItems,
        totalCost: finalTotalCost,
        status: isAlreadyApproved ? "Approved" : "Pending",
        approvals: isAlreadyApproved && finalApprovedById
          ? [
              {
                userId: finalApprovedById,
                userName: isFromStock ? `${approverName} (Stock Request Approval)` : `${approverName} (Verbal Request)`,
                date: new Date().toISOString(),
              },
            ]
          : [],
        paymentStatus: isFromStock ? ("—" as any) : finalPaymentStatus,
        payments: isFromStock ? [] : (requisitionFormData.payments || []),
        requestDocuments: requisitionFormData.requestDocuments || [],
        isPurchaseForStock: isForStock,
        isStockRequisition: isFromStock,
        isMovedFromStock: false,
      };

      if (isAlreadyApproved && finalApprovedById) {
        reqData.approvedById = finalApprovedById;
      }

      // Filter out any undefined fields so Firestore never rejects the document
      const cleanReqData: Record<string, any> = {};
      for (const [k, v] of Object.entries(reqData)) {
        if (v !== undefined) cleanReqData[k] = v;
      }

      await addRequest(cleanReqData as any);

      toast({
        title: "Requisition Created",
        description: isFromStock
          ? `Issuance Requisition #${poNumber} (From Stock) created successfully.`
          : isNonCurrentAsset
            ? `Non-Current Asset Requisition #${poNumber} (CAPEX) created successfully.`
            : `Restock Requisition #${poNumber} (For Stock) created successfully.`,
      });

      setIsCreateRequisitionDialogOpen(false);
      setRequisitionFormData(null);
      setSelectedItems(new Set());
    } catch (error: any) {
      console.error("Error creating requisition:", error);
      toast({ title: "Failed to create requisition", description: error.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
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
              console.error("Application error:", error);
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


  const totalStoreStockValue = useMemo(
    () => storeInventory.reduce((sum, item) => {
      const conv = convertToBaseCurrency(
        (item.price || 0) * Math.max(0, item.quantity || 0),
        item.currency || currency,
        currency,
        exchangeRates,
        item.exchangeRate
      );
      return sum + conv.baseAmount;
    }, 0),
    [storeInventory, currency, exchangeRates]
  );

  const totalFixedAssetsValue = useMemo(
    () => fixedAssetsInventory.reduce((sum, item) => {
      const conv = convertToBaseCurrency(
        (item.price || 0) * Math.max(0, item.quantity || 0),
        item.currency || currency,
        currency,
        exchangeRates,
        item.exchangeRate
      );
      return sum + conv.baseAmount;
    }, 0),
    [fixedAssetsInventory, currency, exchangeRates]
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Inventory & Assets" description="Manage your warehouse store stock (Current Assets) and company fixed assets & equipment (Non-Current Assets).">
        <div className="flex flex-wrap items-center gap-2">
          {zeroPriceDuplicateIds.length > 0 && canManageInventory && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleCleanZeroDuplicates}
              className="h-8 text-xs border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 gap-1.5"
              title="Remove duplicate 0-price items where a priced item with the same name already exists"
            >
              <Trash2 className="h-3.5 w-3.5 text-amber-600" />
              <span>Clean {zeroPriceDuplicateIds.length} Duplicate (₦0) {zeroPriceDuplicateIds.length === 1 ? 'Entry' : 'Entries'}</span>
            </Button>
          )}
          {outOfStockItems.length > 0 && (
            <Badge variant="outline" className="bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Depleted inventory items needing restock">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
              <span>{outOfStockItems.length} Out of Stock</span>
            </Badge>
          )}
        </div>
      </PageHeader>

      {/* Top-Level 2-Tab Switcher: Store Stock (Current Assets) vs Fixed Assets (Non-Current Assets) */}
      <Tabs value={inventorySection} onValueChange={(v) => { setInventorySection(v as 'store-stock' | 'fixed-assets'); setSelectedItems(new Set()); }} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-1.5 rounded-xl border bg-muted/40">
          <TabsList className="grid grid-cols-1 sm:grid-cols-2 w-full sm:w-auto h-auto gap-1.5 bg-transparent p-0">
            <TabsTrigger
              value="store-stock"
              className="data-[state=active]:bg-background data-[state=active]:shadow-sm py-2.5 px-4 rounded-lg flex items-center justify-between sm:justify-start gap-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Package className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-semibold text-xs sm:text-sm leading-tight">Store Stock & Consumables</div>
                  <div className="text-[10px] text-muted-foreground font-normal">Current Assets (Balance Sheet Inventory)</div>
                </div>
              </div>
              <Badge variant="secondary" className="ml-1 text-xs font-mono">
                {storeInventory.length} ({getCurrencySymbol(currency)}{totalStoreStockValue.toLocaleString()})
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="fixed-assets"
              className="data-[state=active]:bg-background data-[state=active]:shadow-sm py-2.5 px-4 rounded-lg flex items-center justify-between sm:justify-start gap-3 text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <Warehouse className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-semibold text-xs sm:text-sm leading-tight">Fixed Assets & Equipment</div>
                  <div className="text-[10px] text-muted-foreground font-normal">Non-Current Assets (Company Use / CAPEX)</div>
                </div>
              </div>
              <Badge variant="secondary" className="ml-1 text-xs font-mono bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                {fixedAssetsInventory.length} ({getCurrencySymbol(currency)}{totalFixedAssetsValue.toLocaleString()})
              </Badge>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* ==================== TAB 1: STORE STOCK & CONSUMABLES ==================== */}
        <TabsContent value="store-stock" className="space-y-8 mt-0">
          {/* Warehouse Deficit Alert Banner if any items have negative stock */}
          {deficitItems.length > 0 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-rose-300 bg-rose-50/80 dark:bg-rose-950/30 dark:border-rose-900 text-rose-900 dark:text-rose-200">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-rose-200/70 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">
                    Warehouse Stock Deficit Detected ({deficitItems.length} item{deficitItems.length === 1 ? "" : "s"})
                  </h4>
                  <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                    Items were issued to staff beyond current stock levels, resulting in negative inventory. Generate an automated restock requisition below to replenish.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs h-9 gap-0 lg:gap-1.5 shrink-0"
                onClick={handleGenerateBulkRestockForDeficits}
                title={`Generate Bulk Restock (${deficitItems.length} items)`}
              >
                <PackagePlus className="w-4 h-4" />
                <span className="hidden lg:inline">Generate Bulk Restock ({deficitItems.length} items)</span>
              </Button>
            </div>
          )}

          {/* Duplicate Stock Items Alert Banner */}
          {duplicateItemGroups.length > 0 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-amber-300 bg-amber-50/90 dark:bg-amber-950/40 dark:border-amber-800 text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-200/80 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 shrink-0">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm">
                    Duplicate Inventory Cards Detected ({duplicateItemGroups.length} item{duplicateItemGroups.length === 1 ? "" : "s"})
                  </h4>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    Found multiple separate cards for{" "}
                    <span className="font-semibold underline">
                      {duplicateItemGroups.map((g) => `${g.name} (${g.items.length} cards, total: ${g.totalQty} units)`).join(", ")}
                    </span>
                    . Merge them now into a single card with combined quantity.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs h-9 gap-1.5 shrink-0 shadow-xs"
                onClick={handleMergeDuplicateItems}
                disabled={isMergingDuplicates}
              >
                {isMergingDuplicates ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                <span>Merge Duplicate Cards</span>
              </Button>
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <CardTitle>In Stock Items (Store & Consumables)</CardTitle>
                  <CardDescription>Trade materials, consumables, and stock items valued under Current Assets on your Balance Sheet.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        onClick={() => setIsAuditModalOpen(true)}
                        variant="outline"
                        size="sm"
                        className="text-xs h-9 gap-0 lg:gap-1.5"
                        title="Stock Audit Record"
                    >
                        <UserCheck className="h-4 w-4 text-primary" />
                        <span className="hidden lg:inline">Stock Audit Record</span>
                    </Button>

                    {/* Export Stock Dropdown */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-9 gap-0 lg:gap-1.5"
                          title="Export Stock Data (CSV)"
                        >
                          <Download className="h-4 w-4 text-emerald-600" />
                          <span className="hidden lg:inline">Export</span>
                          <ChevronsUpDown className="h-3 w-3 opacity-60 ml-0.5 hidden lg:inline" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="text-xs">
                        <DropdownMenuItem
                          onClick={handleExportAllInventory}
                          className="gap-2 cursor-pointer"
                        >
                          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                          <span>Export All ({inventory.length} items)</span>
                        </DropdownMenuItem>
                        {selectedItems.size > 0 && (
                          <DropdownMenuItem
                            onClick={handleExportSelectedInventory}
                            className="gap-2 cursor-pointer"
                          >
                            <Download className="h-4 w-4 text-primary" />
                            <span>Export Selected ({selectedItems.size} items)</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={downloadInventoryTemplate}
                          className="gap-2 cursor-pointer"
                        >
                          <FileText className="h-4 w-4 text-blue-600" />
                          <span>Download Import Template (CSV)</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {selectedItems.size > 0 && (
                        <Button onClick={() => handleOpenCreateRequisition()} variant="default" size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold" title={`Create a Requisition (${selectedItems.size})`}>
                            <ShoppingCart className="mr-0 lg:mr-2 h-4 w-4" />
                            <span className="hidden lg:inline">Create a Requisition ({selectedItems.size})</span>
                        </Button>
                    )}
                    {canBulkDelete && selectedItems.size > 0 && (
                         <Button onClick={() => setIsBulkDeleteInventoryOpen(true)} variant="destructive" size="sm" title={`Delete (${selectedItems.size})`}>
                            <Trash2 className="mr-0 lg:mr-2 h-4 w-4" />
                            <span className="hidden lg:inline">Delete ({selectedItems.size})</span>
                        </Button>
                    )}
                    <Button onClick={() => handleOpenCategoryDialog(null)} variant="outline" size="sm" disabled={!canManageInventory} title={!canManageInventory ? "Permission required: Manage Stock Inventory Catalog" : "Manage Categories"}>
                        <Settings className="mr-0 lg:mr-2 h-4 w-4" />
                        <span className="hidden lg:inline">Manage Categories</span>
                    </Button>
                    <div className="flex items-center">
                      <Button
                        onClick={() => setIsAddMultipleItemsOpen(true)}
                        size="sm"
                        disabled={storeCategories.length === 0 || !canManageInventory}
                        title={!canManageInventory ? "Permission required: Manage Stock Inventory Catalog" : "Add Item(s) to Stock"}
                        className="rounded-r-none"
                      >
                        <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" />
                        <span className="hidden lg:inline">Add Item(s)</span>
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            size="sm"
                            disabled={storeCategories.length === 0 || !canManageInventory}
                            className="rounded-l-none border-l border-primary-foreground/20 px-2"
                            title={!canManageInventory ? "Permission required: Manage Stock Inventory Catalog" : "Add Item Options"}
                          >
                            <ChevronsUpDown className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="text-xs">
                          <DropdownMenuItem onClick={() => setIsAddMultipleItemsOpen(true)} className="gap-2 cursor-pointer">
                            <Boxes className="h-4 w-4 text-emerald-600" />
                            <span>Add Item(s) — Multi & Single Entry</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleOpenItemDialog(null, 'new', false)} className="gap-2 cursor-pointer">
                            <Package className="h-4 w-4 text-primary" />
                            <span>Add Single Store Item</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
                {storeCategories.length > 0 ? (
                    <Tabs value={activeTab || ""} onValueChange={setActiveTab}>
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
                            <TabsList className="overflow-x-auto whitespace-nowrap max-w-full">
                                {storeCategories.map(cat => (
                                    <TabsTrigger key={cat.id} value={cat.id}>{cat.name}</TabsTrigger>
                                ))}
                            </TabsList>
                            <div className="flex items-center gap-2 flex-shrink-0 w-full sm:w-auto justify-between sm:justify-end">
                                {/* View Mode Switcher */}
                                <div className="flex items-center rounded-lg border bg-background p-1 shadow-xs shrink-0">
                                    <Button
                                        type="button"
                                        variant={viewMode === "grid" ? "default" : "ghost"}
                                        size="sm"
                                        className="h-7 px-2.5 text-xs gap-0 lg:gap-1.5"
                                        onClick={() => handleSetViewMode("grid")}
                                        title="Grid View (POS Cards)"
                                    >
                                        <LayoutGrid className="h-3.5 w-3.5" />
                                        <span className="hidden lg:inline">Grid</span>
                                    </Button>
                                    <Button
                                        type="button"
                                        variant={viewMode === "list" ? "default" : "ghost"}
                                        size="sm"
                                        className="h-7 px-2.5 text-xs gap-0 lg:gap-1.5"
                                        onClick={() => handleSetViewMode("list")}
                                        title="List View (Table)"
                                    >
                                        <List className="h-3.5 w-3.5" />
                                        <span className="hidden lg:inline">List</span>
                                    </Button>
                                </div>
                                <div className="relative w-full sm:w-64">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        placeholder="Search in stock items..."
                                        className="pl-9 h-9"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                         {storeCategories.map(cat => (
                            <TabsContent key={cat.id} value={cat.id}>
                                {viewMode === "grid" ? (
                                    <InventoryGrid 
                                        items={filteredInStockItems.filter(item => item.inventoryCategoryId === cat.id)} 
                                        currency={currency}
                                        exchangeRates={exchangeRates}
                                        categories={storeCategories}
                                        selectedItems={selectedItems}
                                        onSelectionChange={handleSelectionChange} 
                                        onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                                        onDelete={promptDeleteItem}
                                        onMove={handleOpenMoveDialog}
                                        onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                                        onPreviewInvoice={handlePreviewInvoice}
                                        onPreviewImage={handlePreviewImage}
                                        onPreview={handleOpenItemPreview}
                                        onGenerateRestock={handleGenerateRestockForItem}
                                        onToggleAssetType={handleToggleFixedAsset}
                                        isFixedAssetView={false}
                                    />
                                ) : (
                                    <InventoryTable 
                                        items={filteredInStockItems.filter(item => item.inventoryCategoryId === cat.id)} 
                                        currency={currency}
                                        exchangeRates={exchangeRates}
                                        selectedItems={selectedItems}
                                        onSelectionChange={handleSelectionChange} 
                                        onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                                        onDelete={promptDeleteItem}
                                        onMove={handleOpenMoveDialog}
                                        onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                                        onPreviewInvoice={handlePreviewInvoice}
                                        onPreviewImage={handlePreviewImage}
                                        onPreview={handleOpenItemPreview}
                                        onGenerateRestock={handleGenerateRestockForItem}
                                        onToggleAssetType={handleToggleFixedAsset}
                                        isFixedAssetView={false}
                                    />
                                )}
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
              <div className="flex items-center gap-2">
                <CardTitle>Out of Stock Items</CardTitle>
                {outOfStockItems.length > 0 && (
                  <Badge variant="destructive" className="text-xs px-2 py-0.5 font-bold">
                    {outOfStockItems.length} Depleted
                  </Badge>
                )}
              </div>
              <CardDescription>Store inventory items with zero or negative stock. Add stock to replenish them, or categorize unclassified items.</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={outOfStockActiveTab} onValueChange={setOutOfStockActiveTab}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
                  <TabsList className="overflow-x-auto whitespace-nowrap max-w-full">
                    {/* All Out of Stock Items */}
                    <TabsTrigger value="all" className="gap-1.5">
                      <span>All</span>
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                        {outOfStockItems.length}
                      </Badge>
                    </TabsTrigger>

                    {/* Uncategorized Items */}
                    <TabsTrigger value="uncategorized" className="gap-1.5">
                      <span>Uncategorized</span>
                      {uncategorizedOutOfStockCount > 0 && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4 font-mono font-bold">
                          {uncategorizedOutOfStockCount}
                        </Badge>
                      )}
                    </TabsTrigger>

                    {/* Specific Store Categories */}
                    {storeCategories.map(cat => {
                      const count = outOfStockItems.filter(it => !isItemUncategorized(it) && it.inventoryCategoryId === cat.id).length;
                      return (
                        <TabsTrigger key={`out-of-stock-${cat.id}`} value={cat.id} className="gap-1.5">
                          <span>{cat.name}</span>
                          {count > 0 && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                              {count}
                            </Badge>
                          )}
                        </TabsTrigger>
                      );
                    })}
                  </TabsList>

                  <div className="flex items-center gap-2 flex-shrink-0 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="flex items-center rounded-lg border bg-background p-1 shadow-xs shrink-0">
                      <Button
                        type="button"
                        variant={viewMode === "grid" ? "default" : "ghost"}
                        size="sm"
                        className="h-7 px-2.5 text-xs gap-0 lg:gap-1.5"
                        onClick={() => handleSetViewMode("grid")}
                        title="Grid View (POS Cards)"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        <span className="hidden lg:inline">Grid</span>
                      </Button>
                      <Button
                        type="button"
                        variant={viewMode === "list" ? "default" : "ghost"}
                        size="sm"
                        className="h-7 px-2.5 text-xs gap-0 lg:gap-1.5"
                        onClick={() => handleSetViewMode("list")}
                        title="List View (Table)"
                      >
                        <List className="h-3.5 w-3.5" />
                        <span className="hidden lg:inline">List</span>
                      </Button>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search out of stock..."
                        className="pl-9 h-9"
                        value={outOfStockSearchTerm}
                        onChange={(e) => setOutOfStockSearchTerm(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {["all", "uncategorized", ...storeCategories.map(c => c.id)].map(tabId => (
                  <TabsContent key={`out-of-stock-${tabId}`} value={tabId}>
                    {filteredOutOfStockItems.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground border rounded-xl bg-muted/10">
                        <Package className="h-10 w-10 text-muted-foreground/50 mb-2" />
                        <p className="font-semibold text-foreground">No out of stock items in this view.</p>
                        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                          {outOfStockSearchTerm
                            ? "No items match your search term."
                            : tabId === "uncategorized"
                            ? "There are currently no uncategorized out of stock items."
                            : "All items in this category currently have available stock."}
                        </p>
                      </div>
                    ) : viewMode === "grid" ? (
                      <InventoryGrid 
                        items={filteredOutOfStockItems} 
                        currency={currency}
                        exchangeRates={exchangeRates}
                        categories={inventoryCategories}
                        selectedItems={selectedItems}
                        onSelectionChange={handleSelectionChange} 
                        onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                        onDelete={promptDeleteItem}
                        onMove={handleOpenMoveDialog}
                        onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                        onPreviewInvoice={handlePreviewInvoice}
                        onPreviewImage={handlePreviewImage}
                        onPreview={handleOpenItemPreview}
                        onGenerateRestock={handleGenerateRestockForItem}
                        onToggleAssetType={handleToggleFixedAsset}
                        isFixedAssetView={false}
                        isOutOfStock={true}
                      />
                    ) : (
                      <InventoryTable 
                        items={filteredOutOfStockItems} 
                        currency={currency}
                        exchangeRates={exchangeRates}
                        categories={inventoryCategories}
                        selectedItems={selectedItems}
                        onSelectionChange={handleSelectionChange} 
                        onEdit={(item, mode) => handleOpenItemDialog(item, mode)} 
                        onDelete={promptDeleteItem}
                        onMove={handleOpenMoveDialog}
                        onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                        onPreviewInvoice={handlePreviewInvoice}
                        onPreviewImage={handlePreviewImage}
                        onPreview={handleOpenItemPreview}
                        onGenerateRestock={handleGenerateRestockForItem}
                        onToggleAssetType={handleToggleFixedAsset}
                        isFixedAssetView={false}
                        isOutOfStock={true}
                      />
                    )}
                  </TabsContent>
                ))}
              </Tabs>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ==================== TAB 2: FIXED ASSETS & EQUIPMENT (NON-CURRENT ASSETS) ==================== */}
        <TabsContent value="fixed-assets" className="space-y-6 mt-0">
          {/* Accounting Classification Info Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Total Fixed Assets</CardDescription>
                <CardTitle className="text-2xl font-bold">{fixedAssetsInventory.length} Asset{fixedAssetsInventory.length === 1 ? '' : 's'}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  {fixedAssetsInventory.reduce((s, i) => s + Math.max(0, i.quantity || 0), 0)} total unit(s) in company custody
                </p>
              </CardContent>
            </Card>

            <Card className="bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Total Asset Value (CAPEX)</CardDescription>
                <CardTitle className="text-2xl font-bold">{getCurrencySymbol(currency)}{totalFixedAssetsValue.toLocaleString()}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Recorded under Non-Current Assets on the Balance Sheet
                </p>
              </CardContent>
            </Card>

            <Card className="bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Balance Sheet Protection</CardDescription>
                <CardTitle className="text-base font-bold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <CheckCircle className="h-4 w-4 text-emerald-600" />
                  Zero Double-Counting
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Assets here are automatically excluded from Current Asset Store Inventory.
                </p>
              </CardContent>
            </Card>
          </div>

          {unsyncedCapexRequests.length > 0 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/30 dark:border-indigo-900">
              <div className="flex items-center gap-3">
                <RefreshCw className="h-5 w-5 text-indigo-600 shrink-0" />
                <div>
                  <h4 className="font-bold text-sm">
                    {unsyncedCapexRequests.length} Asset Register Record(s) Available to Sync
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Found {unsyncedCapexRequests.length} Non-Current Asset(s) in your Asset Register that are not yet listed in this tab.
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={handleSyncAssetRegisterToInventory} disabled={isSaving} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                <RefreshCw className={cn("h-4 w-4 mr-1.5", isSaving && "animate-spin")} />
                Sync Asset Register Now
              </Button>
            </div>
          )}

          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Warehouse className="h-5 w-5 text-indigo-600" />
                    Company Fixed Assets & Equipment (Non-Current Assets)
                  </CardTitle>
                  <CardDescription>
                    Assets added from the Asset Inspection / Register page or directly here. Tracked physically in Inventory while accounted for under Non-Current Assets on the Balance Sheet.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canBulkDelete && selectedItems.size > 0 && (
                    <Button onClick={() => setIsBulkDeleteInventoryOpen(true)} variant="destructive" size="sm">
                      <Trash2 className="mr-1.5 h-4 w-4" />
                      Delete ({selectedItems.size})
                    </Button>
                  )}
                  <Button
                    onClick={() => handleOpenItemDialog(null, 'new', true)}
                    size="sm"
                    disabled={!canManageInventory}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  >
                    <PlusCircle className="mr-1.5 h-4 w-4" />
                    Add Fixed Asset
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="text-xs text-muted-foreground">
                  Showing {filteredFixedAssetsItems.length} fixed asset record(s)
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="flex items-center rounded-lg border bg-background p-1 shadow-xs shrink-0">
                    <Button
                      type="button"
                      variant={viewMode === "grid" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 px-2.5 text-xs gap-1.5"
                      onClick={() => handleSetViewMode("grid")}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span className="hidden lg:inline">Grid</span>
                    </Button>
                    <Button
                      type="button"
                      variant={viewMode === "list" ? "default" : "ghost"}
                      size="sm"
                      className="h-7 px-2.5 text-xs gap-1.5"
                      onClick={() => handleSetViewMode("list")}
                    >
                      <List className="h-3.5 w-3.5" />
                      <span className="hidden lg:inline">List</span>
                    </Button>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search fixed assets..."
                      className="pl-9 h-9"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {viewMode === "grid" ? (
                <InventoryGrid
                  items={filteredFixedAssetsItems}
                  currency={currency}
                  exchangeRates={exchangeRates}
                  categories={inventoryCategories}
                  selectedItems={selectedItems}
                  onSelectionChange={handleSelectionChange}
                  onEdit={(item, mode) => handleOpenItemDialog(item, mode)}
                  onDelete={promptDeleteItem}
                  onMove={handleOpenMoveDialog}
                  onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                  onPreviewInvoice={handlePreviewInvoice}
                  onPreviewImage={handlePreviewImage}
                  onPreview={handleOpenItemPreview}
                  onGenerateRestock={handleGenerateRestockForItem}
                  onToggleAssetType={handleToggleFixedAsset}
                  isFixedAssetView={true}
                />
              ) : (
                <InventoryTable
                  items={filteredFixedAssetsItems}
                  currency={currency}
                  exchangeRates={exchangeRates}
                  selectedItems={selectedItems}
                  onSelectionChange={handleSelectionChange}
                  onEdit={(item, mode) => handleOpenItemDialog(item, mode)}
                  onDelete={promptDeleteItem}
                  onMove={handleOpenMoveDialog}
                  onMoveToRequisition={handleOpenMoveToRequisitionDialog}
                  onPreviewInvoice={handlePreviewInvoice}
                  onPreviewImage={handlePreviewImage}
                  onPreview={handleOpenItemPreview}
                  onGenerateRestock={handleGenerateRestockForItem}
                  onToggleAssetType={handleToggleFixedAsset}
                  isFixedAssetView={true}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      
      {/* Item Dialog */}
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSaveItem}>
            <DialogHeader>
              <DialogTitle>{getDialogTitle()}</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {dialogMode !== 'add-stock' && (
                <div className="space-y-2">
                  <Label>Accounting Classification</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={!editingItem?.isNonCurrentAsset ? "default" : "outline"}
                      size="sm"
                      className="h-9 text-xs justify-start gap-1.5"
                      onClick={() => setEditingItem(prev => ({
                        ...prev!,
                        isNonCurrentAsset: false,
                        inventoryCategoryId: (!prev?.inventoryCategoryId || nonCurrentCategoryIds.has(prev.inventoryCategoryId))
                          ? (storeCategories[0]?.id || '')
                          : prev.inventoryCategoryId
                      }))}
                    >
                      <Package className="h-3.5 w-3.5" />
                      <span>Store Stock (Current)</span>
                    </Button>
                    <Button
                      type="button"
                      variant={editingItem?.isNonCurrentAsset ? "default" : "outline"}
                      size="sm"
                      className={cn("h-9 text-xs justify-start gap-1.5", editingItem?.isNonCurrentAsset && "bg-indigo-600 hover:bg-indigo-700 text-white")}
                      onClick={() => setEditingItem(prev => ({
                        ...prev!,
                        isNonCurrentAsset: true,
                      }))}
                    >
                      <Warehouse className="h-3.5 w-3.5" />
                      <span>Fixed Asset (CAPEX)</span>
                    </Button>
                  </div>
                </div>
              )}
              {!editingItem?.isNonCurrentAsset && dialogMode !== 'edit' && (
                <div className="p-3 bg-muted/40 rounded-lg border space-y-2.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                    Acquisition Source / Accounting Entry
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5 text-xs">
                    <Button
                      type="button"
                      size="sm"
                      variant={singleAcquisitionSource === 'OPENING_STOCK' ? 'default' : 'outline'}
                      className={cn(
                        "h-auto py-1.5 px-2 flex flex-col text-[11px] items-start text-left gap-0.5",
                        singleAcquisitionSource === 'OPENING_STOCK' && "bg-emerald-600 hover:bg-emerald-700 text-white"
                      )}
                      onClick={() => setSingleAcquisitionSource('OPENING_STOCK')}
                    >
                      <span className="font-semibold">Opening Stock</span>
                      <span className="text-[9px] opacity-80 leading-tight">Owner Equity / No PO</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={singleAcquisitionSource === 'DIRECT_PURCHASE_PAID' ? 'default' : 'outline'}
                      className={cn(
                        "h-auto py-1.5 px-2 flex flex-col text-[11px] items-start text-left gap-0.5",
                        singleAcquisitionSource === 'DIRECT_PURCHASE_PAID' && "bg-blue-600 hover:bg-blue-700 text-white"
                      )}
                      onClick={() => setSingleAcquisitionSource('DIRECT_PURCHASE_PAID')}
                    >
                      <span className="font-semibold">Paid Purchase</span>
                      <span className="text-[9px] opacity-80 leading-tight">Company cash paid</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={singleAcquisitionSource === 'DIRECT_PURCHASE_UNPAID' ? 'default' : 'outline'}
                      className={cn(
                        "h-auto py-1.5 px-2 flex flex-col text-[11px] items-start text-left gap-0.5",
                        singleAcquisitionSource === 'DIRECT_PURCHASE_UNPAID' && "bg-amber-600 hover:bg-amber-700 text-white"
                      )}
                      onClick={() => setSingleAcquisitionSource('DIRECT_PURCHASE_UNPAID')}
                    >
                      <span className="font-semibold">Credit Purchase</span>
                      <span className="text-[9px] opacity-80 leading-tight">Supplier owed (AP)</span>
                    </Button>
                  </div>

                  {singleAcquisitionSource !== 'OPENING_STOCK' && (
                    <div className="pt-2 border-t grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]">Supplier / Vendor</Label>
                        <Popover open={singleVendorPopoverOpen} onOpenChange={setSingleVendorPopoverOpen}>
                          <div className="flex items-center gap-1">
                            <PopoverTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                className="w-full justify-between h-7 text-xs bg-background font-normal"
                              >
                                <span className="truncate">
                                  {singleVendorName || "Select or create a supplier..."}
                                </span>
                                <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </PopoverTrigger>
                            {singleVendorName && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                                onClick={() => {
                                  setSingleVendorName("");
                                  setSingleVendorId("");
                                }}
                                title="Clear vendor"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                          <PopoverContent className="w-[280px] sm:w-[320px] p-0" align="start">
                            <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                              <CommandInput
                                placeholder="Search or type new supplier..."
                                value={singleVendorSearch}
                                onValueChange={setSingleVendorSearch}
                                className="h-8 text-xs"
                              />
                              <CommandList>
                                <CommandEmpty>
                                  {singleVendorSearch.trim() ? (
                                    <div className="p-2">
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="w-full text-xs justify-start text-primary font-medium hover:bg-primary/10"
                                        onClick={async () => {
                                          const name = singleVendorSearch.trim();
                                          setSingleVendorName(name);
                                          setSingleVendorId("");
                                          setSingleVendorPopoverOpen(false);
                                          try {
                                            await addSupplier({ name });
                                            toast({ title: "Supplier Created", description: `"${name}" added to client base.` });
                                          } catch (e: any) {
                                            console.warn("Could not save supplier:", e);
                                          }
                                        }}
                                      >
                                        <PlusCircle className="mr-1.5 h-3.5 w-3.5 text-primary" />
                                        Create & Select "{singleVendorSearch.trim()}"
                                      </Button>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-muted-foreground p-3 block text-center">No suppliers found</span>
                                  )}
                                </CommandEmpty>
                                <CommandGroup>
                                  {suppliers.map((s) => {
                                    const isSelected = singleVendorId === s.id || singleVendorName === s.name;
                                    return (
                                      <CommandItem
                                        key={s.id}
                                        value={s.name}
                                        onSelect={() => {
                                          setSingleVendorName(s.name);
                                          setSingleVendorId(s.id);
                                          setSingleVendorPopoverOpen(false);
                                        }}
                                        className="text-xs flex items-center justify-between cursor-pointer"
                                      >
                                        <div className="flex items-center gap-2 truncate">
                                          <Check className={cn("h-3.5 w-3.5 text-primary", isSelected ? "opacity-100" : "opacity-0")} />
                                          <span className="font-medium truncate">{s.name}</span>
                                          {s.phone && <span className="text-[10px] text-muted-foreground shrink-0">({s.phone})</span>}
                                        </div>
                                      </CommandItem>
                                    );
                                  })}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      </div>
                      {singleAcquisitionSource === 'DIRECT_PURCHASE_PAID' && (
                        <div className="space-y-1">
                          <Label className="text-[11px]">Payment Method</Label>
                          <Select value={singlePaymentMethod} onValueChange={setSinglePaymentMethod}>
                            <SelectTrigger className="h-7 text-xs bg-background">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                              <SelectItem value="Cash">Cash</SelectItem>
                              <SelectItem value="POS">POS / Card</SelectItem>
                              <SelectItem value="Cheque">Cheque</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="item-currency">Currency</Label>
                <Select
                  value={editingItem?.currency || currency || "NGN"}
                  onValueChange={(val) => {
                    const rate = exchangeRates[val] || 1;
                    setEditingItem((prev) => ({ ...prev!, currency: val, exchangeRate: rate }));
                  }}
                  disabled={dialogMode === 'add-stock'}
                >
                  <SelectTrigger id="item-currency">
                    <SelectValue placeholder="Select currency..." />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) - {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="item-name">Name</Label>
                <Input id="item-name" name="name" value={editingItem?.name || ''} onChange={e => setEditingItem(prev => ({...prev!, name: e.target.value}))} required disabled={dialogMode === 'add-stock'} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="item-quantity">{dialogMode === 'add-stock' ? 'Quantity to Add' : 'Quantity'}</Label>
                    <Input id="item-quantity" name="quantity" type="number" value={editingItem?.quantity || ''} onChange={handleQuantityChange} required placeholder="0" />
                    {originalItem && originalItem.quantity < 0 && dialogMode === 'add-stock' && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                        Current Deficit: {originalItem.quantity} units. Adding {editingItem?.quantity || 0} unit(s) will leave {originalItem.quantity + (editingItem?.quantity || 0) < 0 ? `Deficit: ${originalItem.quantity + (editingItem?.quantity || 0)}` : `${originalItem.quantity + (editingItem?.quantity || 0)} units available in stock`}.
                      </p>
                    )}
                </div>
                <div className="space-y-2">
                    <Label htmlFor="item-price">Unit Price ({getCurrencySymbol(editingItem?.currency || currency)})</Label>
                    <Input id="item-price" name="price" type="number" step="0.01" value={editingItem?.price || 0} onChange={handleUnitPriceChange} required />
                </div>
              </div>
               <div className="space-y-2">
                    <Label htmlFor="item-total-price">Total Price ({getCurrencySymbol(editingItem?.currency || currency)})</Label>
                    <Input id="item-total-price" name="total-price" type="number" step="0.01" value={totalPrice} onChange={handleTotalPriceChange} />
                    {editingItem?.currency && editingItem.currency !== currency && totalPrice > 0 && (
                      <div className="text-xs text-blue-600 dark:text-blue-400 font-medium bg-blue-50/70 dark:bg-blue-950/40 p-2 rounded border border-blue-100 dark:border-blue-900/50">
                        <span>Base Currency Equivalent:</span>{" "}
                        <span className="font-bold font-mono">
                          ≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(totalPrice, editingItem.currency, currency, exchangeRates, editingItem.exchangeRate).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                </div>
              {!editingItem?.isNonCurrentAsset && (
                <div className="space-y-2">
                  <Label htmlFor="item-category">Store Category</Label>
                   <Select name="inventoryCategoryId" required value={editingItem?.inventoryCategoryId} onValueChange={value => setEditingItem(prev => ({...prev!, inventoryCategoryId: value}))} disabled={dialogMode === 'add-stock'}>
                      <SelectTrigger>
                          <SelectValue placeholder="Select a category" />
                      </SelectTrigger>
                      <SelectContent>
                          {storeCategories.map(cat => (
                              <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                          ))}
                      </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="item-image">Item Image</Label>
                <div className="flex flex-wrap items-center gap-2">
                  {editingItem?.imageUrl && <Image src={editingItem.imageUrl} alt="Current image" width={64} height={64} className="rounded-md object-contain border p-1" />}
                  <Input id="item-image" name="image" type="file" accept="image/*" onChange={(e) => setUploadFileState(e.target.files?.[0] || null)} className="max-w-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => { setCameraCaptureTarget('image'); setIsCameraCaptureOpen(true); }} title="Snap with Camera">
                    <Camera className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFmPickerTarget('image');
                      setIsFmPickerOpen(true);
                    }}
                    className="h-9 text-xs gap-1 bg-amber-50/50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900"
                    title="Link Image from File Manager"
                  >
                    <Folder className="h-3.5 w-3.5 text-amber-500" />
                    <span>File Manager</span>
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
                <div className="flex flex-wrap items-center gap-2">
                  {editingItem?.invoicePath && <Button variant="outline" size="sm" type="button" onClick={() => handlePreviewInvoice(editingItem as InventoryItem)}>{editingItem.invoicePath.split('/').pop()}</Button>}
                  <Input id="item-invoice" name="invoice" type="file" multiple onChange={async (e) => { const f = await combineUploadedFiles(e.target.files, 'item_invoice'); setInvoiceFileState(f); }} className="max-w-xs" />
                  <Button type="button" variant="outline" size="icon" onClick={() => { setCameraCaptureTarget('invoice'); setIsCameraCaptureOpen(true); }} title="Snap with Camera">
                    <Camera className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setFmPickerTarget('invoice');
                      setIsFmPickerOpen(true);
                    }}
                    className="h-9 text-xs gap-1 bg-amber-50/50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900"
                    title="Link Invoice from File Manager"
                  >
                    <Folder className="h-3.5 w-3.5 text-amber-500" />
                    <span>File Manager</span>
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
      
      {/* Create Requisition Dialog (From Inventory Items) */}
      <Dialog open={isCreateRequisitionDialogOpen} onOpenChange={setIsCreateRequisitionDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Requisition</DialogTitle>
            <DialogDescription>Create a requisition for items or services.</DialogDescription>
          </DialogHeader>

          {requisitionFormData && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 py-2">
                {/* LEFT COLUMN */}
                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="inv-req-currency">Currency</Label>
                        <Select
                            value={requisitionFormData.currency || currency || 'NGN'}
                            onValueChange={(val) => {
                                const rate = exchangeRates[val] || 1;
                                setRequisitionFormData(prev => prev ? ({ ...prev, currency: val, exchangeRate: rate }) : null);
                            }}
                        >
                            <SelectTrigger id="inv-req-currency">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {SUPPORTED_CURRENCIES.map(c => (
                                    <SelectItem key={c.code} value={c.code}>
                                        {c.code} ({c.symbol}) - {c.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-po-no">Purchase No.</Label>
                        <div className="flex items-center gap-2">
                            <Input
                                id="inv-req-po-no"
                                value={requisitionFormData.purchaseOrderNumber || ''}
                                onChange={(e) => setRequisitionFormData(prev => ({...prev!, purchaseOrderNumber: e.target.value}))}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => setRequisitionFormData(prev => ({...prev!, purchaseOrderNumber: generatePurchaseOrderNumber({ date: new Date(), existingRequests: requests })}))}
                                title="Generate New Number"
                            >
                                <RefreshCw className="h-4 w-4"/>
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-date">Date</Label>
                        <Input
                            id="inv-req-date"
                            type="date"
                            value={requisitionFormData.date ? (() => {
                                try {
                                    return format(new Date(requisitionFormData.date), 'yyyy-MM-dd');
                                } catch {
                                    return '';
                                }
                            })() : ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const [y, m, d] = val.split('-').map(Number);
                                const existingDate = requisitionFormData.date ? new Date(requisitionFormData.date) : new Date();
                                existingDate.setFullYear(y, m - 1, d);
                                setRequisitionFormData(prev => prev ? ({ ...prev, date: existingDate.toISOString() }) : null);
                            }}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-association">Request Association</Label>
                        <Select
                            value={requisitionFormData.requestAssociation || "FOR_STOCK"}
                            onValueChange={(val) => {
                                setRequisitionFormData(prev => {
                                    if (!prev) return prev;
                                    const nextIsFromStock = val === 'FROM_STOCK';
                                    const nextIsBalanceSheetAsset = val === 'NON_CURRENT_ASSET' || val === 'FOR_STOCK';
                                    const updatedItems = (prev.items || []).map(it => {
                                        if (nextIsFromStock) {
                                            return { ...it, price: 0 };
                                        }
                                        if ((it.price === 0 || !it.price) && it.inventoryItemId) {
                                            const invItem = inventory.find(inv => inv.id === it.inventoryItemId);
                                            if (invItem) {
                                                return { ...it, price: invItem.price || 0 };
                                            }
                                        }
                                        return it;
                                    });
                                    const updatedTotal = nextIsFromStock
                                        ? 0
                                        : updatedItems.reduce((s, it) => s + (it.price || 0) * (it.quantity || 1), 0);
                                    return {
                                        ...prev,
                                        requestAssociation: val,
                                        jobOrderId: nextIsBalanceSheetAsset ? "" : (prev.jobOrderId || ""),
                                        items: updatedItems,
                                        totalCost: updatedTotal,
                                    };
                                });
                                if (val === 'FROM_STOCK') {
                                    setReqIsDirectAmount(false);
                                }
                            }}
                        >
                            <SelectTrigger id="inv-req-association">
                                <SelectValue placeholder="Select type..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="GENERAL_EXPENSE">General Expenses</SelectItem>
                                <SelectItem value="FOR_STOCK">For Stock (Restocking)</SelectItem>
                                <SelectItem value="FROM_STOCK">From Stock (Issue from Store)</SelectItem>
                                <SelectItem value="NON_CURRENT_ASSET">Non-Current Asset (Fixed Asset / CAPEX)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {requisitionFormData.requestAssociation !== 'NON_CURRENT_ASSET' &&
                      requisitionFormData.requestAssociation !== 'FOR_STOCK' && (
                        <div className="space-y-2">
                            <Label htmlFor="inv-req-job-order">Job Association (Optional)</Label>
                            <Popover open={reqJobOrderPopoverOpen} onOpenChange={setReqJobOrderPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={reqJobOrderPopoverOpen}
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                            {requisitionFormData.jobOrderId
                                                ? (() => {
                                                    const jo = jobOrders.find(j => j.id === requisitionFormData.jobOrderId);
                                                    return jo ? `#${jo.jobOrderNumber} - ${jo.customerName}` : "None (No Job Linked)";
                                                })()
                                                : "None (No Job Linked)"
                                            }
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
                                                        setRequisitionFormData(prev => ({ ...prev!, jobOrderId: "" }));
                                                        setReqJobOrderPopoverOpen(false);
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", !requisitionFormData.jobOrderId ? "opacity-100" : "opacity-0")} />
                                                    None (No Job Linked)
                                                </CommandItem>
                                                <Separator className="my-1" />
                                                {jobOrders.map((jo) => (
                                                    <CommandItem
                                                        key={jo.id}
                                                        value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                                        onSelect={() => {
                                                            setRequisitionFormData(prev => ({ ...prev!, jobOrderId: jo.id }));
                                                            setReqJobOrderPopoverOpen(false);
                                                        }}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", requisitionFormData.jobOrderId === jo.id ? "opacity-100" : "opacity-0")} />
                                                        #{jo.jobOrderNumber} - {jo.customerName}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                    )}

                    {requisitionFormData.requestAssociation !== 'FROM_STOCK' && (
                        <>
                            <div className="space-y-2">
                                <Label htmlFor="inv-req-vendor-name">Vendor Name (Supplier)</Label>
                                <Popover open={reqVendorPopoverOpen} onOpenChange={setReqVendorPopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={reqVendorPopoverOpen}
                                            className="w-full justify-between"
                                        >
                                            <span className="truncate">
                                                {requisitionFormData.vendorName || "Select or create a supplier..."}
                                            </span>
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                            <CommandInput
                                                placeholder="Search or type to create..."
                                                onValueChange={(search) => setReqVendorSearch(search)}
                                            />
                                            <CommandList>
                                                <CommandEmpty>
                                                    <Button
                                                        variant="ghost"
                                                        className="w-full text-xs"
                                                        type="button"
                                                        onClick={() => {
                                                            setRequisitionFormData(prev => ({ ...prev!, vendorName: reqVendorSearch, vendorId: "" }));
                                                            setReqVendorPopoverOpen(false);
                                                        }}
                                                    >
                                                        Create "{reqVendorSearch}"
                                                    </Button>
                                                </CommandEmpty>
                                                <CommandGroup>
                                                    {suppliers.map(s => {
                                                        const isSelected = requisitionFormData.vendorId === s.id || requisitionFormData.vendorName === s.name;
                                                        return (
                                                            <CommandItem
                                                                key={s.id}
                                                                value={s.name}
                                                                onSelect={() => {
                                                                    setRequisitionFormData(prev => ({
                                                                        ...prev!,
                                                                        vendorId: s.id,
                                                                        vendorName: s.name,
                                                                        vendorAddress: s.address || "",
                                                                    }));
                                                                    setReqVendorPopoverOpen(false);
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                                                {s.name}
                                                            </CommandItem>
                                                        );
                                                    })}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="inv-req-vendor-address">Vendor Address</Label>
                                <Textarea
                                    id="inv-req-vendor-address"
                                    value={requisitionFormData.vendorAddress || ''}
                                    onChange={(e) => setRequisitionFormData(prev => ({...prev!, vendorAddress: e.target.value}))}
                                    placeholder="Vendor physical address..."
                                    rows={2}
                                />
                            </div>
                        </>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-assign-to">Assign To</Label>
                        <Popover open={reqAssignToPopoverOpen} onOpenChange={setReqAssignToPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button variant="outline" role="combobox" className="w-full justify-between">
                                    <span className="truncate">
                                        {requisitionFormData.assignedToIds && requisitionFormData.assignedToIds.length > 0
                                            ? requisitionFormData.assignedToIds.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ')
                                            : "Nobody (Unassigned)"}
                                    </span>
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                <Command>
                                    <CommandInput placeholder="Search users..." />
                                    <CommandList>
                                        <CommandEmpty>No users found.</CommandEmpty>
                                        <CommandGroup>
                                            <CommandItem
                                                onSelect={() => {
                                                    setRequisitionFormData(p => ({ ...p!, assignedToIds: [] }));
                                                }}
                                                className="text-muted-foreground italic font-medium cursor-pointer"
                                            >
                                                <Check className={cn("mr-2 h-4 w-4", (!requisitionFormData.assignedToIds || requisitionFormData.assignedToIds.length === 0) ? "opacity-100" : "opacity-0")} />
                                                -- Nobody (Unassigned) --
                                            </CommandItem>
                                            {users.map(u => {
                                                const isSelected = requisitionFormData.assignedToIds?.includes(u.id);
                                                return (
                                                    <CommandItem
                                                        key={u.id}
                                                        onSelect={() => {
                                                            const newIds = isSelected
                                                                ? requisitionFormData.assignedToIds?.filter(id => id !== u.id) || []
                                                                : [...(requisitionFormData.assignedToIds || []), u.id];
                                                            setRequisitionFormData(p => ({ ...p!, assignedToIds: newIds }));
                                                            if (!isSelected && !reqApprovedById) {
                                                                setReqApprovedById(u.id);
                                                            }
                                                        }}
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                                        {u.name}
                                                    </CommandItem>
                                                );
                                            })}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-requesting-for">Requesting For</Label>
                        <Select
                            value={requisitionFormData.requestedById || "NONE"}
                            onValueChange={(value) => setRequisitionFormData(prev => ({...prev!, requestedById: value === "NONE" ? "" : value}))}
                        >
                            <SelectTrigger id="inv-req-requesting-for"><SelectValue placeholder="Select requesting person..." /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="NONE" className="italic text-muted-foreground">-- Nobody --</SelectItem>
                                {loggedInUser && (
                                    <SelectItem value={loggedInUser.id}>Myself ({loggedInUser.name})</SelectItem>
                                )}
                                {users.filter(u => u.id !== loggedInUser?.id).map(user => (
                                    <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="inv-req-description">Description</Label>
                        <Textarea
                            id="inv-req-description"
                            placeholder="Provide a brief description for this requisition..."
                            value={requisitionFormData.description || ""}
                            onChange={(e) => setRequisitionFormData(prev => ({...prev!, description: e.target.value}))}
                            required
                        />
                    </div>
                </div>

                {/* RIGHT COLUMN */}
                <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <Label>Requested Items</Label>
                        <div className="flex items-center gap-2">
                            {(requisitionFormData.requestAssociation === 'FROM_STOCK' || requisitionFormData.requestAssociation === 'FOR_STOCK') ? (
                                <>
                                    <Button size="sm" variant="default" type="button" onClick={() => setIsReqPosOpen(true)} className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs" title="Pick (POS)">
                                        <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                                        <span className="hidden lg:inline">Pick (POS)</span>
                                    </Button>
                                    {!reqIsDirectAmount && (
                                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenReqItemDialog(null)} title="Add Item">
                                            <PlusCircle className="h-4 w-4 mr-0 lg:mr-2" />
                                            <span className="hidden lg:inline">Add</span>
                                        </Button>
                                    )}
                                    <div className="flex items-center space-x-2 ml-1">
                                        <Switch id="inv-direct-amount-mode" checked={reqIsDirectAmount} onCheckedChange={setReqIsDirectAmount} />
                                        <Label htmlFor="inv-direct-amount-mode" className="text-xs text-muted-foreground">Direct Amount</Label>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="flex items-center space-x-2">
                                        <Switch id="inv-direct-amount-mode" checked={reqIsDirectAmount} onCheckedChange={setReqIsDirectAmount} />
                                        <Label htmlFor="inv-direct-amount-mode" className="text-sm">Direct Amount</Label>
                                    </div>
                                    {!reqIsDirectAmount && (
                                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenReqItemDialog(null)} title="Add Item">
                                            <PlusCircle className="h-4 w-4 mr-0 lg:mr-2" />
                                            <span className="hidden lg:inline">Add</span>
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {reqIsDirectAmount ? (
                        <div className="space-y-2 pt-2">
                            <Label htmlFor="inv-direct-amount">Amount ({getCurrencySymbol(requisitionFormData.currency || currency || 'NGN')})</Label>
                            <Input
                                id="inv-direct-amount"
                                type="number"
                                step="0.01"
                                placeholder="Enter total amount"
                                value={requisitionFormData.totalCost || ''}
                                onChange={(e) => setRequisitionFormData(prev => ({...prev!, totalCost: parseFloat(e.target.value) || 0}))}
                            />
                            {((requisitionFormData.currency || currency || 'NGN') !== currency) && Number(requisitionFormData.totalCost) > 0 && (
                                <div className="text-xs text-blue-600 dark:text-blue-400 font-medium bg-blue-50/70 dark:bg-blue-950/40 p-2 rounded border border-blue-100 dark:border-blue-900/50">
                                    <span>Base Currency Equivalent:</span>{" "}
                                    <span className="font-bold font-mono">
                                        ≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(Number(requisitionFormData.totalCost), requisitionFormData.currency || currency || 'NGN', currency, exchangeRates, requisitionFormData.exchangeRate).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                        <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                            {(requisitionFormData.items || []).map(item => {
                                const isFromStock = requisitionFormData.requestAssociation === 'FROM_STOCK';
                                const isForStock = requisitionFormData.requestAssociation === 'FOR_STOCK';
                                const reqCurr = requisitionFormData.currency || currency || 'NGN';
                                const reqSym = getCurrencySymbol(reqCurr);
                                return (
                                <div key={item.id} className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md">
                                    <div>
                                        <div className="flex items-center gap-1.5">
                                            <p className="font-medium text-xs sm:text-sm">{item.name}</p>
                                            {isForStock && (
                                                <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/40">
                                                    Restock
                                                </Badge>
                                            )}
                                        </div>
                                        {isFromStock ? (
                                            <p className="text-xs text-muted-foreground font-medium">
                                                Quantity: {item.quantity} units <span className="text-emerald-600 font-semibold">(From Stock)</span>
                                            </p>
                                        ) : (
                                            <p className="text-xs text-muted-foreground">{item.quantity} x {reqSym}{(item.price || 0).toFixed(2)} = {reqSym}{((item.quantity || 1) * (item.price || 0)).toFixed(2)}</p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => handleOpenReqItemDialog(item)}><Edit className="h-3.5 w-3.5"/></Button>
                                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:bg-destructive/10" onClick={() => handleDeleteReqItem(item.id)}><XCircle className="h-4 w-4 text-destructive"/></Button>
                                    </div>
                                </div>
                            );})}
                            {(!requisitionFormData.items || requisitionFormData.items.length === 0) && (
                                <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                            )}
                        </div>
                        <div className="flex justify-end font-bold text-lg pr-2">
                            {requisitionFormData.requestAssociation === 'FROM_STOCK' ? (
                                <div className="text-right">
                                    <span className="text-base font-bold">
                                        Total Items: {requisitionFormData.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} units
                                    </span>
                                    <span className="text-xs block font-normal text-muted-foreground">
                                        (From Stock - No Cost)
                                    </span>
                                </div>
                            ) : (
                                (() => {
                                    const reqCurr = requisitionFormData.currency || currency || 'NGN';
                                    const reqSym = getCurrencySymbol(reqCurr);
                                    const totalCalc = requisitionFormData.items?.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0) || 0;
                                    return (
                                        <div className="text-right">
                                            <span>Total: {reqSym}{totalCalc.toFixed(2)}</span>
                                            {reqCurr !== currency && (
                                                <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                                                    ≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(totalCalc, reqCurr, currency, exchangeRates, requisitionFormData.exchangeRate).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </div>
                                            )}
                                            {requisitionFormData.requestAssociation === 'FOR_STOCK' && (
                                                <span className="text-xs block font-normal text-muted-foreground">
                                                    ({requisitionFormData.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} restock units)
                                                </span>
                                            )}
                                        </div>
                                    );
                                })()
                            )}
                        </div>
                        </>
                    )}

                    {requisitionFormData.requestAssociation !== 'FROM_STOCK' && (
                        <>
                            <Separator className="my-4" />
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <Label>Payment Status</Label>
                                    <Select value={requisitionFormData.paymentStatus || 'Unpaid'} onValueChange={(value) => setRequisitionFormData(p => ({...p!, paymentStatus: value as PaymentStatus}))}>
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Unpaid">Unpaid</SelectItem>
                                            <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                                            <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <Label>Payment History</Label>
                                        <Button size="sm" variant="outline" type="button" onClick={handleAddReqPayment} title="Add Payment">
                                            <PlusCircle className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Add Payment</span>
                                        </Button>
                                    </div>
                                    <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                                        {(requisitionFormData.payments || []).length > 0 ? (
                                            (requisitionFormData.payments || []).map(p => (
                                                <div key={p.id} className="flex items-center gap-2">
                                                    <Input type="date" value={p.date ? format(new Date(p.date), 'yyyy-MM-dd') : ''} onChange={(e) => handleReqPaymentChange(p.id, 'date', new Date(e.target.value).toISOString())} className="h-8" />
                                                    <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handleReqPaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                                    <Select value={p.method} onValueChange={(value) => handleReqPaymentChange(p.id, 'method', value)}>
                                                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                        <SelectContent>{(paymentTypes || []).map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}</SelectContent>
                                                    </Select>
                                                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemoveReqPayment(p.id)}>
                                                        <XCircle className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                </div>
                                            ))
                                        ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    <Separator className="my-4" />
                    <div className="space-y-2">
                        <div className="flex justify-between items-center">
                            <Label>Supporting Documents</Label>
                            <Button size="sm" variant="outline" type="button" onClick={() => setIsReqUploadDialogOpen(true)} title="Upload Documents">
                                <UploadCloud className="mr-0 lg:mr-2 h-4 w-4"/> <span className="hidden lg:inline">Upload</span>
                            </Button>
                        </div>
                        <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                            {(requisitionFormData.requestDocuments || []).length > 0 ? (
                                (requisitionFormData.requestDocuments || []).map((doc, idx) => {
                                    const docPath = typeof doc === 'string' ? doc : doc.path;
                                    return (
                                        <div key={idx} className="flex items-center justify-between gap-2 text-sm p-1">
                                            <div className="flex items-center gap-2 truncate">
                                                <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                                <span className="truncate flex-1">{docPath.split('/').pop()}</span>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-destructive"
                                                onClick={() => setRequisitionFormData(prev => ({
                                                    ...prev!,
                                                    requestDocuments: (prev?.requestDocuments || []).filter((_, i) => i !== idx)
                                                }))}
                                            >
                                                <XCircle className="h-4 w-4 text-destructive" />
                                            </Button>
                                        </div>
                                    );
                                })
                            ) : <p className="text-xs text-center text-muted-foreground p-2">No documents attached.</p>}
                        </div>
                    </div>

                    {/* Approval Status Mode (Moved to Right Column Bottom) */}
                    <div className="space-y-3 p-3 bg-muted/40 border rounded-lg">
                      <Label className="text-xs font-semibold uppercase text-muted-foreground">
                        Approval Status Mode
                      </Label>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={reqApprovalMode === "ALREADY_APPROVED" ? "default" : "outline"}
                          className={cn(
                            "text-xs font-semibold h-9",
                            reqApprovalMode === "ALREADY_APPROVED" &&
                              "bg-emerald-600 hover:bg-emerald-700 text-white"
                          )}
                          onClick={() => setReqApprovalMode("ALREADY_APPROVED")}
                        >
                          <CheckCircle className="h-3.5 w-3.5 mr-1" />
                          Already Approved by Admin
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={reqApprovalMode === "PENDING_APPROVAL" ? "default" : "outline"}
                          className={cn(
                            "text-xs font-semibold h-9",
                            reqApprovalMode === "PENDING_APPROVAL" &&
                              "bg-amber-600 hover:bg-amber-700 text-white"
                          )}
                          onClick={() => setReqApprovalMode("PENDING_APPROVAL")}
                        >
                          <Clock className="h-3.5 w-3.5 mr-1" />
                          Pending Admin Approval
                        </Button>
                      </div>

                      {reqApprovalMode === "ALREADY_APPROVED" ? (
                        <div className="space-y-2 pt-2 border-t">
                          <Label
                            htmlFor="inv-req-modal-approved-by"
                            className="font-semibold text-xs flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"
                          >
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                            Approved By (Admin / Authority Verbal Approval) *
                          </Label>
                          <Select
                            value={reqApprovedById || "NONE"}
                            onValueChange={(val) => {
                              setReqApprovedById(val === "NONE" ? "" : val);
                            }}
                          >
                            <SelectTrigger id="inv-req-modal-approved-by" className="bg-background h-9 text-xs">
                              <SelectValue placeholder="Select Manager / Authority..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="NONE" className="italic text-muted-foreground text-xs">-- Nobody --</SelectItem>
                              {users.map((u) => (
                                <SelectItem key={u.id} value={u.id} className="text-xs">
                                  {u.name} {u.department ? `(${u.department})` : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            Document will carry:{" "}
                            <strong>
                              Approved by:{" "}
                              {users.find((u) => u.id === reqApprovedById)?.name || "Nobody"}{" "}
                              (Verbal Request)
                            </strong>
                            .
                          </p>
                        </div>
                      ) : (
                        <div className="p-2.5 bg-amber-500/10 border border-amber-300 rounded text-xs text-amber-900 dark:text-amber-300">
                          <p className="font-semibold flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-amber-600" />
                            Will Save as Pending Admin Approval
                          </p>
                          <p className="text-[11px] mt-1 text-muted-foreground">
                            This request will be created as pending admin approval. You can inform the authority to approve it before fulfillment.
                          </p>
                        </div>
                      )}
                    </div>
                </div>
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-2 pt-3 border-t">
                <Button variant="outline" type="button" onClick={() => setIsCreateRequisitionDialogOpen(false)}>Cancel</Button>
                <Button type="button" onClick={handleSaveRequisitionForm} disabled={isSaving}>
                    {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Submit Requisition
                </Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add/Edit Item Dialog for Requisition */}
      <Dialog open={isReqItemDialogOpen} onOpenChange={setIsReqItemDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add/Edit Requisition Item</DialogTitle>
          </DialogHeader>
          {editingReqItem && (
            <div className="space-y-4 py-4">
              <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2">
                  <input
                    type="radio"
                    id="from-inv-stock"
                    name="req-item-source"
                    checked={!isReqItemManual}
                    onChange={() => setIsReqItemManual(false)}
                  />
                  <Label htmlFor="from-inv-stock">Select from Inventory</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <input
                    type="radio"
                    id="manual-req-item"
                    name="req-item-source"
                    checked={isReqItemManual}
                    onChange={() => {
                      setIsReqItemManual(true);
                      setEditingReqItem(prev => ({ ...prev!, inventoryItemId: null }));
                    }}
                  />
                  <Label htmlFor="manual-req-item">Add Manually</Label>
                </div>
              </div>

              {!isReqItemManual ? (
                <div className="space-y-2">
                  <Label>Inventory Item</Label>
                  <Popover open={reqItemInventoryPopover} onOpenChange={setReqItemInventoryPopover}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" role="combobox" className="w-full justify-between">
                        <span className="truncate">{editingReqItem.name || "Select an item..."}</span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <Command>
                        <CommandInput placeholder="Search item..." onValueChange={setReqItemInventorySearch} />
                        <CommandList>
                          <CommandEmpty>No item found.</CommandEmpty>
                          <CommandGroup>
                            {inventory.map(item => (
                              <CommandItem
                                key={item.id}
                                value={item.name}
                                onSelect={() => {
                                  setEditingReqItem(prev => ({
                                    ...prev!,
                                    name: item.name,
                                    price: item.price || 0,
                                    inventoryItemId: item.id,
                                  }));
                                  setReqItemInventoryPopover(false);
                                }}
                              >
                                <Check className={cn("mr-2 h-4 w-4", editingReqItem.inventoryItemId === item.id ? "opacity-100" : "opacity-0")} />
                                {item.name} - {getCurrencySymbol(item.currency || currency)}{(item.price || 0).toFixed(2)} ({item.quantity} in stock)
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="req-item-name">Item Name</Label>
                  <Input
                    id="req-item-name"
                    value={editingReqItem.name}
                    onChange={(e) => setEditingReqItem(prev => ({ ...prev!, name: e.target.value }))}
                    placeholder="Enter item name..."
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="req-item-qty">Quantity</Label>
                  <Input
                    id="req-item-qty"
                    type="number"
                    min={1}
                    value={editingReqItem.quantity}
                    onChange={(e) => setEditingReqItem(prev => ({ ...prev!, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                  />
                </div>
                {requisitionFormData?.requestAssociation !== 'FROM_STOCK' && (
                  <div className="space-y-2">
                    <Label htmlFor="req-item-price">Unit Price ({getCurrencySymbol(requisitionFormData?.currency || currency)})</Label>
                    <Input
                      id="req-item-price"
                      type="number"
                      step="0.01"
                      min={0}
                      value={editingReqItem.price}
                      onChange={(e) => setEditingReqItem(prev => ({ ...prev!, price: Math.max(0, parseFloat(e.target.value) || 0) }))}
                    />
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsReqItemDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveReqItem}>Save Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* POS Picker for Requisition Form */}
      <InventoryPosPickerModal
        isOpen={isReqPosOpen}
        onClose={() => setIsReqPosOpen(false)}
        onConfirm={handleConfirmReqPosPicks}
        title={requisitionFormData?.requestAssociation === 'FROM_STOCK' ? "Select Store Items to Issue (From Stock)" : "Select Items to Restock (For Stock)"}
        inventory={inventory}
        categories={inventoryCategories}
        currency={currency}
      />

      {/* Document Upload for Requisition Form */}
      <DocumentUploadDialog
        isOpen={isReqUploadDialogOpen}
        onOpenChange={setIsReqUploadDialogOpen}
        context={{ requisition: requisitionFormData }}
        onUploadComplete={handleReqDocumentUploadComplete}
      />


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
                                    multiple
                                    className="h-8"
                                    onChange={async (e) => {
                                        const f = await combineUploadedFiles(e.target.files, `item_${item.id}_invoice`);
                                        handleMultiInvoiceChange(item.id, f);
                                    }}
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
       <Dialog open={isPreviewDialogOpen} onOpenChange={(open) => {
           setIsPreviewDialogOpen(open);
           if (!open) setPreviewFile(null);
       }}>
            <DialogContent className="max-w-4xl w-full h-[90vh] flex flex-col z-[80]">
                {previewFile && (
                    <>
                        <DialogHeader>
                            <DialogTitle>{previewFile.name}</DialogTitle>
                        </DialogHeader>
                        <div className="mt-4 flex-1 overflow-auto">
                            <PreviewContent fileUrl={previewFile.url} fileType={previewFile.type} />
                        </div>
                        <DialogFooter className="mt-4 flex-shrink-0">
                            <Button variant="outline" onClick={() => {
                                setIsPreviewDialogOpen(false);
                                setPreviewFile(null);
                            }}>Close</Button>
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
                            <div className="flex items-center justify-between">
                                <h4 className="font-semibold">{item.name}</h4>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 text-xs text-destructive hover:bg-destructive/10 px-2 gap-1"
                                    onClick={() => setMovingItems(prev => prev.filter(m => m.id !== item.id))}
                                    title="Exclude item (Not received on ground)"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Not Received</span>
                                </Button>
                            </div>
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
        <DialogContent className="sm:max-w-lg w-full overflow-hidden z-[60]">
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
                        <p>
                          <span className="font-semibold text-muted-foreground">Unit Price:</span>{" "}
                          {getCurrencySymbol(itemToPreview.currency || currency)}{(itemToPreview.price || 0).toFixed(2)}
                          {itemToPreview.currency && itemToPreview.currency !== currency && (
                            <span className="text-xs text-muted-foreground font-mono ml-1.5">
                              (≈ {getCurrencySymbol(currency)}{convertToBaseCurrency(itemToPreview.price || 0, itemToPreview.currency, currency, exchangeRates, itemToPreview.exchangeRate).baseAmount.toFixed(2)})
                            </span>
                          )}
                        </p>
                        <p>
                          <span className="font-semibold text-muted-foreground">Total Value:</span>{" "}
                          {getCurrencySymbol(itemToPreview.currency || currency)}{((itemToPreview.quantity || 0) * (itemToPreview.price || 0)).toFixed(2)}
                          {itemToPreview.currency && itemToPreview.currency !== currency && (
                            <span className="text-xs text-muted-foreground font-mono ml-1.5">
                              (≈ {getCurrencySymbol(currency)}{convertToBaseCurrency((itemToPreview.quantity || 0) * (itemToPreview.price || 0), itemToPreview.currency, currency, exchangeRates, itemToPreview.exchangeRate).baseAmount.toFixed(2)})
                            </span>
                          )}
                        </p>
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
                                <div className="flex items-center gap-2 min-w-0">
                                  <Input type="file" accept="image/*" className="min-w-0 flex-1 text-xs cursor-pointer" onChange={(e) => setPreviewImageFile(e.target.files?.[0] || null)} />
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setFmPickerTarget('image');
                                      setIsFmPickerOpen(true);
                                    }}
                                    className="shrink-0 gap-1 bg-amber-50/50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900 text-xs"
                                  >
                                    <Folder className="h-3.5 w-3.5 text-amber-500" /> Link from FM
                                  </Button>
                                </div>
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
                                <div className="flex items-center gap-2 min-w-0">
                                  <Input type="file" multiple className="min-w-0 flex-1 text-xs cursor-pointer" onChange={async (e) => { const f = await combineUploadedFiles(e.target.files, 'item_invoice'); setPreviewInvoiceFile(f); }} />
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setFmPickerTarget('invoice');
                                      setIsFmPickerOpen(true);
                                    }}
                                    className="shrink-0 gap-1 bg-amber-50/50 hover:bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900 text-xs"
                                  >
                                    <Folder className="h-3.5 w-3.5 text-amber-500" /> Link from FM
                                  </Button>
                                </div>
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

        <FileManagerPickerModal
            isOpen={isFmPickerOpen}
            onOpenChange={setIsFmPickerOpen}
            title={fmPickerTarget === 'invoice' ? "Link Invoice from File Manager" : "Link Image from File Manager"}
            description="Browse your business folders and select a file to link to this item."
            multiSelect={false}
            onConfirm={handleFmFileConfirm}
        />

        <StockInAndIssueDialog
            isOpen={isStockInAndIssueOpen}
            onClose={() => setIsStockInAndIssueOpen(false)}
        />

        <MonthlyStockUsageAuditModal
            isOpen={isAuditModalOpen}
            onClose={() => setIsAuditModalOpen(false)}
        />

        <AddMultipleInventoryItemsDialog
            isOpen={isAddMultipleItemsOpen}
            onClose={() => setIsAddMultipleItemsOpen(false)}
            defaultCategoryId={activeTab || undefined}
            existingRequests={requests}
        />

      {/* Delete Confirmation Modal for Inventory Item */}
      <AlertDialog open={!!inventoryItemToDelete} onOpenChange={(open) => { if (!open) setInventoryItemToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move Inventory Item to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete <span className="font-semibold text-foreground">{inventoryItemToDelete?.name}</span> (Qty: {inventoryItemToDelete?.quantity} {inventoryItemToDelete?.unit || 'units'})?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> This item will be moved to the <strong>Deleted Log</strong>. You can review or restore it at any time from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setInventoryItemToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                if (inventoryItemToDelete) {
                  const id = inventoryItemToDelete.id;
                  setInventoryItemToDelete(null);
                  await handleDeleteItem(id);
                }
              }}
            >
              Confirm Delete (Move to Deleted Log)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Modal for Inventory */}
      <AlertDialog open={isBulkDeleteInventoryOpen} onOpenChange={setIsBulkDeleteInventoryOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move {selectedItems.size} Inventory Items to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete the <span className="font-semibold text-foreground">{selectedItems.size} selected inventory items</span>?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> All selected items will be moved to the <strong>Deleted Log</strong>. You can view or restore them from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsBulkDeleteInventoryOpen(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                setIsBulkDeleteInventoryOpen(false);
                await handleBulkDelete();
              }}
            >
              Confirm Bulk Delete ({selectedItems.size})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
