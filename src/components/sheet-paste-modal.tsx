"use client";

import React, { useState, useEffect, useRef } from "react";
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
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export type SheetRow = {
  id: string;
  sn: string;
  description: string;
  unitPrice: number | string;
};

export type SheetItemResult = {
  sn: string;
  description: string;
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
    unitPrice?: number;
    price?: number;
    quantity?: number;
  }[];
  currency?: string;
  title?: string;
  description?: string;
}

const createBlankRow = (sn: number): SheetRow => ({
  id: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${sn}`,
  sn: String(sn),
  description: "",
  unitPrice: "",
});

export function parsePastedSpreadsheetText(rawText: string, startSn: number = 1): SheetRow[] {
  if (!rawText || !rawText.trim()) return [];

  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: SheetRow[] = [];

  lines.forEach((line, index) => {
    // Skip header line if user copied Excel table with headers
    const lower = line.toLowerCase();
    if (
      index === 0 &&
      (lower.includes("description") ||
        lower.includes("unit price") ||
        lower.includes("item") ||
        lower.includes("s/n") ||
        lower.includes("serial"))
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
    let unitPrice = 0;

    if (parts.length >= 3) {
      // Column 1: SN, Column 2: Description, Column 3: Unit Price
      sn = parts[0] || String(startSn + rows.length);
      description = parts[1] || "";
      const rawPrice = parts[2].replace(/[^0-9.-]+/g, "");
      unitPrice = parseFloat(rawPrice) || 0;
    } else if (parts.length === 2) {
      // 2 Columns: check if Column 1 is SN or Description
      const firstIsNumeric = /^\d+$/.test(parts[0]);
      const secondIsPrice = /^[₦$€£\s]*[0-9,.]+[₦$€£\s]*$/.test(parts[1]);

      if (firstIsNumeric && !secondIsPrice) {
        sn = parts[0];
        description = parts[1];
        unitPrice = 0;
      } else {
        sn = String(startSn + rows.length);
        description = parts[0];
        const rawPrice = parts[1].replace(/[^0-9.-]+/g, "");
        unitPrice = parseFloat(rawPrice) || 0;
      }
    } else {
      // 1 Column: Description
      sn = String(startSn + rows.length);
      description = parts[0];
      unitPrice = 0;
    }

    if (description || unitPrice > 0) {
      rows.push({
        id: `pasted_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${rows.length}`,
        sn: sn || String(startSn + rows.length),
        description,
        unitPrice: isNaN(unitPrice) ? 0 : unitPrice,
      });
    }
  });

  return rows;
}

export function SheetPasteModal({
  isOpen,
  onClose,
  onSave,
  existingItems = [],
  currency = "NGN",
  title = "Sheet Items Editor (Spreadsheet Option)",
  description = "Paste multiple line items directly from Excel or Google Sheets (SN, Description, Unit Price), or enter them row by row.",
}: SheetPasteModalProps) {
  const { toast } = useToast();
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [showRawPasteBox, setShowRawPasteBox] = useState(false);
  const [rawText, setRawText] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);

  // Sync existing items when modal opens
  useEffect(() => {
    if (isOpen) {
      if (existingItems && existingItems.length > 0) {
        const initialRows: SheetRow[] = existingItems.map((item, idx) => ({
          id: `existing_${idx}_${Date.now()}`,
          sn: item.sn || item.serialNumber || String(idx + 1),
          description: item.description || item.name || "",
          unitPrice: typeof item.unitPrice === "number" ? item.unitPrice : typeof item.price === "number" ? item.price : "",
        }));
        setRows(initialRows);
      } else {
        // Start with 5 clean rows
        setRows([
          createBlankRow(1),
          createBlankRow(2),
          createBlankRow(3),
          createBlankRow(4),
          createBlankRow(5),
        ]);
      }
      setShowRawPasteBox(false);
      setRawText("");
    }
  }, [isOpen, existingItems]);

  const handleRowChange = (id: string, field: keyof SheetRow, value: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const handleAddRow = () => {
    const nextSn = rows.length + 1;
    setRows((prev) => [...prev, createBlankRow(nextSn)]);
  };

  const handleDeleteRow = (id: string) => {
    setRows((prev) => {
      const filtered = prev.filter((r) => r.id !== id);
      // Re-number empty or auto SNs if desirable, or preserve
      return filtered.length > 0 ? filtered : [createBlankRow(1)];
    });
  };

  const handleClearAll = () => {
    setRows([
      createBlankRow(1),
      createBlankRow(2),
      createBlankRow(3),
      createBlankRow(4),
      createBlankRow(5),
    ]);
    toast({ title: "Sheet Cleared", description: "All rows have been reset." });
  };

  // Append new parsed rows below the existing populated rows
  const appendRows = (newRows: SheetRow[]) => {
    if (newRows.length === 0) {
      toast({
        title: "No Items Found",
        description: "Clipboard does not contain recognizable line item rows.",
        variant: "destructive",
      });
      return;
    }

    setRows((prev) => {
      // Remove trailing completely blank rows
      const nonEmpty = prev.filter((r) => r.description.trim() || Number(r.unitPrice) > 0);
      return [...nonEmpty, ...newRows];
    });

    toast({
      title: "Rows Pasted Successfully!",
      description: `Added ${newRows.length} item(s) to the sheet below existing rows.`,
    });
  };

  // Global paste handler when modal is open
  const handleContainerPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    // If the user is typing in the raw textarea or an input cell, standard behavior applies
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA") return;

    const pasted = e.clipboardData.getData("text");
    if (pasted && (pasted.includes("\n") || pasted.includes("\t"))) {
      e.preventDefault();
      const nextSn = rows.filter((r) => r.description.trim() || Number(r.unitPrice) > 0).length + 1;
      const parsed = parsePastedSpreadsheetText(pasted, nextSn);
      appendRows(parsed);
    }
  };

  // "Paste from Clipboard" button handler
  const handleReadClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        setShowRawPasteBox(true);
        toast({
          title: "Clipboard Access Required",
          description: "Paste your spreadsheet rows into the text area below.",
        });
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setShowRawPasteBox(true);
        toast({
          title: "Clipboard is Empty",
          description: "Copy cells from Excel or Google Sheets first, then click paste.",
        });
        return;
      }
      const nextSn = rows.filter((r) => r.description.trim() || Number(r.unitPrice) > 0).length + 1;
      const parsed = parsePastedSpreadsheetText(text, nextSn);
      appendRows(parsed);
    } catch {
      // If permission is denied by browser, open the raw paste box fallback
      setShowRawPasteBox(true);
      toast({
        title: "Direct Paste Box Opened",
        description: "Press Ctrl+V to paste your spreadsheet cells into the box below.",
      });
    }
  };

  const handleApplyRawText = () => {
    if (!rawText.trim()) return;
    const nextSn = rows.filter((r) => r.description.trim() || Number(r.unitPrice) > 0).length + 1;
    const parsed = parsePastedSpreadsheetText(rawText, nextSn);
    appendRows(parsed);
    setRawText("");
    setShowRawPasteBox(false);
  };

  // Save items and close
  const handleSave = () => {
    const validItems: SheetItemResult[] = rows
      .filter((r) => r.description.trim() || Number(r.unitPrice) > 0)
      .map((r, idx) => ({
        sn: r.sn.trim() || String(idx + 1),
        description: r.description.trim() || `Item ${idx + 1}`,
        unitPrice: typeof r.unitPrice === "number" ? r.unitPrice : parseFloat(String(r.unitPrice).replace(/[^0-9.-]+/g, "")) || 0,
      }));

    if (validItems.length === 0) {
      toast({
        title: "Empty Sheet",
        description: "Please enter or paste at least one item description.",
        variant: "destructive",
      });
      return;
    }

    onSave(validItems);
    onClose();
  };

  const totalCalculated = rows.reduce((acc, r) => {
    const p = typeof r.unitPrice === "number" ? r.unitPrice : parseFloat(String(r.unitPrice).replace(/[^0-9.-]+/g, "")) || 0;
    return acc + (p > 0 ? p : 0);
  }, 0);

  const populatedCount = rows.filter((r) => r.description.trim() || Number(r.unitPrice) > 0).length;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-4xl max-h-[92vh] flex flex-col p-4 sm:p-6"
        onPaste={handleContainerPaste}
      >
        <DialogHeader className="pb-2 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-lg flex items-center gap-2">
                  <span>{title}</span>
                  <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300">
                    Excel Paste
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {description}
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-1.5 self-end sm:self-auto">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleReadClipboard}
                className="h-8 text-xs font-semibold bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 gap-1.5"
                title="Paste cells copied from Excel, Google Sheets, or CSV"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-emerald-600" />
                <span>Paste from Clipboard</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setShowRawPasteBox((prev) => !prev)}
                className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
                title="Open raw text paste box"
              >
                <span>Raw Text</span>
                {showRawPasteBox ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Collapsible Direct Paste Textarea */}
        {showRawPasteBox && (
          <div className="p-3 bg-muted/40 rounded-lg border border-dashed border-emerald-300 dark:border-emerald-800 space-y-2 mt-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                Direct Clipboard Paste Box:
              </span>
              <span className="text-muted-foreground text-[11px]">
                Copy columns from Excel (SN, Description, Unit Price) and press Ctrl+V here
              </span>
            </div>
            <Textarea
              rows={3}
              placeholder="Paste Excel or Google Sheet rows here (Tab or Comma separated)..."
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="text-xs font-mono bg-background"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => {
                  setRawText("");
                  setShowRawPasteBox(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
                onClick={handleApplyRawText}
                disabled={!rawText.trim()}
              >
                <Check className="h-3.5 w-3.5" />
                <span>Parse & Append Rows</span>
              </Button>
            </div>
          </div>
        )}

        {/* Spreadsheet Sheet Grid */}
        <div className="flex-1 overflow-hidden flex flex-col mt-2 border rounded-lg bg-card">
          <div className="p-2.5 bg-muted/50 border-b flex flex-wrap justify-between items-center text-xs gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Sheet Grid (3 Columns)</span>
              <Badge variant="secondary" className="text-[10px] font-mono">
                {populatedCount} Populated / {rows.length} Rows
              </Badge>
              <span className="hidden md:inline text-[11px] text-muted-foreground italic">
                (Click any cell to edit or press Ctrl+V to paste)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddRow}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>Add Row</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleClearAll}
                className="h-7 text-xs text-muted-foreground hover:text-destructive gap-1 px-2"
                title="Clear all rows"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </Button>
            </div>
          </div>

          <ScrollArea className="flex-1 max-h-[50vh] overflow-y-auto" ref={tableRef}>
            <Table className="w-full text-xs">
              <TableHeader className="bg-muted/30 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-16 text-center font-bold">1. SN</TableHead>
                  <TableHead className="min-w-[280px] font-bold">2. Item Description</TableHead>
                  <TableHead className="w-40 text-right font-bold">3. Unit Price ({currency})</TableHead>
                  <TableHead className="w-12 text-center"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, index) => (
                  <TableRow key={row.id} className="hover:bg-muted/20">
                    <TableCell className="p-1.5 text-center">
                      <Input
                        type="text"
                        value={row.sn}
                        onChange={(e) => handleRowChange(row.id, "sn", e.target.value)}
                        className="h-8 text-xs text-center font-mono font-medium p-1 bg-background"
                        placeholder={String(index + 1)}
                      />
                    </TableCell>
                    <TableCell className="p-1.5">
                      <Input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleRowChange(row.id, "description", e.target.value)}
                        className="h-8 text-xs p-2 bg-background"
                        placeholder="Enter equipment or item description..."
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && index === rows.length - 1) {
                            e.preventDefault();
                            handleAddRow();
                          }
                        }}
                      />
                    </TableCell>
                    <TableCell className="p-1.5 text-right">
                      <Input
                        type="number"
                        step="any"
                        value={row.unitPrice}
                        onChange={(e) => handleRowChange(row.id, "unitPrice", e.target.value)}
                        className="h-8 text-xs text-right font-mono font-semibold p-2 bg-background"
                        placeholder="0.00"
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && index === rows.length - 1) {
                            e.preventDefault();
                            handleAddRow();
                          }
                        }}
                      />
                    </TableCell>
                    <TableCell className="p-1.5 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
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
          </ScrollArea>

          {/* Quick Tip Bar */}
          <div className="p-2 border-t bg-muted/20 flex flex-wrap items-center justify-between text-[11px] text-muted-foreground gap-2">
            <span className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-blue-500" />
              Tip: You can highlight 3 columns in Excel (SN, Description, Unit Price), copy them, and press Ctrl+V anywhere in this modal.
            </span>
            <div className="flex items-center gap-3 font-medium">
              <span>Items: <strong className="text-foreground">{populatedCount}</strong></span>
              <span>
                Total: <strong className="text-foreground font-mono">{currency} {totalCalculated.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="mt-4 pt-3 border-t flex flex-row items-center justify-between sm:justify-between w-full">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
            >
              <Check className="h-4 w-4" />
              <span>Save & Apply to Form ({populatedCount})</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
