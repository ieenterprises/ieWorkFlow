"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  FileSpreadsheet,
  ClipboardPaste,
  Plus,
  Trash2,
  Check,
  RotateCcw,
  Sparkles,
  Info,
  Hash,
  Copy,
} from "lucide-react";

export type SheetRow = {
  id: string;
  sn: string;
  description: string;
  quantity: number | string;
  unitPrice: number | string;
};

export type SheetItemResult = {
  sn: string;
  description: string;
  quantity: number;
  unitPrice: number;
};

interface SheetPasteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (items: SheetItemResult[]) => void;
  existingItems?: {
    sn?: string;
    serialNumber?: string;
    description?: string;
    name?: string;
    quantity?: number;
    unitPrice?: number;
    price?: number;
  }[];
  currency?: string;
  title?: string;
  description?: string;
}

const createEmptyRow = (snValue: string = ""): SheetRow => ({
  id: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${Math.random().toString(36).substring(2, 5)}`,
  sn: snValue,
  description: "",
  quantity: "",
  unitPrice: "",
});

const createInitialBlankRows = (count: number = 8): SheetRow[] => {
  return Array.from({ length: count }, () => createEmptyRow(""));
};

/**
 * Clean numeric string by removing currency symbols (₦, $, €, £), spaces, and commas
 */
function cleanNumeric(val: string): number {
  if (!val) return 0;
  const cleaned = val.replace(/[^0-9.-]+/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

/**
 * Parse text copied from Excel / Google Sheets (Tab-separated or Comma-separated)
 * Supports 4 columns: SN, Item Description, Quantity, Unit Price
 * Also intelligently handles 3 columns (Description, Quantity, Unit Price) or other variants.
 */
export function parseSpreadsheetData(rawText: string): SheetRow[] {
  if (!rawText || !rawText.trim()) return [];

  const rawLines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsedRows: SheetRow[] = [];

  rawLines.forEach((line, lineIdx) => {
    // Detect and skip header row if user copied headers from Excel
    const lower = line.toLowerCase();
    if (
      lineIdx === 0 &&
      (lower.includes("description") ||
        lower.includes("unit price") ||
        lower.includes("quantity") ||
        lower.includes("qty") ||
        lower.includes("s/n") ||
        lower.includes("item"))
    ) {
      return;
    }

    let parts: string[] = [];
    if (line.includes("\t")) {
      parts = line.split("\t");
    } else if (line.includes(",")) {
      parts = line.split(",");
    } else {
      parts = [line];
    }

    parts = parts.map((p) => p.trim().replace(/^["']|["']$/g, ""));
    if (parts.every((p) => !p)) return;

    let sn = "";
    let description = "";
    let quantity: number = 1;
    let unitPrice: number = 0;

    if (parts.length >= 4) {
      // 4 Columns: [0] SN, [1] Description, [2] Quantity, [3] Unit Price
      sn = parts[0];
      description = parts[1];
      const q = cleanNumeric(parts[2]);
      quantity = q > 0 ? q : 1;
      unitPrice = cleanNumeric(parts[3]);
    } else if (parts.length === 3) {
      // 3 Columns: Could be [Description, Qty, Price] OR [SN, Description, Price]
      const col0IsNum = /^\d+$/.test(parts[0]);
      const col1IsNum = /^\d+$/.test(parts[1]);

      if (!col0IsNum) {
        // [Description, Quantity, Unit Price]
        sn = String(parsedRows.length + 1);
        description = parts[0];
        const q = cleanNumeric(parts[1]);
        quantity = q > 0 ? q : 1;
        unitPrice = cleanNumeric(parts[2]);
      } else if (col0IsNum && !col1IsNum) {
        // [SN, Description, Unit Price] -> Quantity defaults to 1
        sn = parts[0];
        description = parts[1];
        quantity = 1;
        unitPrice = cleanNumeric(parts[2]);
      } else {
        sn = parts[0];
        description = parts[1];
        quantity = cleanNumeric(parts[2]) || 1;
        unitPrice = 0;
      }
    } else if (parts.length === 2) {
      // 2 Columns: [Description, Unit Price] or [Description, Quantity]
      description = parts[0];
      const val = cleanNumeric(parts[1]);
      sn = String(parsedRows.length + 1);
      quantity = 1;
      unitPrice = val;
    } else {
      // 1 Column: [Description]
      description = parts[0];
      sn = String(parsedRows.length + 1);
      quantity = 1;
      unitPrice = 0;
    }

    if (description || unitPrice > 0 || quantity > 0) {
      parsedRows.push({
        id: `pasted_${Date.now()}_${lineIdx}_${Math.random().toString(36).substring(2, 6)}`,
        sn: sn || String(parsedRows.length + 1),
        description: description || "",
        quantity: quantity > 0 ? quantity : 1,
        unitPrice: unitPrice > 0 ? unitPrice : 0,
      });
    }
  });

  return parsedRows;
}

export function SheetPasteModal({
  isOpen,
  onClose,
  onSave,
  existingItems = [],
  currency = "NGN",
  title = "Spreadsheet Line Items (Sheet Option)",
  description = "Paste multiple line items directly from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row.",
}: SheetPasteModalProps) {
  const { toast } = useToast();
  // All columns and rows start completely empty as requested
  const [rows, setRows] = useState<SheetRow[]>(() => createInitialBlankRows(8));
  const [pasteBoxText, setPasteBoxText] = useState("");
  const [showDirectPasteBox, setShowDirectPasteBox] = useState(false);
  const pasteBoxRef = useRef<HTMLTextAreaElement>(null);

  // Load existing items from form on open, or provide blank rows if none
  useEffect(() => {
    if (isOpen) {
      if (existingItems && existingItems.length > 0) {
        const loadedRows: SheetRow[] = existingItems.map((item, idx) => ({
          id: `existing_${idx}_${Date.now()}`,
          sn: item.sn || item.serialNumber || String(idx + 1),
          description: item.description || item.name || "",
          quantity: typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1,
          unitPrice: typeof item.unitPrice === "number" ? item.unitPrice : typeof item.price === "number" ? item.price : 0,
        }));
        // Add 2 blank rows at the end for easy continuation / pasting more below
        loadedRows.push(createEmptyRow(""));
        loadedRows.push(createEmptyRow(""));
        setRows(loadedRows);
      } else {
        setRows(createInitialBlankRows(8));
      }
      setPasteBoxText("");
      setShowDirectPasteBox(false);
    }
  }, [isOpen, existingItems]);

  // Core handler to inject parsed rows into the sheet
  const applyParsedRows = useCallback(
    (newParsedRows: SheetRow[], mode: "replace" | "append" = "replace") => {
      if (newParsedRows.length === 0) {
        toast({
          title: "No Items Found",
          description: "Could not parse any items from the pasted text.",
          variant: "destructive",
        });
        return;
      }

      setRows((prev) => {
        // If mode is replace or if previous rows are all empty:
        const prevHasContent = prev.some((r) => r.description.trim() || r.unitPrice !== "" || r.quantity !== "");
        let combined: SheetRow[];

        if (mode === "append" && prevHasContent) {
          const filledPrev = prev.filter((r) => r.description.trim() || r.unitPrice !== "" || r.quantity !== "");
          combined = [...filledPrev, ...newParsedRows];
        } else {
          combined = [...newParsedRows];
        }

        // Add 2 blank rows at the end for easy continuation
        combined.push(createEmptyRow(""));
        combined.push(createEmptyRow(""));

        return combined;
      });

      toast({
        title: "Pasted Successfully!",
        description: `Loaded ${newParsedRows.length} item(s) from spreadsheet.`,
      });
    },
    [toast]
  );

  // Global window paste event listener during modal open
  useEffect(() => {
    if (!isOpen) return;

    const handleWindowPaste = (e: ClipboardEvent) => {
      // If user is pasting into the dedicated textarea, let textarea handle it
      const target = e.target as HTMLElement;
      if (target && target.id === "sheet-direct-paste-textarea") {
        return;
      }

      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const pastedText = clipboardData.getData("text/plain");
      if (!pastedText || !pastedText.trim()) return;

      // If it contains tabs, newlines, or multiple columns/lines, intercept and parse as spreadsheet
      const isMultiCell = pastedText.includes("\t") || pastedText.includes("\n") || pastedText.includes("\r");

      if (isMultiCell) {
        e.preventDefault();
        e.stopPropagation();

        const parsed = parseSpreadsheetData(pastedText);
        applyParsedRows(parsed, "replace");
      }
    };

    window.addEventListener("paste", handleWindowPaste, true);
    return () => {
      window.removeEventListener("paste", handleWindowPaste, true);
    };
  }, [isOpen, applyParsedRows]);

  // Button handler for "Paste from Clipboard"
  const handlePasteFromClipboardBtn = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          const parsed = parseSpreadsheetData(text);
          if (parsed.length > 0) {
            applyParsedRows(parsed, "replace");
            return;
          }
        }
      }
      // If clipboard API is blocked or returned empty, open direct paste box
      setShowDirectPasteBox(true);
      setTimeout(() => pasteBoxRef.current?.focus(), 100);
      toast({
        title: "Paste Box Opened",
        description: "Please press Ctrl+V inside the paste box below to paste your spreadsheet data.",
      });
    } catch {
      setShowDirectPasteBox(true);
      setTimeout(() => pasteBoxRef.current?.focus(), 100);
      toast({
        title: "Clipboard Access Restricted",
        description: "Please press Ctrl+V inside the paste box below to paste your data.",
      });
    }
  };

  // Handler for direct textarea paste
  const handleDirectPasteBoxChange = (text: string) => {
    setPasteBoxText(text);
    if (text && text.trim()) {
      const parsed = parseSpreadsheetData(text);
      if (parsed.length > 0) {
        applyParsedRows(parsed, "replace");
        setPasteBoxText("");
        setShowDirectPasteBox(false);
      }
    }
  };

  // Row field change
  const handleRowChange = (id: string, field: keyof SheetRow, value: any) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  // Add blank row
  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow("")]);
  };

  // Delete row
  const handleDeleteRow = (id: string) => {
    setRows((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length > 0 ? remaining : createInitialBlankRows(4);
    });
  };

  // Clear all rows back to empty
  const handleClearAll = () => {
    setRows(createInitialBlankRows(8));
    setPasteBoxText("");
    toast({
      title: "Sheet Cleared",
      description: "Rows are cleared. Click 'Save (Clear All from Form)' to remove all items from the form.",
    });
  };

  // Immediate clear and sync to form
  const handleClearAndSyncToForm = () => {
    setRows(createInitialBlankRows(8));
    setPasteBoxText("");
    onSave([]);
    onClose();
    toast({
      title: "All Items Removed",
      description: "All line items have been cleared from the form.",
    });
  };

  // Auto-number S/N sequentially
  const handleAutoNumberSn = () => {
    setRows((prev) => {
      let counter = 1;
      return prev.map((r) => {
        if (r.description.trim() || r.unitPrice !== "" || r.quantity !== "") {
          const updated = { ...r, sn: String(counter) };
          counter++;
          return updated;
        }
        return r;
      });
    });
    toast({ title: "S/N Numbered", description: "Serial numbers auto-assigned." });
  };

  // Optional: load existing items from parent form if user explicitly requests it
  const handleLoadExisting = () => {
    if (!existingItems || existingItems.length === 0) {
      toast({ title: "No Existing Items", description: "There are no existing items in the form." });
      return;
    }
    const mapped: SheetRow[] = existingItems.map((item, idx) => ({
      id: `existing_${idx}_${Date.now()}`,
      sn: item.sn || item.serialNumber || String(idx + 1),
      description: item.description || item.name || "",
      quantity: typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1,
      unitPrice: typeof item.unitPrice === "number" ? item.unitPrice : typeof item.price === "number" ? item.price : 0,
    }));
    mapped.push(createEmptyRow(""));
    setRows(mapped);
    toast({ title: "Loaded Existing Items", description: `Loaded ${existingItems.length} items from form.` });
  };

  // Count populated rows
  const populatedRows = rows.filter(
    (r) => r.description.trim() !== "" || Number(r.unitPrice) > 0 || Number(r.quantity) > 0
  );
  const populatedCount = populatedRows.length;

  const totalCalculated = populatedRows.reduce((sum, r) => {
    const q = Number(r.quantity) > 0 ? Number(r.quantity) : 1;
    const p = Number(r.unitPrice) || 0;
    return sum + q * p;
  }, 0);

  const totalQuantity = populatedRows.reduce((sum, r) => {
    const q = Number(r.quantity) > 0 ? Number(r.quantity) : 1;
    return sum + q;
  }, 0);

  // Save & Apply
  const handleSave = () => {
    const validItems: SheetItemResult[] = populatedRows.map((r, idx) => {
      const q = Number(r.quantity);
      return {
        sn: r.sn.trim() || String(idx + 1),
        description: r.description.trim(),
        quantity: q > 0 ? q : 1,
        unitPrice: Number(r.unitPrice) || 0,
      };
    });

    if (validItems.length === 0) {
      if (existingItems && existingItems.length > 0) {
        onSave([]);
        onClose();
        toast({
          title: "All Items Removed",
          description: "All line items have been cleared from the form.",
        });
        return;
      }
      toast({
        title: "No Line Items",
        description: "Please enter or paste at least one item description.",
        variant: "destructive",
      });
      return;
    }

    onSave(validItems);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-6xl w-[98vw] max-h-[94vh] flex flex-col p-4 sm:p-6"
        data-sheet-container="true"
      >
        <DialogHeader className="pb-2 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-bold text-emerald-800 dark:text-emerald-400">
                <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                <span>{title}</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {description}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 font-mono text-xs">
                4 Columns: SN | Item Description | Quantity | Unit Price
              </Badge>
            </div>
          </div>
        </DialogHeader>

        {/* Toolbar & Quick Paste Area */}
        <div className="space-y-3 pt-2">
          {/* Main Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/60 dark:bg-emerald-950/20 p-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-800/50">
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                size="sm"
                onClick={handlePasteFromClipboardBtn}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs gap-1.5 h-8 text-xs"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Paste from Clipboard (Ctrl+V)</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowDirectPasteBox(!showDirectPasteBox)}
                className="h-8 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:text-emerald-300"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{showDirectPasteBox ? "Hide Paste Box" : "Direct Paste Box"}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddRow}
                className="h-8 text-xs gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Row</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAutoNumberSn}
                className="h-8 text-xs gap-1 text-muted-foreground"
                title="Auto-number S/N column 1, 2, 3..."
              >
                <Hash className="h-3.5 w-3.5" />
                <span>Number S/N</span>
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {existingItems && existingItems.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleClearAndSyncToForm}
                  className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  title="Immediately remove all items from form"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  <span>Clear All from Form</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleClearAll}
                className="h-8 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                title="Clear all rows in the sheet"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                <span>Clear Sheet</span>
              </Button>
            </div>
          </div>

          {/* Collapsible / Direct Paste Box */}
          {showDirectPasteBox && (
            <div className="p-3 bg-muted/30 border-2 border-dashed border-emerald-400 rounded-lg space-y-2 animate-in fade-in">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <ClipboardPaste className="h-4 w-4" />
                  Excel / Google Sheets Direct Paste Box:
                </span>
                <span className="text-muted-foreground">Click below and press Ctrl+V</span>
              </div>
              <Textarea
                id="sheet-direct-paste-textarea"
                ref={pasteBoxRef}
                value={pasteBoxText}
                onChange={(e) => handleDirectPasteBoxChange(e.target.value)}
                placeholder="Click here and press Ctrl+V to paste your Excel rows directly. It will automatically populate the table below..."
                className="text-xs font-mono h-20 bg-background resize-none border-emerald-200"
              />
            </div>
          )}
        </div>

        {/* Spreadsheet Table Grid */}
        <div className="flex-1 min-h-[320px] border rounded-lg mt-3 overflow-hidden flex flex-col bg-background shadow-inner">
          <div
            className="flex-1 overflow-x-auto overflow-y-auto max-h-[52vh] min-h-[320px] select-text"
            style={{
              overflowX: "auto",
              overflowY: "auto",
              scrollbarWidth: "auto",
            }}
          >
            <Table className="min-w-[920px] w-full border-collapse">
              <TableHeader className="bg-muted sticky top-0 z-20 select-none shadow-xs">
                <TableRow className="border-b">
                  <TableHead className="w-16 min-w-[60px] text-center font-bold text-xs uppercase tracking-wider border-r bg-muted">
                    1. SN
                  </TableHead>
                  <TableHead className="min-w-[480px] font-bold text-xs uppercase tracking-wider border-r bg-muted">
                    2. Item Description
                  </TableHead>
                  <TableHead className="w-28 min-w-[100px] text-center font-bold text-xs uppercase tracking-wider border-r bg-muted">
                    3. Quantity
                  </TableHead>
                  <TableHead className="w-40 min-w-[150px] text-right font-bold text-xs uppercase tracking-wider border-r bg-muted">
                    4. Unit Price ({currency})
                  </TableHead>
                  <TableHead className="w-14 min-w-[50px] text-center font-bold text-xs bg-muted"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={row.id} className="hover:bg-muted/30 border-b transition-colors">
                    {/* Column 1: SN */}
                    <TableCell className="p-1 text-center border-r w-16 min-w-[60px]">
                      <Input
                        type="text"
                        value={row.sn}
                        onChange={(e) => handleRowChange(row.id, "sn", e.target.value)}
                        className="h-8 text-xs text-center font-mono font-medium p-1 bg-transparent border-0 focus-visible:ring-1 focus-visible:ring-emerald-500 rounded-none shadow-none"
                        placeholder={String(index + 1)}
                      />
                    </TableCell>

                    {/* Column 2: Item Description */}
                    <TableCell className="p-1 border-r min-w-[480px]">
                      <Input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleRowChange(row.id, "description", e.target.value)}
                        className="h-8 text-xs p-2 min-w-[460px] w-full bg-transparent border-0 focus-visible:ring-1 focus-visible:ring-emerald-500 rounded-none shadow-none"
                        placeholder="Type or paste item description..."
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && index === rows.length - 1) {
                            e.preventDefault();
                            handleAddRow();
                          }
                        }}
                      />
                    </TableCell>

                    {/* Column 3: Quantity */}
                    <TableCell className="p-1 text-center border-r w-28 min-w-[100px]">
                      <Input
                        type="number"
                        min="1"
                        step="any"
                        value={row.quantity}
                        onChange={(e) => handleRowChange(row.id, "quantity", e.target.value)}
                        className="h-8 text-xs text-center font-mono font-medium p-1 bg-transparent border-0 focus-visible:ring-1 focus-visible:ring-emerald-500 rounded-none shadow-none"
                        placeholder="1"
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && index === rows.length - 1) {
                            e.preventDefault();
                            handleAddRow();
                          }
                        }}
                      />
                    </TableCell>

                    {/* Column 4: Unit Price */}
                    <TableCell className="p-1 text-right border-r w-40 min-w-[150px]">
                      <Input
                        type="number"
                        step="any"
                        value={row.unitPrice}
                        onChange={(e) => handleRowChange(row.id, "unitPrice", e.target.value)}
                        className="h-8 text-xs text-right font-mono font-semibold p-2 bg-transparent border-0 focus-visible:ring-1 focus-visible:ring-emerald-500 rounded-none shadow-none"
                        placeholder="0.00"
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && index === rows.length - 1) {
                            e.preventDefault();
                            handleAddRow();
                          }
                        }}
                      />
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="p-1 text-center w-14 min-w-[50px]">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-full"
                        onClick={() => handleDeleteRow(row.id)}
                        title="Delete this row"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Quick Metrics & Tips Footer */}
          <div className="p-2.5 border-t bg-muted/20 flex flex-wrap items-center justify-between text-xs text-muted-foreground gap-2">
            <span className="flex items-center gap-1.5 text-[11px]">
              <Info className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
              <span>
                Copy from Excel / Google Sheets and press <strong>Ctrl+V</strong> anywhere to populate rows automatically.
              </span>
            </span>
            <div className="flex items-center gap-4 font-medium text-xs">
              <span>
                Rows: <strong className="text-foreground">{populatedCount}</strong>
              </span>
              <span>
                Total Units: <strong className="text-foreground font-mono">{totalQuantity}</strong>
              </span>
              <span>
                Subtotal:{" "}
                <strong className="text-emerald-700 dark:text-emerald-400 font-mono text-sm">
                  {currency} {totalCalculated.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-3 pt-3 border-t flex flex-row items-center justify-between sm:justify-between w-full">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              className={
                populatedCount === 0 && existingItems.length > 0
                  ? "bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
              }
            >
              <Check className="h-4 w-4" />
              <span>
                {populatedCount === 0 && existingItems.length > 0
                  ? "Save (Clear All from Form)"
                  : `Save & Apply to Form (${populatedCount})`}
              </span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
