"use client";

import { useState, useRef, useId } from "react";
import Image from "next/image";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { combineUploadedFiles, openLocalFileInNewTab } from "@/lib/pdf-merge-utils";
import { db } from "@/lib/firebase";
import { collection, doc, setDoc, getDocs, query, where, addDoc } from "firebase/firestore";
import Papa from "papaparse";
import { downloadInventoryTemplate } from "@/components/inventory-import-modal";
import { InventoryItem, Request } from "@/lib/types";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { cn } from "@/lib/utils";
import { getCurrencySymbol } from "@/lib/currency";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Plus,
  PlusCircle,
  Trash2,
  Copy,
  Camera,
  Upload,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  ImageIcon,
  Boxes,
  FileCheck,
  Paperclip,
  Check,
  ReceiptText,
  X,
  Landmark,
  Wallet,
  CreditCard,
  ChevronsUpDown,
} from "lucide-react";

export interface NewStockItemRow {
  localId: string;
  name: string;
  inventoryCategoryId: string;
  quantity: number | "";
  price: number | "";
  imageFile: File | null;
  imagePreviewUrl: string | null;
  invoiceFile: File | null; // used when invoiceMode === 'individual'
}

export type StockAcquisitionSource =
  | "OPENING_STOCK"
  | "DIRECT_PURCHASE_PAID"
  | "DIRECT_PURCHASE_UNPAID";

interface AddMultipleInventoryItemsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategoryId?: string;
  onItemsAdded?: (newItems: InventoryItem[]) => void;
  existingRequests?: Request[];
}

export function AddMultipleInventoryItemsDialog({
  isOpen,
  onClose,
  defaultCategoryId,
  onItemsAdded,
  existingRequests,
}: AddMultipleInventoryItemsDialogProps) {
  const { loggedInUser, inventoryCategories, currency, suppliers = [], addSupplier } = useSettings();
  const { toast } = useToast();

  const createInitialRow = (): NewStockItemRow => ({
    localId: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: "",
    inventoryCategoryId: defaultCategoryId || (inventoryCategories[0]?.id ?? ""),
    quantity: 1,
    price: 0,
    imageFile: null,
    imagePreviewUrl: null,
    invoiceFile: null,
  });

  const [items, setItems] = useState<NewStockItemRow[]>([createInitialRow()]);
  const [invoiceMode, setInvoiceMode] = useState<"single" | "individual" | "none">("single");
  const [singleInvoiceFile, setSingleInvoiceFile] = useState<File | null>(null);

  // Accounting / Acquisition Source
  const [acquisitionSource, setAcquisitionSource] = useState<StockAcquisitionSource>("OPENING_STOCK");
  const [vendorName, setVendorName] = useState<string>("");
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [vendorSearch, setVendorSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>("Bank Transfer");

  // Camera capture state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<{
    type: "single_invoice" | "item_image" | "item_invoice";
    localId?: string;
  } | null>(null);

  // Saving & Upload progress
  const [isSaving, setIsSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [progressStatus, setProgressStatus] = useState("");

  const singleInvoiceInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const [isImportingCSV, setIsImportingCSV] = useState(false);

  // Clean numerical values (removes currency symbols, commas, spaces)
  const cleanNumber = (val: any): number => {
    if (typeof val === "number") return isNaN(val) ? 0 : val;
    if (!val) return 0;
    const str = String(val).replace(/[^0-9.-]/g, "").trim();
    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  };

  // Find column value in row case-insensitively using regexes
  const findValueByKeys = (row: Record<string, any>, regexPatterns: RegExp[]): any => {
    const keys = Object.keys(row);
    for (const pattern of regexPatterns) {
      const match = keys.find((k) => pattern.test(k.trim()));
      if (match !== undefined) return row[match];
    }
    return undefined;
  };

  // Reset state when closed
  const handleDialogClose = () => {
    if (isSaving) return;
    setItems([createInitialRow()]);
    setSingleInvoiceFile(null);
    setInvoiceMode("single");
    setAcquisitionSource("OPENING_STOCK");
    setVendorName("");
    setSelectedVendorId("");
    setVendorSearch("");
    setVendorPopoverOpen(false);
    setPaymentMethod("Bank Transfer");
    setUploadProgress(0);
    setProgressStatus("");
    if (importFileInputRef.current) {
      importFileInputRef.current.value = "";
    }
    onClose();
  };

  // Clear all item rows
  const handleClearAllRows = () => {
    setItems([createInitialRow()]);
    if (importFileInputRef.current) {
      importFileInputRef.current.value = "";
    }
    toast({
      title: "Stock List Reset",
      description: "Item list reset to 1 blank row.",
    });
  };

  // Import Stock Items from CSV File
  const handleImportCSV = (file: File) => {
    if (!file) return;
    setIsImportingCSV(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      complete: async (results) => {
        setIsImportingCSV(false);
        const rows = (results.data as Record<string, any>[]).filter(
          (r) => r && Object.values(r).some((v) => String(v ?? "").trim() !== "")
        );

        if (!rows || rows.length === 0) {
          toast({
            title: "Empty File",
            description: "No data rows could be found in the uploaded CSV file.",
            variant: "destructive",
          });
          return;
        }

        // Build category lookup map (lowercase name -> id)
        const catMap = new Map<string, string>();
        inventoryCategories.forEach((cat) => {
          catMap.set(cat.name.trim().toLowerCase(), cat.id);
        });

        // Identify any new categories that need to be created
        const newCategoriesToCreate = new Set<string>();
        rows.forEach((row) => {
          const catVal = findValueByKeys(row, [
            /^category\s*name/i,
            /^category/i,
            /^inventory\s*category/i,
            /^department/i,
            /^group/i,
          ]);
          const catName = catVal ? String(catVal).trim() : "";
          if (catName && !catMap.has(catName.toLowerCase())) {
            newCategoriesToCreate.add(catName);
          }
        });

        // Auto-create missing categories in Firestore if user is authorized
        if (newCategoriesToCreate.size > 0 && loggedInUser?.businessId) {
          for (const newCatName of Array.from(newCategoriesToCreate)) {
            try {
              const docRef = await addDoc(collection(db, "inventory_categories"), {
                name: newCatName,
                businessId: loggedInUser.businessId,
              });
              catMap.set(newCatName.toLowerCase(), docRef.id);
            } catch (err) {
              console.warn("Could not auto-create category from CSV:", newCatName, err);
            }
          }
        }

        const fallbackCatId = defaultCategoryId || (inventoryCategories[0]?.id ?? "");
        const newRows: NewStockItemRow[] = [];
        let skippedCount = 0;

        rows.forEach((row, idx) => {
          // Extract Name
          const nameVal = findValueByKeys(row, [
            /^item\s*name/i,
            /^product\s*name/i,
            /^item/i,
            /^title/i,
            /^description/i,
            /^name/i,
          ]);
          const name = nameVal !== undefined ? String(nameVal).trim() : "";
          if (!name) {
            skippedCount++;
            return;
          }

          // Extract Category
          const catVal = findValueByKeys(row, [
            /^category\s*name/i,
            /^category/i,
            /^inventory\s*category/i,
            /^department/i,
            /^group/i,
          ]);
          const catName = catVal ? String(catVal).trim().toLowerCase() : "";
          const assignedCategoryId = catMap.get(catName) || fallbackCatId;

          // Extract Quantity
          const qtyVal = findValueByKeys(row, [
            /^quantity/i,
            /^qty/i,
            /^stock/i,
            /^units/i,
            /^count/i,
            /^amount/i,
          ]);
          const quantity = qtyVal !== undefined ? cleanNumber(qtyVal) : 1;

          // Extract Price
          const priceVal = findValueByKeys(row, [
            /^unit\s*price/i,
            /^unit\s*cost/i,
            /^price/i,
            /^cost/i,
            /^rate/i,
          ]);
          const price = priceVal !== undefined ? cleanNumber(priceVal) : 0;

          newRows.push({
            localId: `row_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
            name,
            inventoryCategoryId: assignedCategoryId,
            quantity: quantity >= 0 ? quantity : 0,
            price: price >= 0 ? price : 0,
            imageFile: null,
            imagePreviewUrl: null,
            invoiceFile: null,
          });
        });

        if (newRows.length === 0) {
          toast({
            title: "No Valid Items Found",
            description: "Please check your CSV format (Item Name, Category, Quantity, Unit Price).",
            variant: "destructive",
          });
          return;
        }

        // If the current list only has 1 blank item, replace it; otherwise append
        const isCurrentListEmpty = items.length === 1 && !items[0].name.trim();

        if (isCurrentListEmpty) {
          setItems(newRows);
        } else {
          setItems((prev) => [...prev, ...newRows]);
        }

        toast({
          title: "CSV Stock Items Loaded",
          description: `Loaded ${newRows.length} item(s) into your stock list${skippedCount > 0 ? ` (${skippedCount} blank rows skipped)` : ""}. Select your Accounting Source & Funding Treatment and click Save.`,
        });

        if (importFileInputRef.current) {
          importFileInputRef.current.value = "";
        }
      },
      error: (err) => {
        setIsImportingCSV(false);
        toast({
          title: "CSV Import Error",
          description: `Could not parse file: ${err.message}`,
          variant: "destructive",
        });
      },
    });
  };

  // Add another item row
  const handleAddRow = () => {
    const lastCategory = items[items.length - 1]?.inventoryCategoryId || defaultCategoryId || (inventoryCategories[0]?.id ?? "");
    setItems((prev) => [
      ...prev,
      {
        localId: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: "",
        inventoryCategoryId: lastCategory,
        quantity: 1,
        price: 0,
        imageFile: null,
        imagePreviewUrl: null,
        invoiceFile: null,
      },
    ]);
  };

  // Duplicate an item row
  const handleDuplicateRow = (index: number) => {
    const target = items[index];
    if (!target) return;
    setItems((prev) => [
      ...prev.slice(0, index + 1),
      {
        ...target,
        localId: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: target.name ? `${target.name} (Copy)` : "",
        imageFile: target.imageFile,
        imagePreviewUrl: target.imagePreviewUrl,
        invoiceFile: target.invoiceFile,
      },
      ...prev.slice(index + 1),
    ]);
    toast({
      title: "Item Duplicated",
      description: "Added a copy to the list with the same category and pricing.",
    });
  };

  // Remove an item row
  const handleRemoveRow = (localId: string) => {
    if (items.length <= 1) {
      toast({
        title: "Minimum One Item Required",
        description: "You must have at least one item entry in the form.",
        variant: "destructive",
      });
      return;
    }
    setItems((prev) => prev.filter((r) => r.localId !== localId));
  };

  // Update specific row field
  const handleUpdateField = <K extends keyof NewStockItemRow>(
    localId: string,
    field: K,
    value: NewStockItemRow[K]
  ) => {
    setItems((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, [field]: value } : row))
    );
  };

  // Apply a category to all rows
  const handleApplyCategoryToAll = (categoryId: string) => {
    setItems((prev) => prev.map((row) => ({ ...row, inventoryCategoryId: categoryId })));
    const catName = inventoryCategories.find((c) => c.id === categoryId)?.name || "selected";
    toast({
      title: "Category Applied to All",
      description: `All items set to "${catName}".`,
    });
  };

  // Camera capture trigger
  const handleTriggerCamera = (
    type: "single_invoice" | "item_image" | "item_invoice",
    localId?: string
  ) => {
    setCameraTarget({ type, localId });
    setIsCameraOpen(true);
  };

  // Camera file captured
  const handleCapturedFile = (file: File) => {
    if (!cameraTarget) return;

    if (cameraTarget.type === "single_invoice") {
      setSingleInvoiceFile(file);
      toast({ title: "Invoice Captured", description: "Camera invoice photo attached." });
    } else if (cameraTarget.localId) {
      const targetId = cameraTarget.localId;
      if (cameraTarget.type === "item_image") {
        const previewUrl = URL.createObjectURL(file);
        handleUpdateField(targetId, "imageFile", file);
        handleUpdateField(targetId, "imagePreviewUrl", previewUrl);
        toast({ title: "Item Photo Captured", description: "Image preview attached." });
      } else if (cameraTarget.type === "item_invoice") {
        handleUpdateField(targetId, "invoiceFile", file);
        toast({ title: "Item Invoice Captured", description: "Invoice photo attached." });
      }
    }
    setCameraTarget(null);
  };

  // Total summary calculations
  const totalUnits = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const totalEstimatedCost = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0),
    0
  );

  // Save all items to Firebase
  const handleSaveAllItems = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!loggedInUser?.businessId) {
      toast({
        title: "Authentication Error",
        description: "You must be logged in with a valid business account.",
        variant: "destructive",
      });
      return;
    }

    // Validation: Names and categories
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.name.trim()) {
        toast({
          title: `Item #${i + 1} Name Required`,
          description: "Please enter a descriptive name for each item.",
          variant: "destructive",
        });
        return;
      }
      if (!it.inventoryCategoryId) {
        toast({
          title: `Item #${i + 1} Category Required`,
          description: "Please select an inventory category for each item.",
          variant: "destructive",
        });
        return;
      }
      if (Number(it.quantity) < 0 || isNaN(Number(it.quantity))) {
        toast({
          title: `Item #${i + 1} Invalid Quantity`,
          description: "Quantity must be a valid number greater than or equal to 0.",
          variant: "destructive",
        });
        return;
      }
      if (Number(it.price) < 0 || isNaN(Number(it.price))) {
        toast({
          title: `Item #${i + 1} Invalid Unit Price`,
          description: "Unit price must be a valid number greater than or equal to 0.",
          variant: "destructive",
        });
        return;
      }
    }

    setIsSaving(true);
    setUploadProgress(10);
    setProgressStatus("Preparing batch creation...");

    try {
      const businessId = loggedInUser.businessId;
      let sharedInvoicePath: string | null = null;

      // 1. Upload single shared invoice if applicable
      if (invoiceMode === "single" && singleInvoiceFile) {
        setProgressStatus("Uploading shared supplier invoice...");
        const batchFolder = `inventory_invoices/batch_${Date.now()}`;
        await uploadFile(businessId, batchFolder, singleInvoiceFile, (pct) => {
          setUploadProgress(10 + pct * 0.25);
        });
        sharedInvoicePath = `${batchFolder}/${singleInvoiceFile.name}`;
      }

      setUploadProgress(35);

      // 2. Determine PO numbering if this is a direct company purchase
      let nextPoNumber = "";
      let poId = "";
      if (acquisitionSource === "DIRECT_PURCHASE_PAID" || acquisitionSource === "DIRECT_PURCHASE_UNPAID") {
        let reqsForNumbering = existingRequests || [];
        if (!reqsForNumbering.length) {
          try {
            const reqSnap = await getDocs(query(collection(db, "requests"), where("businessId", "==", businessId)));
            reqsForNumbering = reqSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Request));
          } catch (err) {
            console.warn("Could not query existing requests for PO numbering:", err);
          }
        }
        nextPoNumber = generatePurchaseOrderNumber({ date: new Date(), existingRequests: reqsForNumbering });
        poId = doc(collection(db, "requests")).id;
      }

      const createdItems: InventoryItem[] = [];
      const isPaid = acquisitionSource === "DIRECT_PURCHASE_PAID";
      const effectiveVendor = vendorName.trim() || (isPaid ? "Direct Store Purchase" : "Store Supplier");

      // 3. Loop through each item, upload images/individual invoices, and save doc
      for (let idx = 0; idx < items.length; idx++) {
        const row = items[idx];
        const itemId = doc(collection(db, "inventory")).id;
        setProgressStatus(`Processing item ${idx + 1} of ${items.length}: "${row.name}"...`);

        let itemImageUrl: string | null = null;
        let itemInvoicePath: string | null = sharedInvoicePath;

        // Upload item image
        if (row.imageFile) {
          const imageFolder = `inventory_images/${itemId}`;
          await uploadFile(businessId, imageFolder, row.imageFile, () => {});
          itemImageUrl = await getPublicUrl(businessId, `${imageFolder}/${row.imageFile.name}`);
        }

        // Upload individual invoice if mode === 'individual'
        if (invoiceMode === "individual" && row.invoiceFile) {
          const invoiceFolder = `inventory_invoices/${itemId}`;
          await uploadFile(businessId, invoiceFolder, row.invoiceFile, () => {});
          itemInvoicePath = `${invoiceFolder}/${row.invoiceFile.name}`;
        }

        const newItemData: Omit<InventoryItem, "id"> = {
          name: row.name.trim(),
          quantity: Number(row.quantity) || 0,
          price: Number(row.price) || 0,
          inventoryCategoryId: row.inventoryCategoryId,
          imageUrl: itemImageUrl,
          invoicePath: itemInvoicePath,
          businessId,
          createdAt: new Date().toISOString(),
          stockAcquisitionType: acquisitionSource,
          ...(poId ? { purchaseRequestId: poId, purchaseOrderNumber: nextPoNumber, vendorName: effectiveVendor } : {}),
        };

        await setDoc(doc(db, "inventory", itemId), newItemData);

        createdItems.push({
          id: itemId,
          ...newItemData,
        });

        const loopPct = 35 + ((idx + 1) / items.length) * 45;
        setUploadProgress(Math.min(85, loopPct));
      }

      // 4. If direct purchase (paid or credit), create corresponding Approved FOR_STOCK Purchase Order
      if (poId && nextPoNumber) {
        setProgressStatus("Recording purchase order in accounting system...");
        const poData: Omit<Request, "id"> = {
          purchaseOrderNumber: nextPoNumber,
          requestAssociation: "FOR_STOCK",
          status: "Approved",
          isMovedToInventory: true,
          requestedById: loggedInUser.id,
          createdBy: loggedInUser.id,
          date: new Date().toISOString(),
          businessId,
          totalCost: totalEstimatedCost,
          vendorName: effectiveVendor,
          vendorId: selectedVendorId || undefined,
          description: `Direct Stock Purchase (${createdItems.length} items): ${createdItems.map((i) => i.name).slice(0, 3).join(", ")}${createdItems.length > 3 ? "..." : ""}`,
          paymentStatus: isPaid ? "Fully Paid" : "Unpaid",
          payments: isPaid
            ? [
                {
                  id: `pmt_${Date.now()}`,
                  amount: totalEstimatedCost,
                  date: new Date().toISOString(),
                  method: paymentMethod || "Bank Transfer",
                },
              ]
            : [],
          items: createdItems.map((ci) => ({
            id: `item_${Date.now()}_${ci.id}`,
            name: ci.name,
            quantity: ci.quantity,
            price: ci.price,
            inventoryItemId: ci.id,
          })),
          requestDocuments: sharedInvoicePath
            ? [
                {
                  path: sharedInvoicePath,
                  name: singleInvoiceFile?.name || "Supplier Invoice",
                  url: await getPublicUrl(businessId, sharedInvoicePath),
                  source: "upload",
                },
              ]
            : [],
        };

        await setDoc(doc(db, "requests", poId), poData);
      } else if (acquisitionSource === "OPENING_STOCK") {
        // Record opening stock equity in General Journal
        try {
          const journalId = doc(collection(db, "generalJournalLedgerEntries")).id;
          await setDoc(doc(db, "generalJournalLedgerEntries", journalId), {
            date: new Date().toISOString(),
            description: `Opening Stock Equity: ${createdItems.length} item(s) (${totalUnits} units) added to inventory`,
            totalCost: totalEstimatedCost,
            items: createdItems.map((ci) => ({
              id: ci.id,
              name: ci.name,
              quantity: ci.quantity,
              price: ci.price,
              inventoryItemId: ci.id,
            })),
            status: "Completed",
            requestedById: loggedInUser.id,
            manualEntryCategory: "capital",
            isOpeningStockEquity: true,
            businessId,
            createdAt: new Date().toISOString(),
          });
        } catch (journalErr) {
          console.warn("Could not create general journal entry for opening stock:", journalErr);
        }
      }

      setUploadProgress(100);
      setProgressStatus("Done!");

      let successDesc = `Added ${createdItems.length} item${createdItems.length > 1 ? "s" : ""} (${totalUnits} total units) to your inventory.`;
      if (acquisitionSource === "DIRECT_PURCHASE_PAID") {
        successDesc += ` Auto-generated Paid Purchase Order #${nextPoNumber}.`;
      } else if (acquisitionSource === "DIRECT_PURCHASE_UNPAID") {
        successDesc += ` Auto-generated Accounts Payable Purchase Order #${nextPoNumber}.`;
      } else {
        successDesc += ` Recorded under Owner's Capital (Opening Stock Equity).`;
      }

      toast({
        title: "Stock Items Added Successfully!",
        description: successDesc,
      });

      // Call callback with the created items
      if (onItemsAdded) {
        onItemsAdded(createdItems);
      }

      // Reset and close
      handleDialogClose();
    } catch (error: any) {
      console.error("Error creating multiple inventory items:", error);
      toast({
        title: "Failed to Add Stock Items",
        description: error.message || "An unexpected error occurred while saving items.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
      setUploadProgress(0);
      setProgressStatus("");
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleDialogClose(); }}>
        <DialogContent className="max-w-4xl w-[96vw] max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl">
          {/* Header */}
          <DialogHeader className="px-6 py-4 border-b bg-muted/40 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shadow-xs">
                  <Boxes className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold flex items-center gap-2">
                    Add Items to Stock
                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-xs font-semibold">
                      Multiple Entry Mode
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                    Add single or multiple stock items at once with shared or individual invoices and images.
                  </DialogDescription>
                </div>
              </div>

              {/* Quick Counter Badges */}
              <div className="flex items-center gap-2 self-start sm:self-center">
                <Badge variant="secondary" className="text-xs font-mono">
                  {items.length} {items.length === 1 ? "Item" : "Items"}
                </Badge>
                <Badge variant="outline" className="text-xs font-mono">
                  {totalUnits} Units
                </Badge>
                <Badge variant="default" className="text-xs font-mono bg-emerald-600 text-white">
                  {getCurrencySymbol(currency)}{totalEstimatedCost.toFixed(2)}
                </Badge>
              </div>
            </div>
          </DialogHeader>

          {/* Form Content Scrollable */}
          <form id="multi-item-stock-form" onSubmit={handleSaveAllItems} className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
            {/* Global Settings Card: Invoice Mode & Global Category Helper */}
            <div className="p-4 bg-muted/30 rounded-xl border space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <ReceiptText className="w-4 h-4 text-primary" />
                  Supplier Invoice Upload Option
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  Choose how supplier invoices should be linked to these items
                </span>
              </div>

              {/* Mode Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceMode("single");
                    if (acquisitionSource === "OPENING_STOCK") {
                      setAcquisitionSource("DIRECT_PURCHASE_PAID");
                    }
                  }}
                  className={cn(
                    "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                    invoiceMode === "single"
                      ? "border-primary bg-primary/5 text-primary shadow-xs ring-1 ring-primary/20"
                      : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                      <FileCheck className="w-3.5 h-3.5 text-primary" />
                      Single Invoice for All Items
                    </span>
                    {invoiceMode === "single" && <Check className="w-3.5 h-3.5 text-primary" />}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    One receipt / invoice applied to all items in this batch.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInvoiceMode("individual");
                    if (acquisitionSource === "OPENING_STOCK") {
                      setAcquisitionSource("DIRECT_PURCHASE_PAID");
                    }
                  }}
                  className={cn(
                    "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                    invoiceMode === "individual"
                      ? "border-primary bg-primary/5 text-primary shadow-xs ring-1 ring-primary/20"
                      : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                      Separate Invoice Per Item
                    </span>
                    {invoiceMode === "individual" && <Check className="w-3.5 h-3.5 text-primary" />}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Upload an individual receipt for each separate item below.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInvoiceMode("none");
                    setAcquisitionSource("OPENING_STOCK");
                  }}
                  className={cn(
                    "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                    invoiceMode === "none"
                      ? "border-primary bg-primary/5 text-primary shadow-xs ring-1 ring-primary/20"
                      : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                      <X className="w-3.5 h-3.5 text-muted-foreground" />
                      No Invoice (Skip for Now)
                    </span>
                    {invoiceMode === "none" && <Check className="w-3.5 h-3.5 text-primary" />}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Add stock without attaching supplier invoice documents.
                  </span>
                </button>
              </div>

              {/* Single Shared Invoice Upload Box */}
              {invoiceMode === "single" && (
                <div className="p-3 bg-background rounded-lg border border-dashed border-primary/40 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        {singleInvoiceFile ? singleInvoiceFile.name : "Attach Shared Supplier Invoice"}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {singleInvoiceFile
                          ? `${(singleInvoiceFile.size / 1024).toFixed(1)} KB — Will be attached to all ${items.length} items`
                          : "Upload PDF, invoice image, or take a camera snapshot"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <input
                      ref={singleInvoiceInputRef}
                      type="file"
                      multiple
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={async (e) => {
                        const f = await combineUploadedFiles(e.target.files, "bulk_inventory_invoice");
                        if (f) setSingleInvoiceFile(f);
                        e.target.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      onClick={() => singleInvoiceInputRef.current?.click()}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {singleInvoiceFile ? "Change File" : "Choose File"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs gap-1.5"
                      onClick={() => handleTriggerCamera("single_invoice")}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Camera
                    </Button>
                    {singleInvoiceFile && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1"
                          onClick={() => openLocalFileInNewTab(singleInvoiceFile)}
                        >
                          <FileText className="w-3.5 h-3.5" /> Preview
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-destructive hover:bg-destructive/10"
                          onClick={() => setSingleInvoiceFile(null)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Accounting & Funding Source Selector */}
              <div className="p-3.5 bg-background rounded-lg border space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b pb-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Accounting Source & Funding Treatment
                  </Label>
                  <span className="text-[11px] text-muted-foreground">
                    Determines how this stock is recorded on your Balance Sheet
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* Option 1: Opening Stock */}
                  <button
                    type="button"
                    onClick={() => setAcquisitionSource("OPENING_STOCK")}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                      acquisitionSource === "OPENING_STOCK"
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-500/30"
                        : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <Boxes className="w-3.5 h-3.5 text-emerald-600" />
                        Opening / Existing Stock
                      </span>
                      {acquisitionSource === "OPENING_STOCK" && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Already in store / owner equity. No company cash deducted and no supplier debt created.
                    </span>
                  </button>

                  {/* Option 2: Paid Purchase */}
                  <button
                    type="button"
                    onClick={() => setAcquisitionSource("DIRECT_PURCHASE_PAID")}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                      acquisitionSource === "DIRECT_PURCHASE_PAID"
                        ? "border-blue-500 bg-blue-500/10 text-blue-900 dark:text-blue-200 ring-1 ring-blue-500/30"
                        : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5 text-blue-600" />
                        New Purchase (Paid Now)
                      </span>
                      {acquisitionSource === "DIRECT_PURCHASE_PAID" && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Bought with company funds today. Auto-generates an Approved & Paid Purchase Order.
                    </span>
                  </button>

                  {/* Option 3: Credit Purchase */}
                  <button
                    type="button"
                    onClick={() => setAcquisitionSource("DIRECT_PURCHASE_UNPAID")}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all flex flex-col justify-between",
                      acquisitionSource === "DIRECT_PURCHASE_UNPAID"
                        ? "border-amber-500 bg-amber-500/10 text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/30"
                        : "border-border hover:bg-muted/50 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-amber-600" />
                        Credit Purchase (Pay Later)
                      </span>
                      {acquisitionSource === "DIRECT_PURCHASE_UNPAID" && <Check className="w-3.5 h-3.5 text-amber-600" />}
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Delivered with supplier invoice on credit. Auto-generates an Accounts Payable PO.
                    </span>
                  </button>
                </div>

                {/* Extra vendor & payment inputs if Paid or Credit is selected */}
                {acquisitionSource !== "OPENING_STOCK" && (
                  <div className="pt-2 border-t grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-semibold">Vendor / Supplier Name</Label>
                      <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                        <div className="flex items-center gap-1">
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              role="combobox"
                              className="w-full justify-between h-8 text-xs bg-background font-normal"
                            >
                              <span className="truncate">
                                {vendorName || "Select or create a supplier..."}
                              </span>
                              <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          {vendorName && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                              onClick={() => {
                                setVendorName("");
                                setSelectedVendorId("");
                              }}
                              title="Clear vendor"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <PopoverContent className="w-[300px] sm:w-[350px] p-0" align="start">
                          <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                            <CommandInput
                              placeholder="Search or type new supplier..."
                              value={vendorSearch}
                              onValueChange={setVendorSearch}
                              className="h-8 text-xs"
                            />
                            <CommandList>
                              <CommandEmpty>
                                {vendorSearch.trim() ? (
                                  <div className="p-2">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="w-full text-xs justify-start text-primary font-medium hover:bg-primary/10"
                                      onClick={async () => {
                                        const name = vendorSearch.trim();
                                        setVendorName(name);
                                        setSelectedVendorId("");
                                        setVendorPopoverOpen(false);
                                        try {
                                          await addSupplier({ name });
                                          toast({ title: "Supplier Created", description: `"${name}" added to client base.` });
                                        } catch (e: any) {
                                          console.warn("Could not save supplier:", e);
                                        }
                                      }}
                                    >
                                      <Plus className="mr-1.5 h-3.5 w-3.5 text-primary" />
                                      Create & Select "{vendorSearch.trim()}"
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground p-3 block text-center">No suppliers found</span>
                                )}
                              </CommandEmpty>
                              <CommandGroup>
                                {suppliers.map((s) => {
                                  const isSelected = selectedVendorId === s.id || vendorName === s.name;
                                  return (
                                    <CommandItem
                                      key={s.id}
                                      value={s.name}
                                      onSelect={() => {
                                        setVendorName(s.name);
                                        setSelectedVendorId(s.id);
                                        setVendorPopoverOpen(false);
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
                    {acquisitionSource === "DIRECT_PURCHASE_PAID" && (
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Payment Method Used</Label>
                        <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                          <SelectTrigger className="h-8 text-xs bg-background">
                            <SelectValue placeholder="Payment method" />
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

              {/* Quick Bulk Category Applicator */}
              {items.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs">
                  <span className="text-muted-foreground flex items-center gap-1 font-medium">
                    Apply Category to all {items.length} items:
                  </span>
                  <div className="flex items-center gap-2">
                    <Select onValueChange={(val) => handleApplyCategoryToAll(val)}>
                      <SelectTrigger className="h-8 text-xs w-48">
                        <SelectValue placeholder="Quick category apply..." />
                      </SelectTrigger>
                      <SelectContent>
                        {inventoryCategories.map((c) => (
                          <SelectItem key={c.id} value={c.id} className="text-xs">
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            {/* List of Item Entries */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-600" />
                  Stock Item List ({items.length} {items.length === 1 ? "Item" : "Items"})
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="file"
                    ref={importFileInputRef}
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImportCSV(file);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isImportingCSV || isSaving}
                    onClick={() => importFileInputRef.current?.click()}
                    className="h-8 text-xs gap-1.5 font-medium border-blue-300 text-blue-700 bg-blue-50/70 hover:bg-blue-100 hover:text-blue-800 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                    title="Import items from CSV file"
                  >
                    {isImportingCSV ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                    )}
                    Import Stock (CSV)
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={downloadInventoryTemplate}
                    disabled={isSaving}
                    className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    title="Download blank CSV import template"
                  >
                    <Download className="w-3.5 h-3.5 text-muted-foreground" />
                    Template
                  </Button>
                  {items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearAllRows}
                      disabled={isSaving}
                      className="h-8 text-xs gap-1 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="Clear all rows and reset to 1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSaving}
                    onClick={handleAddRow}
                    className="h-8 text-xs gap-1.5 border-dashed border-emerald-400 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Another Item
                  </Button>
                </div>
              </div>

              {items.map((row, index) => {
                const rowQty = Number(row.quantity) || 0;
                const rowPrice = Number(row.price) || 0;
                const rowTotal = rowQty * rowPrice;

                return (
                  <div
                    key={row.localId}
                    className="p-4 rounded-xl border bg-card hover:border-primary/40 transition-all shadow-xs space-y-4 relative group"
                  >
                    {/* Item Card Header */}
                    <div className="flex items-center justify-between border-b pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold font-mono">
                          {index + 1}
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          {row.name ? row.name : `New Item #${index + 1}`}
                        </span>
                        {rowTotal > 0 && (
                          <Badge variant="secondary" className="text-[11px] font-mono">
                            Subtotal: {getCurrencySymbol(currency)}{rowTotal.toFixed(2)}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDuplicateRow(index)}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1"
                          title="Duplicate this item row"
                        >
                          <Copy className="w-3 h-3" />
                          <span className="hidden sm:inline">Duplicate</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={items.length <= 1}
                          onClick={() => handleRemoveRow(row.localId)}
                          className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                          title="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Main Row Inputs Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3.5">
                      {/* 1. Item Name */}
                      <div className="sm:col-span-2 md:col-span-4 space-y-1">
                        <Label className="text-xs font-medium">Item Name *</Label>
                        <Input
                          placeholder="e.g. Safety Boots Size 42"
                          value={row.name}
                          onChange={(e) => handleUpdateField(row.localId, "name", e.target.value)}
                          className="h-9 text-xs"
                          required
                        />
                      </div>

                      {/* 2. Category */}
                      <div className="sm:col-span-1 md:col-span-3 space-y-1">
                        <Label className="text-xs font-medium">Category *</Label>
                        <Select
                          value={row.inventoryCategoryId}
                          onValueChange={(val) => handleUpdateField(row.localId, "inventoryCategoryId", val)}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Select Category..." />
                          </SelectTrigger>
                          <SelectContent>
                            {inventoryCategories.map((c) => (
                              <SelectItem key={c.id} value={c.id} className="text-xs">
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* 3. Quantity in Stock */}
                      <div className="sm:col-span-1 md:col-span-2 space-y-1">
                        <Label className="text-xs font-medium">Quantity *</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          placeholder="1"
                          value={row.quantity}
                          onChange={(e) =>
                            handleUpdateField(
                              row.localId,
                              "quantity",
                              e.target.value === "" ? "" : Math.max(0, parseInt(e.target.value) || 0)
                            )
                          }
                          className="h-9 text-xs font-mono"
                          required
                        />
                      </div>

                      {/* 4. Unit Price */}
                      <div className="sm:col-span-1 md:col-span-3 space-y-1">
                        <Label className="text-xs font-medium">Unit Price ({getCurrencySymbol(currency)}) *</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                          value={row.price}
                          onChange={(e) =>
                            handleUpdateField(
                              row.localId,
                              "price",
                              e.target.value === "" ? "" : Math.max(0, parseFloat(e.target.value) || 0)
                            )
                          }
                          className="h-9 text-xs font-mono"
                          required
                        />
                      </div>
                    </div>

                    {/* Media Attachments Sub-Row (Image & Individual Invoice) */}
                    <div className="pt-2 border-t flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs bg-muted/20 p-2.5 rounded-lg">
                      {/* Item Image Upload */}
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 rounded-lg bg-muted border overflow-hidden shrink-0 flex items-center justify-center">
                          {row.imagePreviewUrl ? (
                            <Image
                              src={row.imagePreviewUrl}
                              alt={row.name || "Item image"}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-muted-foreground/60" />
                          )}
                        </div>
                        <div className="space-y-1">
                          <span className="font-medium text-foreground block">
                            Item Image {row.imageFile ? `(${row.imageFile.name})` : "(Optional)"}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <label className="cursor-pointer">
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-secondary hover:bg-secondary/80 text-[11px] font-medium border text-foreground">
                                <Upload className="w-3 h-3" />
                                {row.imageFile ? "Change" : "Upload"}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    handleUpdateField(row.localId, "imageFile", f);
                                    handleUpdateField(row.localId, "imagePreviewUrl", URL.createObjectURL(f));
                                  }
                                }}
                              />
                            </label>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[11px] gap-1"
                              onClick={() => handleTriggerCamera("item_image", row.localId)}
                            >
                              <Camera className="w-3 h-3" />
                              Snap
                            </Button>
                            {row.imageFile && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1.5 text-destructive"
                                onClick={() => {
                                  handleUpdateField(row.localId, "imageFile", null);
                                  handleUpdateField(row.localId, "imagePreviewUrl", null);
                                }}
                              >
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Individual Item Invoice Upload (if mode === 'individual') */}
                      {invoiceMode === "individual" && (
                        <div className="flex items-center gap-2 border-t md:border-t-0 md:border-l pt-2 md:pt-0 md:pl-3">
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <div className="space-y-1">
                            <span className="font-medium text-foreground block">
                              {row.invoiceFile ? row.invoiceFile.name : "Individual Invoice"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <label className="cursor-pointer">
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-secondary hover:bg-secondary/80 text-[11px] font-medium border text-foreground">
                                  <Upload className="w-3 h-3" />
                                  {row.invoiceFile ? "Change" : "Invoice"}
                                </span>
                                <input
                                  type="file"
                                  multiple
                                  accept="image/*,application/pdf"
                                  className="hidden"
                                  onChange={async (e) => {
                                    const f = await combineUploadedFiles(e.target.files, "item_invoice");
                                    if (f) handleUpdateField(row.localId, "invoiceFile", f);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 text-[11px] gap-1"
                                onClick={() => handleTriggerCamera("item_invoice", row.localId)}
                              >
                                <Camera className="w-3 h-3" />
                                Snap
                              </Button>
                              {row.invoiceFile && (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-6 px-2 text-[11px] gap-1"
                                    onClick={() => openLocalFileInNewTab(row.invoiceFile!)}
                                  >
                                    <FileText className="w-3 h-3" /> Preview
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-6 px-1.5 text-destructive"
                                    onClick={() => handleUpdateField(row.localId, "invoiceFile", null)}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Bottom Add Row Button */}
              <Button
                type="button"
                variant="outline"
                onClick={handleAddRow}
                className="w-full h-11 border-dashed border-2 text-xs font-semibold text-primary hover:bg-primary/5 gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                Add Another Item to Stock
              </Button>
            </div>

            {/* Upload Progress Bar if Saving */}
            {isSaving && (
              <div className="p-3.5 rounded-lg bg-muted/60 border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    {progressStatus}
                  </span>
                  <span className="font-mono text-muted-foreground">{Math.round(uploadProgress)}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}
          </form>

          {/* Footer Summary & Confirmation */}
          <DialogFooter className="px-6 py-3 border-t bg-muted/40 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground flex items-center gap-3">
              <span>
                Total Batch Value: <strong className="text-foreground font-mono">{getCurrencySymbol(currency)}{totalEstimatedCost.toFixed(2)}</strong>
              </span>
              <span>•</span>
              <span>
                Total Items: <strong className="text-foreground">{items.length}</strong>
              </span>
              <span>•</span>
              <span>
                Total Units: <strong className="text-foreground">{totalUnits}</strong>
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDialogClose}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="multi-item-stock-form"
                size="sm"
                disabled={isSaving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlusCircle className="w-4 h-4" />}
                Save {items.length} {items.length === 1 ? "Item" : "Items"} to Stock
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Camera Capture Dialog */}
      <CameraCaptureDialog
        open={isCameraOpen}
        onOpenChange={setIsCameraOpen}
        onCapture={handleCapturedFile}
      />
    </>
  );
}
