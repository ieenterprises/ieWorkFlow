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
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  FileSpreadsheet,
  ClipboardPaste,
  Plus,
  Trash2,
  Check,
  RotateCcw,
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

type CellCoord = {
  row: number;
  col: number; // 0: SN, 1: Description, 2: Quantity, 3: Unit Price
};

type CellRange = {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number;
};

const COLUMNS = [
  { key: "sn" as const, label: "SN", letter: "A", width: "w-16 min-w-[60px]", align: "text-center" },
  { key: "description" as const, label: "Item Description", letter: "B", width: "min-w-[420px] flex-1", align: "text-left" },
  { key: "quantity" as const, label: "Quantity", letter: "C", width: "w-28 min-w-[90px]", align: "text-center" },
  { key: "unitPrice" as const, label: "Unit Price", letter: "D", width: "w-36 min-w-[130px]", align: "text-right" },
];

function cleanNumeric(val: any): number {
  if (val === undefined || val === null) return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  const cleaned = String(val)
    .replace(/[^\d.-]/g, "")
    .trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function createEmptyRow(snVal: string = ""): SheetRow {
  return {
    id: `row_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${Math.random().toString(36).substring(2, 5)}`,
    sn: snVal,
    description: "",
    quantity: 1,
    unitPrice: 0,
  };
}

function createInitialBlankRows(count: number = 8): SheetRow[] {
  return Array.from({ length: count }, (_, i) => createEmptyRow(String(i + 1)));
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      if (inQuotes && line[i + 1] === char) {
        current += char;
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseHtmlTable(html: string): string[][] | null {
  if (!html || !html.includes("<table")) return null;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const table = doc.querySelector("table");
    if (!table) return null;

    const rows: string[][] = [];
    const trElements = Array.from(table.querySelectorAll("tr"));

    for (const tr of trElements) {
      const cells = Array.from(tr.querySelectorAll("td, th")).map((cell) => {
        const clone = cell.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
        return (clone.textContent || "").trim();
      });
      if (cells.length > 0 && cells.some((c) => c !== "")) {
        rows.push(cells);
      }
    }

    return rows.length > 0 ? rows : null;
  } catch {
    return null;
  }
}

export function parsePlainTextGrid(text: string): string[][] {
  if (!text || !text.trim()) return [];

  const rawLines = text.split(/\r\n|\r|\n/);
  const grid: string[][] = [];

  for (const line of rawLines) {
    if (!line.trim()) continue;

    let cells: string[] = [];
    if (line.includes("\t")) {
      cells = line.split("\t");
    } else if (line.includes(",")) {
      cells = parseCsvLine(line);
    } else {
      cells = [line];
    }

    cells = cells.map((c) => c.trim().replace(/^["']|["']$/g, ""));
    if (cells.length > 0 && cells.some((c) => c !== "")) {
      grid.push(cells);
    }
  }

  return grid;
}

export function extractClipboardGrid(e?: any, rawText?: string): string[][] {
  const clipboardData =
    e?.clipboardData ||
    e?.nativeEvent?.clipboardData ||
    (typeof window !== "undefined" ? (window as any).clipboardData : null);

  if (clipboardData && typeof clipboardData.getData === "function") {
    try {
      const htmlData = clipboardData.getData("text/html");
      if (htmlData) {
        const htmlGrid = parseHtmlTable(htmlData);
        if (htmlGrid && htmlGrid.length > 0) {
          return htmlGrid;
        }
      }
    } catch {
      // fallback
    }

    try {
      const textData = clipboardData.getData("text/plain");
      if (textData && textData.trim()) {
        return parsePlainTextGrid(textData);
      }
    } catch {
      // fallback
    }
  }

  if (rawText && rawText.trim()) {
    const htmlGrid = parseHtmlTable(rawText);
    if (htmlGrid && htmlGrid.length > 0) return htmlGrid;
    return parsePlainTextGrid(rawText);
  }

  return [];
}

function isHeaderRow(row: string[]): boolean {
  if (!row || row.length === 0) return false;

  const headerKeywords = [
    "sn", "s/n", "no", "item", "description", "qty", "quantity",
    "price", "unit price", "rate", "amount", "total", "cost", "serial", "name", "equipment"
  ];

  let matchCount = 0;
  for (const cell of row) {
    const val = cell.toLowerCase().trim();
    if (
      headerKeywords.some(
        (kw) =>
          val === kw ||
          val === `${kw}.` ||
          val === `item ${kw}` ||
          val.startsWith(`${kw} `) ||
          val.endsWith(` ${kw}`)
      )
    ) {
      matchCount++;
    }
  }

  if (matchCount >= 2) return true;

  const hasDescriptionWord = row.some((c) => c.toLowerCase().includes("description") || c.toLowerCase().includes("equipment"));
  const hasPriceOrQtyWord = row.some((c) => c.toLowerCase().includes("price") || c.toLowerCase().includes("qty") || c.toLowerCase().includes("amount"));
  const hasPureNumbers = row.some((c) => /^\d+(\.\d+)?$/.test(c.trim()));

  if (hasDescriptionWord && hasPriceOrQtyWord && !hasPureNumbers) {
    return true;
  }

  return false;
}

export function parseSpreadsheetData(rawText: string): SheetRow[] {
  const grid = parsePlainTextGrid(rawText);
  if (grid.length === 0) return [];
  if (grid.length > 1 && isHeaderRow(grid[0])) {
    grid.shift();
  }

  const result: SheetRow[] = [];
  grid.forEach((row, lineIdx) => {
    let sn = "";
    let description = "";
    let quantity: number = 1;
    let unitPrice: number = 0;

    if (row.length >= 4) {
      sn = row[0];
      description = row[1];
      const q = cleanNumeric(row[2]);
      quantity = q > 0 ? q : 1;
      unitPrice = cleanNumeric(row[3]);
    } else if (row.length === 3) {
      const col0IsNum = /^\d+$/.test(row[0]);
      if (!col0IsNum) {
        sn = String(result.length + 1);
        description = row[0];
        const q = cleanNumeric(row[1]);
        quantity = q > 0 ? q : 1;
        unitPrice = cleanNumeric(row[2]);
      } else {
        sn = row[0];
        description = row[1];
        quantity = 1;
        unitPrice = cleanNumeric(row[2]);
      }
    } else if (row.length === 2) {
      description = row[0];
      sn = String(result.length + 1);
      quantity = 1;
      unitPrice = cleanNumeric(row[1]);
    } else if (row.length === 1) {
      description = row[0];
      sn = String(result.length + 1);
      quantity = 1;
      unitPrice = 0;
    }

    if (description || Number(unitPrice) > 0 || Number(quantity) > 0) {
      result.push({
        id: `row_${Date.now()}_${lineIdx}_${Math.random().toString(36).substring(2, 6)}`,
        sn: sn || String(result.length + 1),
        description: description || "",
        quantity: quantity > 0 ? quantity : 1,
        unitPrice: unitPrice >= 0 ? unitPrice : 0,
      });
    }
  });

  return result;
}

export function SheetPasteModal({
  isOpen,
  onClose,
  onSave,
  existingItems = [],
  currency = "NGN",
  title = "Sheet Items (Spreadsheet Option)",
  description = "Paste multiple cells directly from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or select and edit cells row by row.",
}: SheetPasteModalProps) {
  const { toast } = useToast();

  const [rows, setRows] = useState<SheetRow[]>(() => createInitialBlankRows(8));

  // Cell selection state: active cell & rectangular range
  const [activeCell, setActiveCell] = useState<CellCoord>({ row: 0, col: 0 });
  const [selectedRange, setSelectedRange] = useState<CellRange>({
    startRow: 0,
    startCol: 0,
    endRow: 0,
    endCol: 0,
  });

  // Cell editing state
  const [editingCell, setEditingCell] = useState<CellCoord | null>(null);
  const [editValue, setEditValue] = useState<string>("");

  // Mouse drag selection
  const [isMouseDown, setIsMouseDown] = useState(false);
  const mouseAnchorRef = useRef<CellCoord | null>(null);

  // Direct paste box
  const [showDirectPasteBox, setShowDirectPasteBox] = useState(false);
  const [directPasteText, setDirectPasteText] = useState("");
  const pasteBoxRef = useRef<HTMLTextAreaElement>(null);
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  // Load existing items or initialize rows
  useEffect(() => {
    if (!isOpen) return;

    if (existingItems && existingItems.length > 0) {
      const mapped: SheetRow[] = existingItems.map((item, idx) => ({
        id: `existing_${idx}_${Date.now()}`,
        sn: item.sn || item.serialNumber || String(idx + 1),
        description: item.description || item.name || "",
        quantity: typeof item.quantity === "number" && item.quantity > 0 ? item.quantity : 1,
        unitPrice:
          typeof item.unitPrice === "number"
            ? item.unitPrice
            : typeof item.price === "number"
            ? item.price
            : 0,
      }));
      while (mapped.length < 8) {
        mapped.push(createEmptyRow(String(mapped.length + 1)));
      }
      setRows(mapped);
    } else {
      setRows(createInitialBlankRows(8));
    }

    setActiveCell({ row: 0, col: 0 });
    setSelectedRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    setEditingCell(null);
    setEditValue("");
    setShowDirectPasteBox(false);
    setDirectPasteText("");
  }, [isOpen, existingItems]);

  // Focus editor input when editing starts
  useEffect(() => {
    if (editingCell && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingCell]);

  // Helper: check if a cell is within the selected rectangular range
  const isCellSelected = (r: number, c: number) => {
    const minR = Math.min(selectedRange.startRow, selectedRange.endRow);
    const maxR = Math.max(selectedRange.startRow, selectedRange.endRow);
    const minC = Math.min(selectedRange.startCol, selectedRange.endCol);
    const maxC = Math.max(selectedRange.startCol, selectedRange.endCol);
    return r >= minR && r <= maxR && c >= minC && c <= maxC;
  };

  const isCellActive = (r: number, c: number) => {
    return activeCell.row === r && activeCell.col === c;
  };

  // Commit editing cell
  const commitEdit = useCallback(() => {
    if (!editingCell) return;
    const { row, col } = editingCell;
    const key = COLUMNS[col].key;

    setRows((prev) => {
      const next = [...prev];
      if (row < next.length) {
        let val: any = editValue;
        if (key === "quantity") {
          const q = cleanNumeric(editValue);
          val = q > 0 ? q : 1;
        } else if (key === "unitPrice") {
          val = cleanNumeric(editValue);
        }
        next[row] = { ...next[row], [key]: val };
      }
      return next;
    });

    setEditingCell(null);
  }, [editingCell, editValue]);

  // Start editing a specific cell
  const startEditing = (r: number, c: number, initialChar?: string) => {
    const row = rows[r];
    if (!row) return;
    const key = COLUMNS[c].key;
    const currVal = String(row[key] ?? "");
    setEditingCell({ row: r, col: c });
    setEditValue(initialChar !== undefined ? initialChar : currVal);
  };

  // Cell selection on mouse down
  const handleCellMouseDown = (r: number, c: number, e: React.MouseEvent) => {
    if (editingCell) {
      commitEdit();
    }

    if (e.shiftKey) {
      // Expand selection range
      setSelectedRange({
        startRow: activeCell.row,
        startCol: activeCell.col,
        endRow: r,
        endCol: c,
      });
      return;
    }

    setIsMouseDown(true);
    mouseAnchorRef.current = { row: r, col: c };
    setActiveCell({ row: r, col: c });
    setSelectedRange({
      startRow: r,
      startCol: c,
      endRow: r,
      endCol: c,
    });

    // Keep grid container focused so keyboard events register
    gridContainerRef.current?.focus();
  };

  // Mouse drag selection across cells
  const handleCellMouseEnter = (r: number, c: number) => {
    if (!isMouseDown || !mouseAnchorRef.current) return;
    setSelectedRange({
      startRow: mouseAnchorRef.current.row,
      startCol: mouseAnchorRef.current.col,
      endRow: r,
      endCol: c,
    });
  };

  // Stop mouse drag
  useEffect(() => {
    const handleMouseUp = () => {
      setIsMouseDown(false);
      mouseAnchorRef.current = null;
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, []);

  // Row header click: select entire row
  const handleRowHeaderClick = (r: number) => {
    if (editingCell) commitEdit();
    setActiveCell({ row: r, col: 0 });
    setSelectedRange({
      startRow: r,
      startCol: 0,
      endRow: r,
      endCol: COLUMNS.length - 1,
    });
    gridContainerRef.current?.focus();
  };

  // Select all cells
  const handleSelectAll = () => {
    if (editingCell) commitEdit();
    setActiveCell({ row: 0, col: 0 });
    setSelectedRange({
      startRow: 0,
      startCol: 0,
      endRow: Math.max(0, rows.length - 1),
      endCol: COLUMNS.length - 1,
    });
    gridContainerRef.current?.focus();
  };

  // Multi-cell paste engine
  const pasteGridIntoSheet = useCallback(
    (grid: string[][], targetRowIndex: number, targetColIndex: number) => {
      if (!grid || grid.length === 0) return;

      // Remove header row if user copied headers
      if (grid.length > 1 && isHeaderRow(grid[0])) {
        grid.shift();
      }
      if (grid.length === 0) return;

      const numRowsPasted = grid.length;
      let actualStartCol = targetColIndex;
      const numCols = Math.max(...grid.map((r) => r.length));

      // Intelligent mapping if user starts at column 0 (SN):
      // If col 0 of pasted data is text (not a number) and pasted <= 3 columns, start at Col 1 (Description)
      if (actualStartCol === 0) {
        const firstCellIsNumber = /^\d+$/.test(grid[0]?.[0]?.trim() || "");
        if (!firstCellIsNumber && numCols <= 3) {
          actualStartCol = 1;
        }
      }
      if (actualStartCol === 0 && numCols === 2) {
        actualStartCol = 1;
      }

      setRows((prev) => {
        const newRows = [...prev];

        for (let r = 0; r < grid.length; r++) {
          const targetRow = targetRowIndex + r;
          const rowData = grid[r];

          while (targetRow >= newRows.length) {
            newRows.push(createEmptyRow(String(newRows.length + 1)));
          }

          const existingRow = newRows[targetRow];
          const updatedRow = { ...existingRow };

          // Case 1: 4 or more columns (SN, Description, Quantity, Unit Price)
          if (numCols >= 4 && actualStartCol === 0) {
            updatedRow.sn = rowData[0] || String(targetRow + 1);
            updatedRow.description = rowData[1] || "";
            const q = cleanNumeric(rowData[2]);
            updatedRow.quantity = q > 0 ? q : 1;
            updatedRow.unitPrice = cleanNumeric(rowData[3]);
          } else if (numCols >= 4 && actualStartCol === 1) {
            const col0IsNum = /^\d+$/.test(rowData[0]?.trim() || "");
            if (col0IsNum) {
              updatedRow.sn = rowData[0];
              updatedRow.description = rowData[1] || "";
              const q = cleanNumeric(rowData[2]);
              updatedRow.quantity = q > 0 ? q : 1;
              updatedRow.unitPrice = cleanNumeric(rowData[3]);
            } else {
              updatedRow.description = rowData[0] || "";
              const q = cleanNumeric(rowData[1]);
              updatedRow.quantity = q > 0 ? q : 1;
              updatedRow.unitPrice = cleanNumeric(rowData[2]);
              if (!updatedRow.sn) updatedRow.sn = String(targetRow + 1);
            }
          }
          // Case 2: 3 columns (Description, Quantity, Unit Price)
          else if (numCols === 3) {
            const col0IsNum = /^\d+$/.test(rowData[0]?.trim() || "");
            if (actualStartCol === 0 && col0IsNum) {
              updatedRow.sn = rowData[0];
              updatedRow.description = rowData[1] || "";
              updatedRow.unitPrice = cleanNumeric(rowData[2]);
              if (!updatedRow.quantity || Number(updatedRow.quantity) <= 0) updatedRow.quantity = 1;
            } else {
              updatedRow.description = rowData[0] || "";
              const q = cleanNumeric(rowData[1]);
              updatedRow.quantity = q > 0 ? q : 1;
              updatedRow.unitPrice = cleanNumeric(rowData[2]);
              if (!updatedRow.sn) updatedRow.sn = String(targetRow + 1);
            }
          }
          // Case 3: 2 columns (Description and Price)
          else if (numCols === 2) {
            if (actualStartCol === 2) {
              const q = cleanNumeric(rowData[0]);
              updatedRow.quantity = q > 0 ? q : 1;
              updatedRow.unitPrice = cleanNumeric(rowData[1]);
            } else if (actualStartCol === 3) {
              updatedRow.unitPrice = cleanNumeric(rowData[0]);
            } else {
              updatedRow.description = rowData[0] || "";
              updatedRow.unitPrice = cleanNumeric(rowData[1]);
              if (!updatedRow.quantity || Number(updatedRow.quantity) <= 0) updatedRow.quantity = 1;
              if (!updatedRow.sn) updatedRow.sn = String(targetRow + 1);
            }
          }
          // Case 4: 1 column
          else if (numCols === 1) {
            const val = rowData[0] || "";
            if (actualStartCol === 3) {
              updatedRow.unitPrice = cleanNumeric(val);
            } else if (actualStartCol === 2) {
              const q = cleanNumeric(val);
              updatedRow.quantity = q > 0 ? q : 1;
            } else if (actualStartCol === 0) {
              updatedRow.sn = val;
            } else {
              updatedRow.description = val;
              if (!updatedRow.sn) updatedRow.sn = String(targetRow + 1);
              if (!updatedRow.quantity || Number(updatedRow.quantity) <= 0) updatedRow.quantity = 1;
            }
          }

          newRows[targetRow] = updatedRow;
        }

        // Add 2 blank rows at the end for easy expansion
        newRows.push(createEmptyRow(String(newRows.length + 1)));
        newRows.push(createEmptyRow(String(newRows.length + 2)));

        return newRows;
      });

      // Highlight the pasted rectangular range on the sheet
      const endR = targetRowIndex + numRowsPasted - 1;
      const endC = Math.min(COLUMNS.length - 1, actualStartCol + numCols - 1);
      setActiveCell({ row: targetRowIndex, col: actualStartCol });
      setSelectedRange({
        startRow: targetRowIndex,
        startCol: actualStartCol,
        endRow: endR,
        endCol: endC,
      });

      toast({
        title: "Pasted Successfully!",
        description: `Loaded ${numRowsPasted} row(s) and displayed them on the sheet.`,
      });

      // Refocus grid container
      setTimeout(() => {
        gridContainerRef.current?.focus();
      }, 50);
    },
    [toast]
  );

  // Copy selected cells to clipboard in TSV format
  const handleCopySelection = useCallback(async () => {
    const minR = Math.min(selectedRange.startRow, selectedRange.endRow);
    const maxR = Math.max(selectedRange.startRow, selectedRange.endRow);
    const minC = Math.min(selectedRange.startCol, selectedRange.endCol);
    const maxC = Math.max(selectedRange.startCol, selectedRange.endCol);

    const lines: string[] = [];
    for (let r = minR; r <= maxR && r < rows.length; r++) {
      const row = rows[r];
      const cells: string[] = [];
      for (let c = minC; c <= maxC && c < COLUMNS.length; c++) {
        const key = COLUMNS[c].key;
        cells.push(String(row[key] ?? ""));
      }
      lines.push(cells.join("\t"));
    }

    if (lines.length === 0) return;
    const tsv = lines.join("\r\n");

    try {
      await navigator.clipboard.writeText(tsv);
      toast({
        title: "Copied Cells!",
        description: `Copied ${lines.length} row(s) to clipboard. You can paste into Excel or Google Sheets.`,
      });
    } catch {
      toast({
        title: "Copy Failed",
        description: "Clipboard access was denied by your browser.",
        variant: "destructive",
      });
    }
  }, [selectedRange, rows, toast]);

  // Clear contents of selected cells
  const handleClearSelectedCells = useCallback(() => {
    const minR = Math.min(selectedRange.startRow, selectedRange.endRow);
    const maxR = Math.max(selectedRange.startRow, selectedRange.endRow);
    const minC = Math.min(selectedRange.startCol, selectedRange.endCol);
    const maxC = Math.max(selectedRange.startCol, selectedRange.endCol);

    setRows((prev) => {
      const next = [...prev];
      for (let r = minR; r <= maxR && r < next.length; r++) {
        const updated = { ...next[r] };
        for (let c = minC; c <= maxC && c < COLUMNS.length; c++) {
          const key = COLUMNS[c].key;
          if (key === "description") updated.description = "";
          else if (key === "quantity") updated.quantity = 1;
          else if (key === "unitPrice") updated.unitPrice = 0;
          else if (key === "sn") updated.sn = "";
        }
        next[r] = updated;
      }
      return next;
    });

    toast({ title: "Cells Cleared", description: "Selected cells have been emptied." });
  }, [selectedRange, toast]);

  // Global keydown on spreadsheet grid container
  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    if (editingCell) return; // Handled by input

    // Ctrl+C: Copy
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      e.preventDefault();
      handleCopySelection();
      return;
    }

    // Delete / Backspace: Clear selected cells
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      handleClearSelectedCells();
      return;
    }

    // Enter: Start editing or move down
    if (e.key === "Enter") {
      e.preventDefault();
      startEditing(activeCell.row, activeCell.col);
      return;
    }

    // Tab: Move right / next row
    if (e.key === "Tab") {
      e.preventDefault();
      let nextCol = activeCell.col + (e.shiftKey ? -1 : 1);
      let nextRow = activeCell.row;
      if (nextCol >= COLUMNS.length) {
        nextCol = 0;
        nextRow += 1;
      } else if (nextCol < 0) {
        nextCol = COLUMNS.length - 1;
        nextRow = Math.max(0, nextRow - 1);
      }
      if (nextRow >= rows.length) {
        handleAddRow();
      }
      setActiveCell({ row: nextRow, col: nextCol });
      setSelectedRange({ startRow: nextRow, startCol: nextCol, endRow: nextRow, endCol: nextCol });
      return;
    }

    // Arrow keys navigation
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      let deltaR = 0;
      let deltaC = 0;
      if (e.key === "ArrowUp") deltaR = -1;
      if (e.key === "ArrowDown") deltaR = 1;
      if (e.key === "ArrowLeft") deltaC = -1;
      if (e.key === "ArrowRight") deltaC = 1;

      if (e.shiftKey) {
        // Expand selection range
        setSelectedRange((prev) => {
          const newEndR = Math.max(0, Math.min(rows.length - 1, prev.endRow + deltaR));
          const newEndC = Math.max(0, Math.min(COLUMNS.length - 1, prev.endCol + deltaC));
          return { ...prev, endRow: newEndR, endCol: newEndC };
        });
      } else {
        // Move active cell
        const newR = Math.max(0, Math.min(rows.length - 1, activeCell.row + deltaR));
        const newC = Math.max(0, Math.min(COLUMNS.length - 1, activeCell.col + deltaC));
        setActiveCell({ row: newR, col: newC });
        setSelectedRange({ startRow: newR, startCol: newC, endRow: newR, endCol: newC });
      }
      return;
    }

    // Printable key pressed: start editing with that key
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      startEditing(activeCell.row, activeCell.col, e.key);
    }
  };

  // Editor Input KeyDown
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit();
      // Move to cell below
      const nextR = activeCell.row + 1;
      if (nextR >= rows.length) {
        handleAddRow();
      }
      setActiveCell({ row: nextR, col: activeCell.col });
      setSelectedRange({ startRow: nextR, startCol: activeCell.col, endRow: nextR, endCol: activeCell.col });
      gridContainerRef.current?.focus();
    } else if (e.key === "Tab") {
      e.preventDefault();
      commitEdit();
      // Move to cell right
      let nextCol = activeCell.col + (e.shiftKey ? -1 : 1);
      let nextRow = activeCell.row;
      if (nextCol >= COLUMNS.length) {
        nextCol = 0;
        nextRow += 1;
      } else if (nextCol < 0) {
        nextCol = COLUMNS.length - 1;
        nextRow = Math.max(0, nextRow - 1);
      }
      if (nextRow >= rows.length) {
        handleAddRow();
      }
      setActiveCell({ row: nextRow, col: nextCol });
      setSelectedRange({ startRow: nextRow, startCol: nextCol, endRow: nextRow, endCol: nextCol });
      gridContainerRef.current?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setEditingCell(null);
      gridContainerRef.current?.focus();
    }
  };

  // Global window paste listener
  useEffect(() => {
    if (!isOpen) return;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      // If user is pasting inside the direct textarea or editing input, let it handle directly
      if (target && target.id === "sheet-direct-paste-textarea") {
        return;
      }

      const grid = extractClipboardGrid(e);
      if (grid && grid.length > 0) {
        e.preventDefault();
        e.stopPropagation();

        if (editingCell) {
          commitEdit();
        }

        const targetRow = Math.min(selectedRange.startRow, selectedRange.endRow);
        const targetCol = Math.min(selectedRange.startCol, selectedRange.endCol);
        pasteGridIntoSheet(grid, targetRow, targetCol);
      }
    };

    window.addEventListener("paste", handleWindowPaste, true);
    return () => {
      window.removeEventListener("paste", handleWindowPaste, true);
    };
  }, [isOpen, selectedRange, editingCell, commitEdit, pasteGridIntoSheet]);

  // Button handler: Paste from Clipboard
  const handlePasteFromClipboardBtn = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          const grid = extractClipboardGrid(null, text);
          if (grid.length > 0) {
            const targetRow = Math.min(selectedRange.startRow, selectedRange.endRow);
            const targetCol = Math.min(selectedRange.startCol, selectedRange.endCol);
            pasteGridIntoSheet(grid, targetRow, targetCol);
            return;
          }
        }
      }
      // If clipboard API blocked, open direct paste box
      setShowDirectPasteBox(true);
      setTimeout(() => pasteBoxRef.current?.focus(), 100);
      toast({
        title: "Paste Box Opened",
        description: "Please press Ctrl+V inside the paste box below.",
      });
    } catch {
      setShowDirectPasteBox(true);
      setTimeout(() => pasteBoxRef.current?.focus(), 100);
      toast({
        title: "Clipboard Access Restricted",
        description: "Please press Ctrl+V inside the paste box below.",
      });
    }
  };

  // Direct paste dropzone change
  const handleDirectPasteChange = (text: string) => {
    setDirectPasteText(text);
    if (text && text.trim()) {
      const grid = extractClipboardGrid(null, text);
      if (grid.length > 0) {
        const targetRow = Math.min(selectedRange.startRow, selectedRange.endRow);
        const targetCol = Math.min(selectedRange.startCol, selectedRange.endCol);
        pasteGridIntoSheet(grid, targetRow, targetCol);
        setDirectPasteText("");
        setShowDirectPasteBox(false);
      }
    }
  };

  // Add blank row
  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow(String(prev.length + 1))]);
  };

  // Delete row
  const handleDeleteRow = (id: string) => {
    setRows((prev) => {
      const remaining = prev.filter((r) => r.id !== id);
      return remaining.length > 0 ? remaining : createInitialBlankRows(4);
    });
  };

  // Auto-number S/N
  const handleAutoNumberSn = () => {
    setRows((prev) => {
      let counter = 1;
      return prev.map((r) => {
        if (r.description.trim() || Number(r.unitPrice) > 0 || Number(r.quantity) > 0) {
          const updated = { ...r, sn: String(counter) };
          counter++;
          return updated;
        }
        return r;
      });
    });
    toast({ title: "S/N Numbered", description: "Serial numbers numbered sequentially." });
  };

  // Clear sheet
  const handleClearAll = () => {
    setRows(createInitialBlankRows(8));
    setActiveCell({ row: 0, col: 0 });
    setSelectedRange({ startRow: 0, startCol: 0, endRow: 0, endCol: 0 });
    toast({
      title: "Sheet Cleared",
      description: "Rows are cleared. Click 'Save' to apply changes.",
    });
  };

  // Clear and sync to form
  const handleClearAndSyncToForm = () => {
    setRows(createInitialBlankRows(8));
    onSave([]);
    onClose();
    toast({
      title: "All Items Removed",
      description: "All line items have been cleared from the form.",
    });
  };

  // Summary counts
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

  // Save to form
  const handleSave = () => {
    if (editingCell) commitEdit();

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
        className="max-w-6xl w-[98vw] max-h-[96vh] flex flex-col p-4 sm:p-6"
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
                Columns: A (SN) | B (Description) | C (Quantity) | D (Unit Price)
              </Badge>
            </div>
          </div>
        </DialogHeader>

        {/* Action Toolbar */}
        <div className="space-y-2 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/70 dark:bg-emerald-950/20 p-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-800/50">
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                size="sm"
                onClick={handlePasteFromClipboardBtn}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs gap-1.5 h-8 text-xs"
                title="Paste multiple cells copied from Excel or Google Sheets (Ctrl+V)"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Paste from Clipboard (Ctrl+V)</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCopySelection}
                className="h-8 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:text-emerald-300"
                title="Copy selected cells to clipboard (Ctrl+C)"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Selected (Ctrl+C)</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowDirectPasteBox(!showDirectPasteBox)}
                className="h-8 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:text-emerald-300"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>{showDirectPasteBox ? "Hide Paste Area" : "Direct Paste Box"}</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleAddRow}
                className="h-8 text-xs gap-1"
                title="Add an empty row at the bottom"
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
                title="Auto-number S/N column sequentially (1, 2, 3...)"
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

          {/* Collapsible Direct Paste Textarea */}
          {showDirectPasteBox && (
            <div className="p-3 bg-muted/30 border-2 border-dashed border-emerald-400 rounded-lg space-y-2 animate-in fade-in">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <ClipboardPaste className="h-4 w-4" />
                  Direct Paste Box (Excel or Google Sheets):
                </span>
                <span className="text-muted-foreground">Click below and press Ctrl+V</span>
              </div>
              <Textarea
                id="sheet-direct-paste-textarea"
                ref={pasteBoxRef}
                value={directPasteText}
                onChange={(e) => handleDirectPasteChange(e.target.value)}
                placeholder="Click here and press Ctrl+V to paste multiple cells directly. They will be placed cell-by-cell into the sheet below..."
                className="text-xs font-mono h-20 bg-background resize-none border-emerald-300"
              />
            </div>
          )}
        </div>

        {/* Real Spreadsheet Grid Container */}
        <div
          ref={gridContainerRef}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          className="flex-1 min-h-[340px] max-h-[58vh] border border-border rounded-lg mt-2 overflow-auto flex flex-col bg-background shadow-inner outline-none focus:ring-1 focus:ring-emerald-500/50 select-none"
        >
          <div className="min-w-[900px] w-full">
            {/* Header Row: Column Letters & Names */}
            <div className="flex items-stretch bg-muted/80 sticky top-0 z-20 border-b border-border text-xs font-bold text-muted-foreground shadow-xs">
              {/* Corner: Select All */}
              <button
                type="button"
                onClick={handleSelectAll}
                className="w-12 min-w-[48px] py-1.5 text-center border-r border-border hover:bg-emerald-100 dark:hover:bg-emerald-950/40 text-[10px] font-mono transition-colors"
                title="Select all cells"
              >
                ◢
              </button>

              {COLUMNS.map((col, cIdx) => (
                <div
                  key={col.key}
                  className={cn(
                    "py-1.5 px-2 border-r border-border flex items-center justify-between",
                    col.width
                  )}
                >
                  <span className="font-mono text-emerald-800 dark:text-emerald-400 font-semibold">
                    {col.letter}
                  </span>
                  <span className="truncate uppercase tracking-wider text-[11px] font-bold">
                    {col.label}
                  </span>
                </div>
              ))}

              {/* Actions Header */}
              <div className="w-12 min-w-[48px] py-1.5 text-center text-[10px]">Del</div>
            </div>

            {/* Grid Body: Rows & Cells */}
            <div className="divide-y divide-border">
              {rows.map((row, rIdx) => (
                <div
                  key={row.id}
                  className="flex items-stretch hover:bg-muted/20 transition-colors group"
                >
                  {/* Row Header Number (1, 2, 3...) */}
                  <button
                    type="button"
                    onClick={() => handleRowHeaderClick(rIdx)}
                    className={cn(
                      "w-12 min-w-[48px] flex items-center justify-center font-mono text-xs border-r border-border bg-muted/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-muted-foreground transition-colors",
                      activeCell.row === rIdx && "bg-emerald-100 text-emerald-800 font-bold"
                    )}
                    title={`Click to select Row ${rIdx + 1}`}
                  >
                    {rIdx + 1}
                  </button>

                  {/* Cells in Row */}
                  {COLUMNS.map((col, cIdx) => {
                    const isSelected = isCellSelected(rIdx, cIdx);
                    const isActive = isCellActive(rIdx, cIdx);
                    const isEditing = editingCell?.row === rIdx && editingCell?.col === cIdx;
                    const cellValue = String(row[col.key] ?? "");

                    return (
                      <div
                        key={col.key}
                        data-cell-row={rIdx}
                        data-cell-col={cIdx}
                        onMouseDown={(e) => handleCellMouseDown(rIdx, cIdx, e)}
                        onMouseEnter={() => handleCellMouseEnter(rIdx, cIdx)}
                        onDoubleClick={() => startEditing(rIdx, cIdx)}
                        className={cn(
                          "relative py-1 px-2 border-r border-border text-xs flex items-center transition-all cursor-cell min-h-[34px]",
                          col.width,
                          isSelected && "bg-emerald-100/50 dark:bg-emerald-950/40",
                          isActive && "ring-2 ring-emerald-600 bg-white dark:bg-zinc-900 z-10 font-medium"
                        )}
                      >
                        {isEditing ? (
                          <input
                            ref={editInputRef}
                            type={col.key === "quantity" || col.key === "unitPrice" ? "text" : "text"}
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={handleEditorKeyDown}
                            onBlur={commitEdit}
                            className="w-full h-full bg-white dark:bg-zinc-900 outline-none text-xs font-inherit p-0 border-0 m-0"
                          />
                        ) : (
                          <div
                            className={cn(
                              "w-full truncate font-inherit",
                              col.align,
                              col.key === "unitPrice" && cellValue !== "" && Number(cellValue) > 0
                                ? "font-mono font-semibold text-emerald-700 dark:text-emerald-400"
                                : "",
                              col.key === "quantity" && "font-mono",
                              col.key === "sn" && "font-mono text-muted-foreground",
                              !cellValue && "text-muted-foreground/30 italic text-[11px]"
                            )}
                          >
                            {col.key === "unitPrice" && cellValue !== ""
                              ? Number(cellValue).toLocaleString("en-NG", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })
                              : cellValue || (col.key === "description" ? "Empty cell..." : "")}
                          </div>
                        )}

                        {/* Excel-style fill handle on the bottom-right corner of active cell */}
                        {isActive && !isEditing && (
                          <div className="absolute -bottom-1 -right-1 w-2 h-2 bg-emerald-700 border border-white dark:border-black rounded-xs pointer-events-none" />
                        )}
                      </div>
                    );
                  })}

                  {/* Row Delete Button */}
                  <div className="w-12 min-w-[48px] flex items-center justify-center p-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteRow(row.id)}
                      className="h-6 w-6 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      title="Delete this row"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Summary & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2">
          <div className="flex items-center gap-3 text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>
                Click & drag to select multiple cells. Press <strong>Ctrl+V</strong> to paste copied spreadsheet rows. Double-click or press <strong>Enter</strong> to edit.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono font-medium ml-auto">
            <span>
              Populated Items: <strong className="text-foreground">{populatedCount}</strong>
            </span>
            <span>
              Total Units: <strong className="text-foreground">{totalQuantity}</strong>
            </span>
            <span>
              Subtotal:{" "}
              <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
                {currency}{" "}
                {totalCalculated.toLocaleString("en-NG", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </strong>
            </span>
          </div>
        </div>

        {/* Modal Actions */}
        <DialogFooter className="mt-3 pt-3 border-t flex items-center justify-between sm:justify-between w-full">
          <Button type="button" variant="outline" onClick={onClose} className="text-xs">
            Cancel
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handleSave}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm gap-1.5"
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
