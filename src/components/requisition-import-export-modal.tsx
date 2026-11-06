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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
  Download,
  Upload,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  FileDown,
  Trash2,
  Info,
  Loader2,
  Sparkles,
  Check,
  Package,
  Layers,
  ArrowRight,
} from "lucide-react";
import { Request, RequestItem, Payment, User } from "@/lib/types";
import { db } from "@/lib/firebase";
import { collection, doc, writeBatch } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { sanitizeFirestoreData } from "@/lib/utils";
import { getCurrencySymbol } from "@/lib/currency";

// --- Standard 10-Field Template Definition ---
export const REQUISITION_IMPORT_HEADERS = [
  "Date",
  "Request Type",
  "Stock In / Out Items",
  "Description",
  "Request For",
  "Created By",
  "Assigned To",
  "Approved By",
  "Total Cost",
  "Amount Paid",
] as const;

export function downloadRequisitionTemplate() {
  const sampleRows = [
    {
      "Date": "2026-11-06",
      "Request Type": "General Expense",
      "Stock In / Out Items": "A4 Paper x 5 @ 4500, Blue Pens x 2 @ 3000",
      "Description": "Monthly stationery and printing papers for admin office",
      "Request For": "Emeka Onyije",
      "Created By": "Admin",
      "Assigned To": "Emeka Onyije",
      "Approved By": "Admin",
      "Total Cost": "28500",
      "Amount Paid": "28500",
    },
    {
      "Date": "2026-11-06",
      "Request Type": "For Stock",
      "Stock In / Out Items": "Safety Helmets x 10 @ 6000, Work Gloves x 20 @ 1500",
      "Description": "Warehouse safety PPE replenishment",
      "Request For": "Warehouse Storekeeper",
      "Created By": "Admin",
      "Assigned To": "Unassigned",
      "Approved By": "Admin",
      "Total Cost": "90000",
      "Amount Paid": "90000",
    },
    {
      "Date": "2026-11-06",
      "Request Type": "From Stock",
      "Stock In / Out Items": "Mask x 2",
      "Description": "Dust masks issued to workshop technician",
      "Request For": "Workshop Tech",
      "Created By": "Admin",
      "Assigned To": "Unassigned",
      "Approved By": "Admin",
      "Total Cost": "0",
      "Amount Paid": "0",
    },
  ];

  const csv = Papa.unparse(sampleRows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `requisitions_import_template_${format(new Date(), "yyyy-MM-dd")}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Helper to sanitize numeric inputs from strings like "₦ 10,000.50" or "$500"
function parseNumericValue(val: any): number {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const cleaned = String(val).replace(/[^0-9.-]+/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

// Helper to parse items string like "Item A x 2 @ 5000, Item B x 1 @ 10000"
function parseItemsString(itemsStr: string, fallbackDesc: string, fallbackTotal: number): RequestItem[] {
  if (!itemsStr || !itemsStr.trim()) {
    return [
      {
        id: `item_${Date.now()}_0`,
        name: (fallbackDesc || "Requisition Item").replace(/\[.*?\]/g, "").replace(/\(.*?\)/g, "").trim() || "Item",
        quantity: 1,
        price: fallbackTotal > 0 ? fallbackTotal : 0,
        inventoryItemId: null,
      },
    ];
  }

  // Split by comma or semicolon, but be mindful of parentheses
  const parts = itemsStr.split(/[,;\n]/).map(p => p.trim()).filter(Boolean);
  const parsedItems: RequestItem[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    // Match patterns like: "Item Name x 2 @ 5000" or "Item Name x2" or "Item Name (x2)"
    const match = part.match(/^(.+?)(?:\s*(?:x|\*|\()\s*(\d+(?:\.\d+)?)\s*\)?)?(?:\s*(?:@|at)\s*([\d,.]+))?$/i);
    
    if (match) {
      const name = match[1].trim();
      const qty = match[2] ? parseFloat(match[2]) : 1;
      const price = match[3] ? parseNumericValue(match[3]) : 0;
      parsedItems.push({
        id: `item_${Date.now()}_${i}`,
        name: name || `Item ${i + 1}`,
        quantity: isNaN(qty) || qty <= 0 ? 1 : qty,
        price: isNaN(price) || price < 0 ? 0 : price,
        inventoryItemId: null,
      });
    } else {
      parsedItems.push({
        id: `item_${Date.now()}_${i}`,
        name: part,
        quantity: 1,
        price: 0,
        inventoryItemId: null,
      });
    }
  }

  if (parsedItems.length === 0) {
    parsedItems.push({
      id: `item_${Date.now()}_0`,
      name: fallbackDesc || "Item",
      quantity: 1,
      price: fallbackTotal,
      inventoryItemId: null,
    });
  }

  return parsedItems;
}

interface ParsedRequisitionRow {
  date: string;
  requestType: "GENERAL_EXPENSE" | "FOR_STOCK" | "FROM_STOCK";
  rawRequestType: string;
  itemsString: string;
  parsedItems: RequestItem[];
  description: string;
  requestFor: string;
  matchedRequestForUser: User | null;
  createdBy: string;
  matchedCreatedByUser: User | null;
  assignedTo: string;
  matchedAssignedToUser: User | null;
  approvedBy: string;
  matchedApprovedByUser: User | null;
  totalCost: number;
  amountPaid: number;
  isValid: boolean;
  validationError?: string;
}

interface RequisitionImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  filteredRequests?: Request[];
  selectedRequests?: Request[];
}

export function RequisitionImportExportModal({
  isOpen,
  onClose,
  filteredRequests = [],
  selectedRequests = [],
}: RequisitionImportExportModalProps) {
  const { toast } = useToast();
  const { requests, users, loggedInUser, currency, exchangeRates, businessProfile } = useSettings();

  const [activeTab, setActiveTab] = useState<"import" | "export">("import");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parsing state
  const [parsedRows, setParsedRows] = useState<ParsedRequisitionRow[]>([]);
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);

  // Export state
  const [exportScope, setExportScope] = useState<"all" | "filtered" | "selected">("filtered");
  const [isExporting, setIsExporting] = useState(false);

  // Reset state on open/close
  const handleClose = () => {
    setParsedRows([]);
    setRawFile(null);
    setIsImporting(false);
    setImportProgress(0);
    onClose();
  };

  // Helper: Find user in system by string (name, email, or id)
  const resolveUser = (input: string): User | null => {
    if (!input || !input.trim()) return null;
    const clean = input.trim().toLowerCase();
    return (
      users.find(
        u =>
          u.id === input ||
          (u.name && u.name.toLowerCase() === clean) ||
          (u.email && u.email.toLowerCase() === clean)
      ) ||
      users.find(
        u =>
          (u.name && u.name.toLowerCase().includes(clean)) ||
          clean.includes((u.name || "").toLowerCase())
      ) ||
      null
    );
  };

  // Handle CSV file selection and parsing
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRawFile(file);
    setIsProcessingFile(true);

    Papa.parse<Record<string, any>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header: string) => header.trim(),
      complete: (results) => {
        setIsProcessingFile(false);
        const data = results.data;
        if (!data || data.length === 0) {
          toast({
            title: "Empty File",
            description: "The selected CSV contains no records or rows.",
            variant: "destructive",
          });
          return;
        }

        const rows: ParsedRequisitionRow[] = data.map((row, index) => {
          // Flexible key lookup to handle slight casing or naming variations
          const getVal = (...keys: string[]) => {
            for (const k of keys) {
              const matchedKey = Object.keys(row).find(
                rk => rk.toLowerCase().replace(/[^a-z0-9]/g, "") === k.toLowerCase().replace(/[^a-z0-9]/g, "")
              );
              if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
                return String(row[matchedKey]).trim();
              }
            }
            return "";
          };

          const rawDate = getVal("Date", "Request Date", "Created Date");
          const rawType = getVal("Request Type", "Type", "Association", "Request Association");
          const itemsString = getVal("Stock In / Out Items", "Stock In Out Items", "Items", "Items List");
          const description = getVal("Description", "Purpose", "Title", "Item Description");
          const requestFor = getVal("Request For", "Requested For", "Requester", "Staff", "Beneficiary");
          const createdBy = getVal("Created By", "Logged By", "Creator", "Author");
          const assignedTo = getVal("Assigned To", "Assigned", "Handler");
          const approvedBy = getVal("Approved By", "Authorizer", "Manager", "Approver");
          const totalCostStr = getVal("Total Cost", "Total", "Cost", "Estimated Cost", "Amount");
          const amountPaidStr = getVal("Amount Paid", "Paid", "Disbursed", "Disbursed Amount");

          // Determine Request Type
          const typeLower = rawType.toLowerCase();
          let requestType: "GENERAL_EXPENSE" | "FOR_STOCK" | "FROM_STOCK" = "GENERAL_EXPENSE";
          if (typeLower.includes("for stock") || typeLower.includes("restock") || typeLower.includes("inventory")) {
            requestType = "FOR_STOCK";
          } else if (typeLower.includes("from stock") || typeLower.includes("stock out") || typeLower.includes("issuance") || typeLower.includes("store release")) {
            requestType = "FROM_STOCK";
          }

          const totalCost = parseNumericValue(totalCostStr);
          const amountPaid = parseNumericValue(amountPaidStr);

          // User resolutions
          const matchedRequestForUser = resolveUser(requestFor);
          const matchedCreatedByUser = resolveUser(createdBy);
          const matchedAssignedToUser = resolveUser(assignedTo);
          const matchedApprovedByUser = resolveUser(approvedBy);

          // Parse Items breakdown
          const parsedItems = parseItemsString(itemsString, description, totalCost);

          // Normalize Date
          let validDateStr = new Date().toISOString();
          if (rawDate) {
            const parsedD = new Date(rawDate);
            if (!isNaN(parsedD.getTime())) {
              validDateStr = parsedD.toISOString();
            }
          }

          let isValid = true;
          let validationError = "";

          if (!description && parsedItems.length === 0) {
            isValid = false;
            validationError = "Missing description or item name";
          }

          return {
            date: validDateStr,
            requestType,
            rawRequestType: rawType || "General Expense",
            itemsString,
            parsedItems,
            description: description || parsedItems[0]?.name || "Imported Requisition",
            requestFor: requestFor || matchedRequestForUser?.name || "Staff",
            matchedRequestForUser,
            createdBy: createdBy || matchedCreatedByUser?.name || loggedInUser?.name || "Admin",
            matchedCreatedByUser,
            assignedTo: assignedTo || matchedAssignedToUser?.name || "Unassigned",
            matchedAssignedToUser,
            approvedBy: approvedBy || (matchedApprovedByUser ? matchedApprovedByUser.name : ""),
            matchedApprovedByUser,
            totalCost: requestType === "FROM_STOCK" ? 0 : totalCost,
            amountPaid: requestType === "FROM_STOCK" ? 0 : amountPaid,
            isValid,
            validationError,
          };
        });

        setParsedRows(rows);
        toast({
          title: "File Parsed Successfully",
          description: `Loaded ${rows.length} requisition(s) ready for review and import.`,
        });
      },
      error: (error) => {
        setIsProcessingFile(false);
        toast({
          title: "CSV Parse Error",
          description: error.message,
          variant: "destructive",
        });
      },
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Perform Firestore Batch Import
  const handleExecuteImport = async () => {
    if (!loggedInUser?.businessId) {
      toast({ title: "Authentication Required", description: "Business ID not detected.", variant: "destructive" });
      return;
    }

    const validRows = parsedRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      toast({ title: "No Valid Records", description: "None of the parsed rows are valid for import.", variant: "destructive" });
      return;
    }

    setIsImporting(true);
    setImportProgress(0);

    try {
      // Keep track of existing PO numbers so sequential numbering never clashes
      const existingReqsAccumulator: Request[] = [...(requests || [])];
      const BATCH_SIZE = 400; // Firestore limit is 500 operations per batch
      let totalImported = 0;

      for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
        const slice = validRows.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);

        for (let j = 0; j < slice.length; j++) {
          const row = slice[j];
          const newDocRef = doc(collection(db, "requests"));

          // Generate sequential PO number
          const poNumber = generatePurchaseOrderNumber({
            date: row.date,
            existingRequests: existingReqsAccumulator,
          });

          // Compute approval state
          const isApproved = Boolean(row.approvedBy || row.matchedApprovedByUser);
          const approverUser = row.matchedApprovedByUser || (row.approvedBy ? resolveUser(row.approvedBy) : null);
          const approverId = approverUser?.id || (isApproved ? loggedInUser.id : null);
          const approverName = approverUser?.name || row.approvedBy || (isApproved ? loggedInUser.name : null);

          const approvals = isApproved
            ? [
                {
                  userId: approverId || loggedInUser.id,
                  userName: approverName || "Approver",
                  date: row.date,
                  note: "Authorized via Bulk Requisition Import",
                },
              ]
            : [];

          // Compute payments
          const payments: Payment[] = [];
          let paymentStatus: "Unpaid" | "Partially Paid" | "Fully Paid" = "Unpaid";
          let isPartiallyPaid = false;
          let isDisbursed = false;

          if (row.requestType !== "FROM_STOCK" && row.amountPaid > 0) {
            payments.push({
              id: `pay_${Date.now()}_${i + j}`,
              amount: row.amountPaid,
              date: row.date,
              method: "Bank Transfer",
              currency: currency || "NGN",
              exchangeRate: 1,
            });

            if (row.amountPaid >= row.totalCost && row.totalCost > 0) {
              paymentStatus = "Fully Paid";
              isDisbursed = true;
            } else {
              paymentStatus = "Partially Paid";
              isPartiallyPaid = true;
              isDisbursed = true;
            }
          }

          // Association flags
          const isForStock = row.requestType === "FOR_STOCK";
          const isFromStock = row.requestType === "FROM_STOCK";

          const requesterId = row.matchedRequestForUser?.id || loggedInUser.id;
          const requesterName = row.matchedRequestForUser?.name || row.requestFor || "Staff";

          const creatorId = row.matchedCreatedByUser?.id || loggedInUser.id;
          const creatorName = row.matchedCreatedByUser?.name || row.createdBy || loggedInUser.name;

          const assignedToIds = row.matchedAssignedToUser?.id
            ? [row.matchedAssignedToUser.id]
            : [];

          const newRequestPayload: Partial<Request> = sanitizeFirestoreData({
            purchaseOrderNumber: poNumber,
            description: row.description,
            requestAssociation: row.requestType,
            date: row.date,
            businessId: loggedInUser.businessId,
            status: isApproved ? "Approved" : "Pending",
            paymentStatus,
            payments,
            totalCost: row.totalCost,
            items: row.parsedItems,
            requestedById: requesterId,
            requesterName,
            createdBy: creatorId,
            createdByName: creatorName,
            assignedToIds,
            approvedById: approverId || undefined,
            approvals,
            isPurchaseForStock: isForStock,
            isStockRequisition: isFromStock,
            isMovedToInventory: false,
            isMovedFromStock: false,
            isPartiallyPaid,
            isDisbursed,
            currency: currency || "NGN",
            exchangeRate: 1,
          });

          batch.set(newDocRef, newRequestPayload);

          // Track optimistic mock for sequential PO calculation in next iterations
          existingReqsAccumulator.push({
            id: newDocRef.id,
            purchaseOrderNumber: poNumber,
            date: row.date,
          } as Request);
        }

        await batch.commit();
        totalImported += slice.length;
        setImportProgress(Math.round((totalImported / validRows.length) * 100));
      }

      toast({
        title: "Requisitions Imported Successfully!",
        description: `Created ${totalImported} purchase order/requisition records in your business database.`,
      });

      handleClose();
    } catch (error: any) {
      console.error("Requisition import error:", error);
      toast({
        title: "Import Error",
        description: error.message || "Failed to import requisitions.",
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  };

  // Perform CSV Export of the exact 10 columns
  const handleExecuteExport = () => {
    setIsExporting(true);
    try {
      let targetList: Request[] = [];
      if (exportScope === "selected" && selectedRequests.length > 0) {
        targetList = selectedRequests;
      } else if (exportScope === "filtered" && filteredRequests.length > 0) {
        targetList = filteredRequests;
      } else {
        targetList = requests || [];
      }

      if (targetList.length === 0) {
        toast({
          title: "No Records to Export",
          description: "There are no requisitions matching your chosen export scope.",
          variant: "destructive",
        });
        setIsExporting(false);
        return;
      }

      const rowsToExport = targetList.map((req) => {
        // Date
        const dateStr = req.date ? format(new Date(req.date), "yyyy-MM-dd") : "-";

        // Request Type
        let typeStr = "General Expense";
        if (req.requestAssociation === "FOR_STOCK" || req.isPurchaseForStock) {
          typeStr = "For Stock";
        } else if (req.requestAssociation === "FROM_STOCK" || req.isStockRequisition || req.jobOrderId === "FROM_STOCK") {
          typeStr = "From Stock";
        }

        // Items String
        const itemsStr = (req.items || [])
          .map(it => {
            const qty = it.quantity || 1;
            const price = it.price ? ` @ ${it.price}` : "";
            return `${it.name || "Item"} x ${qty}${price}`;
          })
          .join(", ") || "-";

        // Clean Description
        const cleanDesc = (req.description || "-")
          .replace(/\[.*?\]/g, "")
          .replace(/\(.*?\)/g, "")
          .trim();

        // Request For
        const requester = users.find(u => u.id === req.requestedById);
        const requestForName = requester?.name || req.requesterName || (req as any).requestFor || "-";

        // Created By
        const creator = users.find(u => u.id === req.createdBy);
        const createdByName = creator?.name || (req as any).createdByName || "-";

        // Assigned To
        const assignedIds = req.assignedToIds || [];
        const assignedNames = assignedIds
          .map(id => users.find(u => u.id === id)?.name)
          .filter(Boolean)
          .join(", ") || "-";

        // Approved By
        const approver = users.find(u => u.id === req.approvedById);
        const approvedByName = approver?.name || (req.approvals?.[0]?.userName) || (req.status === "Approved" ? "Authorized" : "-");

        // Financials
        const totalCost = req.totalCost || 0;
        const amountPaid = (req.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

        return {
          "Date": dateStr,
          "Request Type": typeStr,
          "Stock In / Out Items": itemsStr,
          "Description": cleanDesc,
          "Request For": requestForName,
          "Created By": createdByName,
          "Assigned To": assignedNames,
          "Approved By": approvedByName,
          "Total Cost": totalCost,
          "Amount Paid": amountPaid,
        };
      });

      const csv = Papa.unparse(rowsToExport);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `requisitions_export_${exportScope}_${format(new Date(), "yyyy-MM-dd_HHmm")}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "Export Generated!",
        description: `Exported ${rowsToExport.length} requisition(s) with all 10 key fields to CSV.`,
      });
      handleClose();
    } catch (err: any) {
      console.error("Export error:", err);
      toast({
        title: "Export Failed",
        description: err.message || "Failed to generate CSV export.",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const totalCostSum = useMemo(() => {
    return parsedRows.reduce((acc, r) => acc + (r.isValid ? r.totalCost : 0), 0);
  }, [parsedRows]);

  const totalPaidSum = useMemo(() => {
    return parsedRows.reduce((acc, r) => acc + (r.isValid ? r.amountPaid : 0), 0);
  }, [parsedRows]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="max-w-4xl sm:max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b bg-muted/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2">
                  Import & Export Requisitions
                  <Badge variant="outline" className="border-amber-500/40 text-amber-700 bg-amber-50/50 dark:bg-amber-950/20 text-[10px]">
                    Owner & Accountant Desk
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Quick bulk import and export of purchase orders and stock requisitions with complete 10-column tracking.
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={downloadRequisitionTemplate}
              className="gap-1.5 text-xs h-8 border-primary/30 text-primary hover:bg-primary/5"
              title="Download standard 10-column CSV template"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Template</span>
            </Button>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="pt-4">
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "import" | "export")} className="w-full">
              <TabsList className="grid w-full grid-cols-2 h-9 p-1 bg-muted/60">
                <TabsTrigger value="import" className="text-xs font-semibold gap-1.5">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Quick Requisition Import</span>
                </TabsTrigger>
                <TabsTrigger value="export" className="text-xs font-semibold gap-1.5">
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Export Requisitions (10 Columns)</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </DialogHeader>

        {/* Tab 1: IMPORT */}
        {activeTab === "import" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Step 1: Upload or Template Area */}
            {parsedRows.length === 0 ? (
              <div className="space-y-4">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 bg-muted/10 hover:bg-muted/20 rounded-2xl p-8 text-center cursor-pointer transition flex flex-col items-center justify-center gap-3 group"
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".csv"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <div className="p-4 rounded-full bg-primary/10 text-primary group-hover:scale-105 transition-transform">
                    {isProcessingFile ? (
                      <Loader2 className="h-8 w-8 animate-spin" />
                    ) : (
                      <Upload className="h-8 w-8" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-base text-foreground">
                      {isProcessingFile ? "Reading & Validating CSV..." : "Choose or Drag & Drop Requisitions CSV File"}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                      Supports comma-separated files containing the 10 key fields (Date, Request Type, Items, Description, Request For, Created By, Assigned To, Approved By, Total Cost, Amount Paid).
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" className="mt-2 text-xs">
                    Browse File
                  </Button>
                </div>

                {/* Helpful Instruction Box */}
                <div className="rounded-xl border border-blue-200/60 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-300">
                    <Info className="h-4 w-4 text-blue-600 shrink-0" />
                    <span>How Quick Requisition Import Works:</span>
                  </div>
                  <ul className="text-xs text-blue-800/90 dark:text-blue-300/80 space-y-1 list-disc list-inside">
                    <li><strong>Auto-PO Numbers:</strong> Every imported request is sequentially numbered (<code className="bg-blue-100 dark:bg-blue-900/60 px-1 rounded">PO-2026-XXX</code>) without clashing with existing numbers.</li>
                    <li><strong>User Resolution:</strong> Names in <em>Request For</em>, <em>Created By</em>, <em>Assigned To</em>, and <em>Approved By</em> are automatically matched to your business staff list.</li>
                    <li><strong>Approval & Payment Automation:</strong> If an <em>Approved By</em> name is included, the request imports as <strong>Approved</strong>. If <em>Amount Paid</em> equals Total Cost, it registers as <strong>Fully Paid</strong> in your accounting records.</li>
                    <li><strong>Items Breakdown:</strong> Items can be listed like <code className="bg-blue-100 dark:bg-blue-900/60 px-1 rounded">Mask x 10 @ 500, Boots x 2 @ 15000</code> or single descriptions.</li>
                  </ul>
                </div>
              </div>
            ) : (
              /* Step 2: Preview & Validation Table */
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-muted/40 rounded-xl border">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold flex items-center gap-2">
                        <span>{parsedRows.length} Requisitions Ready</span>
                        <Badge variant="secondary" className="text-xs">
                          {parsedRows.filter(r => r.isValid).length} Valid
                        </Badge>
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Total Sum: <strong className="text-foreground">{getCurrencySymbol(currency)} {totalCostSum.toLocaleString()}</strong> | Disbursed Sum: <strong className="text-foreground">{getCurrencySymbol(currency)} {totalPaidSum.toLocaleString()}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setParsedRows([])}
                      disabled={isImporting}
                      className="text-xs h-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Clear & Re-upload
                    </Button>
                  </div>
                </div>

                {/* Progress bar when saving */}
                {isImporting && (
                  <div className="space-y-1.5 p-3 rounded-lg border bg-muted/20">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Importing requisitions to database...</span>
                      <span>{importProgress}%</span>
                    </div>
                    <Progress value={importProgress} className="h-2" />
                  </div>
                )}

                {/* Rows Table */}
                <div className="rounded-xl border overflow-hidden">
                  <ScrollArea className="h-[360px]">
                    <Table>
                      <TableHeader className="bg-muted/50 sticky top-0 z-10 shadow-xs">
                        <TableRow>
                          <TableHead className="w-12 text-center">#</TableHead>
                          <TableHead className="w-24">Date</TableHead>
                          <TableHead className="w-28">Type</TableHead>
                          <TableHead>Description & Items</TableHead>
                          <TableHead>For / Staff</TableHead>
                          <TableHead>Approved By</TableHead>
                          <TableHead className="text-right">Total Cost</TableHead>
                          <TableHead className="text-right">Amount Paid</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsedRows.map((row, idx) => (
                          <TableRow key={idx} className={!row.isValid ? "bg-rose-50/40 dark:bg-rose-950/20" : ""}>
                            <TableCell className="text-center font-mono text-xs text-muted-foreground">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {row.date ? format(new Date(row.date), "dd MMM yyyy") : "-"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-semibold ${
                                  row.requestType === "FOR_STOCK"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                                    : row.requestType === "FROM_STOCK"
                                    ? "bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40"
                                    : "bg-muted text-foreground border-border"
                                }`}
                              >
                                {row.requestType === "FOR_STOCK" ? "For Stock" : row.requestType === "FROM_STOCK" ? "From Stock" : "General Expense"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="text-xs font-semibold text-foreground line-clamp-1">
                                {row.description}
                              </div>
                              {row.parsedItems && row.parsedItems.length > 0 && (
                                <div className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                                  {row.parsedItems.map(it => `${it.name} (x${it.quantity})`).join(", ")}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              <span className="font-medium text-foreground">{row.requestFor}</span>
                              {row.matchedRequestForUser ? (
                                <span className="block text-[10px] text-emerald-600 dark:text-emerald-400">✓ Linked User</span>
                              ) : (
                                <span className="block text-[10px] text-muted-foreground italic">Custom Name</span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {row.approvedBy ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium text-[11px]">
                                  <Check className="h-3 w-3" /> {row.approvedBy}
                                </span>
                              ) : (
                                <Badge variant="outline" className="text-[10px] text-amber-700 border-amber-300 bg-amber-50/50">
                                  Pending
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs font-bold font-mono">
                              {row.requestType === "FROM_STOCK" ? (
                                <span className="text-muted-foreground">-</span>
                              ) : (
                                `${getCurrencySymbol(currency)} ${row.totalCost.toLocaleString()}`
                              )}
                            </TableCell>
                            <TableCell className="text-right text-xs font-bold font-mono">
                              {row.requestType === "FROM_STOCK" ? (
                                <span className="text-muted-foreground">-</span>
                              ) : row.amountPaid > 0 ? (
                                <span className={row.amountPaid >= row.totalCost ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600"}>
                                  {getCurrencySymbol(currency)} {row.amountPaid.toLocaleString()}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">₦0</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: EXPORT */}
        {activeTab === "export" && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-xl border bg-muted/20 p-5 space-y-4">
              <div>
                <h3 className="font-bold text-sm text-foreground">Select Export Scope</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Export complete purchase orders and store requisitions matching the exact 10 standard columns.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div
                  onClick={() => setExportScope("filtered")}
                  className={`p-4 rounded-xl border cursor-pointer transition text-left space-y-1.5 ${
                    exportScope === "filtered"
                      ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Filtered Table View</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {filteredRequests.length} Records
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Exports records matching your current date filter, search query, or tab.
                  </p>
                </div>

                <div
                  onClick={() => setExportScope("selected")}
                  className={`p-4 rounded-xl border cursor-pointer transition text-left space-y-1.5 ${
                    exportScope === "selected"
                      ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                      : "border-border hover:bg-muted/40"
                  } ${selectedRequests.length === 0 ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Selected Rows</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {selectedRequests.length} Selected
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Exports only the specific requisitions you ticked on the table checkboxes.
                  </p>
                </div>

                <div
                  onClick={() => setExportScope("all")}
                  className={`p-4 rounded-xl border cursor-pointer transition text-left space-y-1.5 ${
                    exportScope === "all"
                      ? "border-primary bg-primary/5 ring-1 ring-primary/40"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">All Database Records</span>
                    <Badge variant="secondary" className="text-[10px]">
                      {(requests || []).length} Records
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Complete company-wide historical export of all requisitions ever created.
                  </p>
                </div>
              </div>

              {/* Columns Included Overview */}
              <div className="pt-2">
                <Label className="text-xs font-bold text-muted-foreground mb-2 block">
                  10 Standard Columns Included in Export CSV:
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {REQUISITION_IMPORT_HEADERS.map((header) => (
                    <Badge key={header} variant="outline" className="text-[10px] bg-background">
                      {header}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="p-4 border-t bg-muted/20 flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={handleClose} disabled={isImporting}>
            Cancel
          </Button>

          {activeTab === "import" ? (
            <div className="flex items-center gap-2">
              {parsedRows.length > 0 && (
                <Button
                  size="sm"
                  onClick={handleExecuteImport}
                  disabled={isImporting || parsedRows.filter(r => r.isValid).length === 0}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-xs"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Importing ({parsedRows.filter(r => r.isValid).length})...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Confirm & Import {parsedRows.filter(r => r.isValid).length} Requisitions</span>
                    </>
                  )}
                </Button>
              )}
            </div>
          ) : (
            <Button
              size="sm"
              onClick={handleExecuteExport}
              disabled={isExporting}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold gap-1.5 shadow-xs"
            >
              {isExporting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generating CSV...</span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  <span>Download Requisitions CSV</span>
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
