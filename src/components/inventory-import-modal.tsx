"use client";

import { useState, useRef, useMemo } from "react";
import Papa from "papaparse";
import { format } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Download,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  PlusCircle,
  FileText,
  Trash2,
  ArrowRight,
  Info,
  Loader2,
  Sparkles,
  Search,
} from "lucide-react";
import { InventoryItem, InventoryCategory } from "@/lib/types";
import { db } from "@/lib/firebase";
import { collection, doc, writeBatch, setDoc, addDoc } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { getCurrencySymbol } from "@/lib/currency";

// --- Helper: Download Blank Template ---
export function downloadInventoryTemplate() {
  const sampleRows = [
    {
      "Item ID": "",
      "Item Name": "A4 Printing Paper (Pack of 500)",
      "Category": "Office Supplies",
      "Quantity": 50,
      "Unit Price": 4500,
      "Item Type": "Finished Good",
    },
    {
      "Item ID": "",
      "Item Name": "Ballpoint Pens Blue (Box of 50)",
      "Category": "Office Supplies",
      "Quantity": 25,
      "Unit Price": 3200,
      "Item Type": "Finished Good",
    },
    {
      "Item ID": "",
      "Item Name": "Industrial Hydraulic Oil 20L",
      "Category": "Raw Materials",
      "Quantity": 10,
      "Unit Price": 18500,
      "Item Type": "Raw Material",
    },
  ];

  const csv = Papa.unparse(sampleRows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "inventory_import_template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// --- Helper: Export Current Inventory to CSV ---
export function exportInventoryToCSV(
  items: InventoryItem[],
  categories: InventoryCategory[]
) {
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const csvData = items.map((item) => {
    const categoryName =
      categoryMap.get(item.inventoryCategoryId) || "Uncategorized";
    const status =
      item.quantity > 0
        ? "In Stock"
        : item.quantity === 0
        ? "Out of Stock"
        : `Deficit (${item.quantity})`;

    return {
      "Item ID": item.id,
      "Item Name": item.name,
      "Category": categoryName,
      "Quantity": item.quantity,
      "Unit Price": item.price || 0,
      "Total Value": (item.quantity || 0) * (item.price || 0),
      "Item Type": item.type || "Finished Good",
      "Status": status,
    };
  });

  const csv = Papa.unparse(csvData);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute(
    "download",
    `inventory_export_${format(new Date(), "yyyy-MM-dd")}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedItemRow {
  rowNumber: number;
  rawId?: string;
  name: string;
  categoryName: string;
  quantity: number;
  price: number;
  itemType: "Raw Material" | "Finished Good";
  action: "create" | "update" | "error";
  matchedItem?: InventoryItem;
  errors: string[];
}

interface InventoryImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingInventory: InventoryItem[];
  categories: InventoryCategory[];
  currency?: string;
  onSuccess?: () => void;
}

export function InventoryImportModal({
  isOpen,
  onClose,
  existingInventory,
  categories,
  currency = "₦",
  onSuccess,
}: InventoryImportModalProps) {
  const sym = getCurrencySymbol(currency);
  const { loggedInUser } = useSettings();
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [progressStatus, setProgressStatus] = useState("");

  // Settings
  const [updateMode, setUpdateMode] = useState<"overwrite" | "add">("overwrite");
  const [autoCreateCategories, setAutoCreateCategories] = useState(true);
  const [fallbackCategoryId, setFallbackCategoryId] = useState<string>(
    categories[0]?.id || ""
  );

  // Parsed rows
  const [rawRows, setRawRows] = useState<Record<string, any>[]>([]);
  const [filterTab, setFilterTab] = useState<"all" | "create" | "update" | "error">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Clean numerical values (removes currency symbols, commas, spaces)
  const cleanNumber = (val: any): number => {
    if (typeof val === "number") return isNaN(val) ? 0 : val;
    if (!val) return 0;
    const str = String(val).replace(/[^0-9.-]/g, "").trim();
    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  };

  // Find column name in row case-insensitively
  const findValueByKeys = (row: Record<string, any>, regexPatterns: RegExp[]): any => {
    const keys = Object.keys(row);
    for (const pattern of regexPatterns) {
      const match = keys.find((k) => pattern.test(k.trim()));
      if (match !== undefined) return row[match];
    }
    return undefined;
  };

  // Parse and match items
  const processedRows: ParsedItemRow[] = useMemo(() => {
    if (!rawRows || rawRows.length === 0) return [];

    const existingById = new Map<string, InventoryItem>();
    const existingByName = new Map<string, InventoryItem>();

    existingInventory.forEach((item) => {
      existingById.set(item.id, item);
      existingByName.set(item.name.trim().toLowerCase(), item);
    });

    return rawRows.map((row, index) => {
      const rowNumber = index + 2; // +1 for 0-index, +1 for header row
      const errors: string[] = [];

      // Extract ID
      const rawIdVal = findValueByKeys(row, [
        /^item\s*id/i,
        /^id$/i,
        /^inventory\s*item\s*id/i,
      ]);
      const rawId = rawIdVal !== undefined && String(rawIdVal).trim() !== "" ? String(rawIdVal).trim() : undefined;

      // Extract Name
      const nameVal = findValueByKeys(row, [
        /^item\s*name/i,
        /^name$/i,
        /^product\s*name/i,
        /^item$/i,
        /^title$/i,
      ]);
      const name = nameVal !== undefined ? String(nameVal).trim() : "";

      // Extract Category
      const catVal = findValueByKeys(row, [
        /^category\s*name/i,
        /^category$/i,
        /^inventory\s*category/i,
        /^department$/i,
      ]);
      const categoryName = catVal !== undefined ? String(catVal).trim() : "";

      // Extract Quantity
      const qtyVal = findValueByKeys(row, [
        /^quantity$/i,
        /^qty$/i,
        /^stock$/i,
        /^units$/i,
        /^count$/i,
        /^amount$/i,
      ]);
      const quantity = cleanNumber(qtyVal);

      // Extract Price
      const priceVal = findValueByKeys(row, [
        /^unit\s*price/i,
        /^price$/i,
        /^unit\s*cost/i,
        /^cost$/i,
        /^rate$/i,
      ]);
      const price = cleanNumber(priceVal);

      // Extract Type
      const typeVal = findValueByKeys(row, [
        /^item\s*type/i,
        /^type$/i,
      ]);
      let itemType: "Raw Material" | "Finished Good" = "Finished Good";
      if (typeVal && String(typeVal).toLowerCase().includes("raw")) {
        itemType = "Raw Material";
      }

      // Validations
      if (!name) {
        errors.push("Missing Item Name");
      }
      if (qtyVal === undefined || String(qtyVal).trim() === "") {
        errors.push("Missing Quantity");
      }

      // Matching logic:
      // 1. Try matching by raw ID
      let matchedItem: InventoryItem | undefined = undefined;
      if (rawId && existingById.has(rawId)) {
        matchedItem = existingById.get(rawId);
      }

      // 2. Fallback: match by Item Name (case-insensitive)
      if (!matchedItem && name) {
        matchedItem = existingByName.get(name.toLowerCase());
      }

      let action: "create" | "update" | "error" = "create";
      if (errors.length > 0) {
        action = "error";
      } else if (matchedItem) {
        action = "update";
      }

      return {
        rowNumber,
        rawId,
        name,
        categoryName,
        quantity,
        price,
        itemType,
        action,
        matchedItem,
        errors,
      };
    });
  }, [rawRows, existingInventory]);

  // Statistics
  const stats = useMemo(() => {
    const total = processedRows.length;
    const toCreate = processedRows.filter((r) => r.action === "create").length;
    const toUpdate = processedRows.filter((r) => r.action === "update").length;
    const errors = processedRows.filter((r) => r.action === "error").length;

    // Detect unique new category names that don't exist yet
    const existingCatNames = new Set(
      categories.map((c) => c.name.trim().toLowerCase())
    );
    const newCategories = new Set<string>();
    processedRows.forEach((r) => {
      if (r.categoryName && !existingCatNames.has(r.categoryName.toLowerCase())) {
        newCategories.add(r.categoryName);
      }
    });

    return {
      total,
      toCreate,
      toUpdate,
      errors,
      newCategoriesCount: newCategories.size,
      newCategoriesList: Array.from(newCategories),
    };
  }, [processedRows, categories]);

  // Filtered rows for the preview table
  const displayedRows = useMemo(() => {
    return processedRows.filter((r) => {
      if (filterTab !== "all" && r.action !== filterTab) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        return (
          r.name.toLowerCase().includes(query) ||
          r.categoryName.toLowerCase().includes(query) ||
          (r.rawId && r.rawId.toLowerCase().includes(query))
        );
      }
      return true;
    });
  }, [processedRows, filterTab, searchQuery]);

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".csv")) {
      toast({
        title: "Invalid File Type",
        description: "Please upload a valid CSV (.csv) file.",
        variant: "destructive",
      });
      return;
    }

    setSelectedFile(file);
    setIsParsing(true);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (results) => {
        setIsParsing(false);
        if (results.errors && results.errors.length > 0 && results.data.length === 0) {
          toast({
            title: "CSV Parsing Error",
            description: results.errors[0]?.message || "Failed to read CSV file.",
            variant: "destructive",
          });
          return;
        }
        setRawRows(results.data as Record<string, any>[]);
        toast({
          title: "File Processed",
          description: `Found ${results.data.length} row(s) in "${file.name}". Review the preview below before importing.`,
        });
      },
      error: (error) => {
        setIsParsing(false);
        toast({
          title: "Error Parsing File",
          description: error.message,
          variant: "destructive",
        });
      },
    });
  };

  const handleReset = () => {
    setSelectedFile(null);
    setRawRows([]);
    setSearchQuery("");
    setFilterTab("all");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Perform Commit / Batch Import
  const handleConfirmImport = async () => {
    if (!loggedInUser?.businessId) {
      toast({
        title: "Authentication Required",
        description: "You must be signed in with a valid business account.",
        variant: "destructive",
      });
      return;
    }

    const validRows = processedRows.filter((r) => r.action !== "error");
    if (validRows.length === 0) {
      toast({
        title: "No Valid Items",
        description: "There are no valid items to import. Please resolve any errors in the CSV.",
        variant: "destructive",
      });
      return;
    }

    setIsImporting(true);
    setImportProgress(10);
    setProgressStatus("Preparing categories...");

    try {
      // 1. Process and create any missing categories if auto-create is enabled
      const categoryMap = new Map<string, string>(); // lowercase name -> category ID
      categories.forEach((cat) => {
        categoryMap.set(cat.name.trim().toLowerCase(), cat.id);
      });

      if (autoCreateCategories && stats.newCategoriesCount > 0) {
        setProgressStatus(`Creating ${stats.newCategoriesCount} new category/categories...`);
        for (const catName of stats.newCategoriesList) {
          const newCatRef = await addDoc(collection(db, "inventory_categories"), {
            name: catName,
            businessId: loggedInUser.businessId,
          });
          categoryMap.set(catName.toLowerCase(), newCatRef.id);
        }
      }

      setImportProgress(30);
      setProgressStatus(`Importing ${validRows.length} inventory items...`);

      // 2. Prepare items for batch writes
      const defaultCatId = fallbackCategoryId || categories[0]?.id || "";

      // Firestore batches are limited to 500 writes each
      const BATCH_SIZE = 400;
      let processedCount = 0;

      for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        const chunk = validRows.slice(i, i + BATCH_SIZE);

        for (const row of chunk) {
          let resolvedCatId = defaultCatId;
          if (row.categoryName && categoryMap.has(row.categoryName.toLowerCase())) {
            resolvedCatId = categoryMap.get(row.categoryName.toLowerCase())!;
          }

          if (row.action === "update" && row.matchedItem) {
            const existing = row.matchedItem;
            const updatedQuantity =
              updateMode === "overwrite"
                ? row.quantity
                : (existing.quantity || 0) + row.quantity;

            const docRef = doc(db, "inventory", existing.id);
            batch.set(
              docRef,
              {
                name: row.name,
                quantity: updatedQuantity,
                price: row.price !== undefined ? row.price : existing.price,
                inventoryCategoryId: resolvedCatId || existing.inventoryCategoryId,
                type: row.itemType || existing.type || "Finished Good",
                businessId: loggedInUser.businessId,
                updatedAt: new Date().toISOString(),
              },
              { merge: true }
            );
          } else {
            // Create new item
            const newDocRef = doc(collection(db, "inventory"));
            batch.set(newDocRef, {
              id: newDocRef.id,
              name: row.name,
              quantity: row.quantity,
              price: row.price || 0,
              inventoryCategoryId: resolvedCatId,
              type: row.itemType || "Finished Good",
              businessId: loggedInUser.businessId,
              imageUrl: null,
              invoicePath: null,
              createdAt: new Date().toISOString(),
            });
          }
        }

        await batch.commit();
        processedCount += chunk.length;
        const pct = 30 + Math.floor((processedCount / validRows.length) * 65);
        setImportProgress(Math.min(95, pct));
      }

      setImportProgress(100);
      setProgressStatus("Done!");

      toast({
        title: "Inventory Imported Successfully!",
        description: `Import completed: ${stats.toCreate} item(s) created, ${stats.toUpdate} item(s) updated.`,
      });

      if (onSuccess) {
        onSuccess();
      }

      handleReset();
      onClose();
    } catch (error: any) {
      console.error("Error importing inventory items:", error);
      toast({
        title: "Import Failed",
        description: error.message || "An error occurred while importing inventory items.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
      setImportProgress(0);
      setProgressStatus("");
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !isImporting && !open && onClose()}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[92vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl">
        {/* Header */}
        <DialogHeader className="px-6 py-4 border-b bg-muted/40 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shadow-xs">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2">
                  Import & Update Inventory
                  <Badge variant="outline" className="text-xs font-semibold bg-primary/5 text-primary">
                    CSV Format
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Upload a CSV file to add new stock or update existing item quantities and prices in bulk.
                </DialogDescription>
              </div>
            </div>

            {/* Template Download Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={downloadInventoryTemplate}
              className="gap-2 shrink-0 border-primary/30 hover:bg-primary/5 text-xs font-medium"
              title="Download standard CSV template with sample rows"
            >
              <Download className="w-3.5 h-3.5 text-primary" />
              <span>Download Template (CSV)</span>
            </Button>
          </div>
        </DialogHeader>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Step 1: Upload or Replace File */}
          {!selectedFile ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 hover:bg-primary/5 transition-all rounded-xl p-8 text-center cursor-pointer flex flex-col items-center justify-center gap-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                {isParsing ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>
              <div>
                <p className="font-semibold text-sm">
                  Click to select a CSV file or drag and drop
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Supports standard CSV exports or filled templates with Item Name, Quantity, Unit Price, and Category.
                </p>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="text-xs pointer-events-none"
                >
                  Browse Files
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    downloadInventoryTemplate();
                  }}
                  className="text-xs text-primary gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Need a template? Download here
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 rounded-xl border bg-card/60 gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold truncate max-w-xs sm:max-w-md">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(1)} KB • {processedRows.length} item(s) found
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs h-8"
                  disabled={isImporting}
                >
                  Change File
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleReset}
                  className="text-xs h-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                  disabled={isImporting}
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                </Button>
              </div>
            </div>
          )}

          {/* Configuration Options */}
          {selectedFile && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl border bg-muted/20">
              {/* Option 1: Existing Item Update Mode */}
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  When updating existing stock:
                </Label>
                <RadioGroup
                  value={updateMode}
                  onValueChange={(v) => setUpdateMode(v as "overwrite" | "add")}
                  className="space-y-1.5"
                  disabled={isImporting}
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="overwrite" id="mode-overwrite" />
                    <Label
                      htmlFor="mode-overwrite"
                      className="text-xs cursor-pointer font-medium leading-none"
                    >
                      <span className="font-semibold text-foreground">
                        Overwrite Stock Quantity
                      </span>{" "}
                      (Stocktaking / set exact shelf count)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="add" id="mode-add" />
                    <Label
                      htmlFor="mode-add"
                      className="text-xs cursor-pointer font-medium leading-none"
                    >
                      <span className="font-semibold text-foreground">
                        Add to Current Stock
                      </span>{" "}
                      (Restock intake / increment quantity)
                    </Label>
                  </div>
                </RadioGroup>
              </div>

              {/* Option 2: Category Handling */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="auto-category"
                    className="text-xs font-semibold cursor-pointer"
                  >
                    Auto-create missing categories
                  </Label>
                  <Switch
                    id="auto-category"
                    checked={autoCreateCategories}
                    onCheckedChange={setAutoCreateCategories}
                    disabled={isImporting}
                  />
                </div>
                <div className="text-[11px] text-muted-foreground">
                  If enabled, new categories found in your CSV will be created automatically.
                </div>

                {!autoCreateCategories && (
                  <div className="space-y-1 pt-1">
                    <Label className="text-xs">Fallback Category:</Label>
                    <Select
                      value={fallbackCategoryId}
                      onValueChange={setFallbackCategoryId}
                      disabled={isImporting}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Select fallback category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id} className="text-xs">
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Stats Bar */}
          {selectedFile && processedRows.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border bg-card">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="secondary"
                  className="font-mono text-xs py-1 px-2.5 gap-1.5"
                >
                  <span>Total:</span>
                  <span className="font-bold">{stats.total}</span>
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 text-xs py-1 px-2.5 gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-emerald-600" />
                  <span>To Create (New):</span>
                  <span className="font-bold">{stats.toCreate}</span>
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-blue-300 text-xs py-1 px-2.5 gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                  <span>To Update (Existing):</span>
                  <span className="font-bold">{stats.toUpdate}</span>
                </Badge>
                {stats.errors > 0 && (
                  <Badge
                    variant="destructive"
                    className="text-xs py-1 px-2.5 gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Errors:</span>
                    <span className="font-bold">{stats.errors}</span>
                  </Badge>
                )}
                {stats.newCategoriesCount > 0 && (
                  <Badge
                    variant="outline"
                    className="bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950 dark:text-purple-300 text-xs py-1 px-2.5 gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                    <span>New Categories:</span>
                    <span className="font-bold">{stats.newCategoriesCount}</span>
                  </Badge>
                )}
              </div>

              {/* Quick Filter Tabs & Search */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-44">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Search rows..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Tabs
                  value={filterTab}
                  onValueChange={(v) => setFilterTab(v as any)}
                  className="shrink-0"
                >
                  <TabsList className="h-8 text-xs p-0.5">
                    <TabsTrigger value="all" className="text-xs px-2.5 h-7">
                      All
                    </TabsTrigger>
                    <TabsTrigger value="create" className="text-xs px-2.5 h-7">
                      New
                    </TabsTrigger>
                    <TabsTrigger value="update" className="text-xs px-2.5 h-7">
                      Update
                    </TabsTrigger>
                    {stats.errors > 0 && (
                      <TabsTrigger value="error" className="text-xs px-2.5 h-7 text-destructive">
                        Errors
                      </TabsTrigger>
                    )}
                  </TabsList>
                </Tabs>
              </div>
            </div>
          )}

          {/* Preview Table */}
          {selectedFile && processedRows.length > 0 && (
            <div className="border rounded-xl overflow-hidden">
              <ScrollArea className="max-h-[320px] w-full">
                <Table className="text-xs">
                  <TableHeader className="bg-muted/50 sticky top-0 z-10">
                    <TableRow>
                      <TableHead className="w-12 text-center">#</TableHead>
                      <TableHead className="w-24">Action</TableHead>
                      <TableHead>Item Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Quantity</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead className="w-36">Details / Errors</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                          No items match the selected filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      displayedRows.map((row) => {
                        const isUpdate = row.action === "update" && row.matchedItem;
                        const isError = row.action === "error";

                        const oldQty = isUpdate ? row.matchedItem!.quantity : null;
                        const newQty = isUpdate
                          ? updateMode === "overwrite"
                            ? row.quantity
                            : (oldQty || 0) + row.quantity
                          : row.quantity;

                        const oldPrice = isUpdate ? row.matchedItem!.price : null;
                        const newPrice = row.price;

                        return (
                          <TableRow
                            key={`row-${row.rowNumber}`}
                            className={isError ? "bg-destructive/5" : undefined}
                          >
                            <TableCell className="text-center font-mono text-muted-foreground">
                              {row.rowNumber}
                            </TableCell>
                            <TableCell>
                              {isError ? (
                                <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                                  Invalid
                                </Badge>
                              ) : isUpdate ? (
                                <Badge
                                  variant="outline"
                                  className="bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950 dark:text-blue-300 text-[10px] py-0 px-1.5"
                                >
                                  Update
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] py-0 px-1.5"
                                >
                                  Create
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="font-medium max-w-xs truncate">
                              {row.name || <span className="text-destructive font-normal italic">Missing Name</span>}
                              {row.rawId && (
                                <span className="block text-[10px] text-muted-foreground font-mono truncate">
                                  ID: {row.rawId}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {row.categoryName || (
                                <span className="text-muted-foreground italic">
                                  Default
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {isUpdate ? (
                                <div className="inline-flex items-center gap-1">
                                  <span className="text-muted-foreground line-through">
                                    {oldQty}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-muted-foreground inline" />
                                  <span className="font-bold text-foreground">
                                    {newQty}
                                  </span>
                                </div>
                              ) : (
                                <span className="font-semibold">{newQty}</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono">
                              {isUpdate && oldPrice !== newPrice ? (
                                <div className="inline-flex items-center gap-1">
                                  <span className="text-muted-foreground line-through">
                                    {sym}
                                    {Number(oldPrice || 0).toLocaleString()}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-muted-foreground inline" />
                                  <span className="font-bold text-foreground">
                                    {sym}
                                    {Number(newPrice).toLocaleString()}
                                  </span>
                                </div>
                              ) : (
                                <span>
                                  {sym}
                                  {Number(newPrice).toLocaleString()}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {isError ? (
                                <span className="text-[11px] text-destructive flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3 shrink-0" />
                                  {row.errors.join(", ")}
                                </span>
                              ) : isUpdate ? (
                                <span className="text-[11px] text-blue-600 dark:text-blue-400">
                                  Matches: &ldquo;{row.matchedItem?.name}&rdquo;
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                  New inventory item
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>
          )}

          {/* Import Progress Bar */}
          {isImporting && (
            <div className="space-y-2 p-4 rounded-xl border bg-muted/40">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  {progressStatus || "Importing items..."}
                </span>
                <span className="font-mono font-bold">{importProgress}%</span>
              </div>
              <Progress value={importProgress} className="h-2" />
            </div>
          )}

          {/* Quick Helper Notes */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-muted/40 border text-xs text-muted-foreground">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-foreground">
                How import matching works:
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                <li>
                  <strong>To update existing items:</strong> Keep the <code>Item ID</code> from your export or use the exact item name. You can choose whether to overwrite the stock count or add to the current balance.
                </li>
                <li>
                  <strong>To add new items:</strong> Leave <code>Item ID</code> blank. Any items not found in your catalog will be created as new entries.
                </li>
                <li>
                  Existing item pictures and attached invoices will be safely preserved during updates.
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <DialogFooter className="px-6 py-3.5 border-t bg-muted/30 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground self-start sm:self-center">
            {selectedFile && (
              <span>
                Ready to commit: <strong>{stats.toCreate}</strong> new,{" "}
                <strong>{stats.toUpdate}</strong> update
                {stats.errors > 0 ? (
                  <span className="text-destructive ml-1">
                    ({stats.errors} error(s) will be skipped)
                  </span>
                ) : null}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isImporting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmImport}
              disabled={isImporting || !selectedFile || processedRows.filter((r) => r.action !== "error").length === 0}
              className="gap-1.5"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Import {stats.toCreate + stats.toUpdate} Item(s)
                  </span>
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
