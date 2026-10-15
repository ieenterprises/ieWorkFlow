"use client";

import { useState, useMemo } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay,
  subDays,
  startOfWeek,
  endOfWeek,
  isWithinInterval,
} from "date-fns";
import type { DateRange } from "react-day-picker";
import Papa from "papaparse";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { Request } from "@/lib/types";
import {
  FileSpreadsheet,
  Search,
  Users,
  Package,
  Calendar as CalendarIcon,
  Warehouse,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  TrendingDown,
  Layers,
  PackagePlus,
  PackageMinus,
  CheckCircle2,
  CalendarRange,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface MonthlyStockUsageAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type DatePreset = "today" | "yesterday" | "this_week" | "this_month" | "last_30_days" | "all" | "custom";
type MovementTypeFilter = "ALL" | "IN" | "OUT";

export function MonthlyStockUsageAuditModal({
  isOpen,
  onClose,
}: MonthlyStockUsageAuditModalProps) {
  const { requests, inventory, users, jobOrders, currency } = useSettings();
  const { toast } = useToast();

  // Date Range State (defaults to This Month)
  const [selectedPreset, setSelectedPreset] = useState<DatePreset>("this_month");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => ({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  }));
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  // Filters State
  const [movementFilter, setMovementFilter] = useState<MovementTypeFilter>("ALL");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Quick preset selector
  const handleSelectPreset = (preset: DatePreset) => {
    setSelectedPreset(preset);
    const now = new Date();
    if (preset === "today") {
      setDateRange({ from: startOfDay(now), to: endOfDay(now) });
    } else if (preset === "yesterday") {
      const y = subDays(now, 1);
      setDateRange({ from: startOfDay(y), to: endOfDay(y) });
    } else if (preset === "this_week") {
      setDateRange({
        from: startOfWeek(now, { weekStartsOn: 1 }),
        to: endOfWeek(now, { weekStartsOn: 1 }),
      });
    } else if (preset === "this_month") {
      setDateRange({ from: startOfMonth(now), to: endOfMonth(now) });
    } else if (preset === "last_30_days") {
      setDateRange({ from: startOfDay(subDays(now, 30)), to: endOfDay(now) });
    } else if (preset === "all") {
      setDateRange(undefined);
    }
  };

  // Helpers to identify For Stock vs From Stock
  const isForStock = (req: Request) =>
    req.requestAssociation === "FOR_STOCK" ||
    (!req.requestAssociation && (req.jobOrderId === "FOR_STOCK" || Boolean(req.isPurchaseForStock)));

  const isFromStock = (req: Request) => {
    if (isForStock(req)) return false;
    return (
      req.requestAssociation === "FROM_STOCK" ||
      req.jobOrderId === "FROM_STOCK" ||
      Boolean(req.isStockRequisition) ||
      Boolean((req as any).isInitialStockIssue)
    );
  };

  // Filter completed stock movements (Stock In + Stock Out) within interval
  const allMovementEntries = useMemo(() => {
    const rows: {
      id: string;
      movementType: "IN" | "OUT";
      requestId: string;
      poNumber: string;
      date: string;
      employeeId: string;
      employeeName: string;
      authorizerName: string;
      itemName: string;
      inventoryItemId?: string | null;
      quantity: number;
      unitPrice: number;
      jobLabel: string;
      currentStockRemaining: number;
      description: string;
      vendorName?: string;
    }[] = [];

    requests.forEach((req) => {
      // Must be completed movement
      if (req.status !== "Completed") return;

      const isStockIn = isForStock(req);
      const isStockOut = isFromStock(req);

      if (!isStockIn && !isStockOut) return;

      // Check date range if defined
      if (dateRange?.from) {
        const reqDate = new Date(req.date);
        const start = startOfDay(dateRange.from);
        const end = dateRange.to ? endOfDay(dateRange.to) : endOfDay(dateRange.from);
        if (!isWithinInterval(reqDate, { start, end })) return;
      }

      const recipient = users.find((u) => u.id === ((req as any).receivedById || req.requestedById));
      const requester = users.find((u) => u.id === req.requestedById);
      const authorizer = users.find((u) => u.id === req.approvedById);
      const job = jobOrders.find((j) => j.id === req.jobOrderId);

      if (isStockIn) {
        // Stock In: incoming replenishment
        const employeeName = req.vendorName || requester?.name || "Warehouse Restock";
        const employeeId = req.requestedById || "SYSTEM";
        const jobLabel = req.jobOrderId && req.jobOrderId !== "FOR_STOCK" && job
          ? `#${job.jobOrderNumber} Restock`
          : "Warehouse Restocking (Stock In)";

        (req.items || []).forEach((item) => {
          const matchedInv = inventory.find(
            (inv) => inv.id === item.inventoryItemId || inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
          );
          const currentQty = matchedInv ? matchedInv.quantity : 0;
          const qty = item.quantity || 1;

          rows.push({
            id: `${req.id}_${item.id}_IN`,
            movementType: "IN",
            requestId: req.id,
            poNumber: req.purchaseOrderNumber || req.id.slice(0, 6),
            date: req.date,
            employeeId,
            employeeName,
            authorizerName: authorizer?.name || "System Approved",
            itemName: item.name,
            inventoryItemId: item.inventoryItemId || matchedInv?.id,
            quantity: qty,
            unitPrice: item.price || matchedInv?.price || 0,
            jobLabel,
            currentStockRemaining: currentQty,
            description: req.description || "Stock In replenishment",
            vendorName: req.vendorName,
          });
        });
      } else if (isStockOut) {
        // Stock Out: store issuance
        const employeeName = (req as any).receivedByName || recipient?.name || requester?.name || "Unassigned Staff";
        const employeeId = (req as any).receivedById || req.requestedById || "STAFF";
        const jobLabel =
          req.jobOrderId === "GENERAL_EXPENSE" || !req.jobOrderId
            ? "General Store Issue"
            : `#${job?.jobOrderNumber || req.jobOrderId}`;

        (req.items || []).forEach((item) => {
          const matchedInv = inventory.find(
            (inv) => inv.id === item.inventoryItemId || inv.name.trim().toLowerCase() === item.name.trim().toLowerCase()
          );
          const currentQty = matchedInv ? matchedInv.quantity : 0;
          const qty = item.utilizedQuantity ?? item.quantity ?? 1;

          rows.push({
            id: `${req.id}_${item.id}_OUT`,
            movementType: "OUT",
            requestId: req.id,
            poNumber: req.purchaseOrderNumber || req.id.slice(0, 6),
            date: req.date,
            employeeId,
            employeeName,
            authorizerName: authorizer?.name || "System Approved",
            itemName: item.name,
            inventoryItemId: item.inventoryItemId || matchedInv?.id,
            quantity: qty,
            unitPrice: item.price || matchedInv?.price || 0,
            jobLabel,
            currentStockRemaining: currentQty,
            description: req.description || "Stock Out issuance",
          });
        });
      }
    });

    return rows;
  }, [requests, dateRange, inventory, users, jobOrders]);

  // Filtered entries according to Movement Type, Employee, and Search Query
  const auditEntries = useMemo(() => {
    let filtered = allMovementEntries;

    // Movement type filter
    if (movementFilter === "IN") {
      filtered = filtered.filter((r) => r.movementType === "IN");
    } else if (movementFilter === "OUT") {
      filtered = filtered.filter((r) => r.movementType === "OUT");
    }

    // Employee filter
    if (selectedEmployeeId !== "ALL") {
      filtered = filtered.filter((r) => r.employeeId === selectedEmployeeId);
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(
        (r) =>
          r.itemName.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q) ||
          r.poNumber.toLowerCase().includes(q) ||
          r.jobLabel.toLowerCase().includes(q) ||
          (r.vendorName && r.vendorName.toLowerCase().includes(q))
      );
    }

    return filtered.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [allMovementEntries, movementFilter, selectedEmployeeId, searchQuery]);

  // Aggregate metrics
  const totalUnitsIn = useMemo(() => {
    return allMovementEntries
      .filter((r) => r.movementType === "IN")
      .reduce((acc, r) => acc + r.quantity, 0);
  }, [allMovementEntries]);

  const totalUnitsOut = useMemo(() => {
    return allMovementEntries
      .filter((r) => r.movementType === "OUT")
      .reduce((acc, r) => acc + r.quantity, 0);
  }, [allMovementEntries]);

  const distinctEmployeesCount = useMemo(() => {
    return new Set(allMovementEntries.map((r) => r.employeeId)).size;
  }, [allMovementEntries]);

  const deficitItemsInInventory = useMemo(() => {
    return inventory.filter((i) => i.quantity < 0).length;
  }, [inventory]);

  // Date range description text
  const dateRangeDisplay = useMemo(() => {
    if (!dateRange?.from) return "All Time Records";
    if (!dateRange.to || format(dateRange.from, "yyyy-MM-dd") === format(dateRange.to, "yyyy-MM-dd")) {
      return format(dateRange.from, "MMM d, yyyy");
    }
    return `${format(dateRange.from, "MMM d, yyyy")} – ${format(dateRange.to, "MMM d, yyyy")}`;
  }, [dateRange]);

  // Export to CSV
  const handleExportCSV = () => {
    if (auditEntries.length === 0) {
      toast({
        title: "No Data to Export",
        description: "There are no stock movement records for the selected period.",
      });
      return;
    }

    const csvData = auditEntries.map((r) => ({
      "Date & Time": format(new Date(r.date), "yyyy-MM-dd HH:mm"),
      "Movement Type": r.movementType === "IN" ? "STOCK IN (+)" : "STOCK OUT (-)",
      "Reference / PO No": r.poNumber,
      "Item / Material Name": r.itemName,
      "Quantity": r.movementType === "IN" ? `+${r.quantity}` : `-${r.quantity}`,
      "Handled By / Recipient": r.employeeName,
      "Current Stock Left in Warehouse": r.currentStockRemaining,
      "Stock Status": r.currentStockRemaining < 0 ? `Deficit (${r.currentStockRemaining})` : "Available",
      "Unit Price": r.unitPrice,
      "Job / Account / Purpose": r.jobLabel,
      "Authorized By": r.authorizerName,
      "Notes / Description": r.description,
    }));

    const csv = Papa.unparse(csvData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Stock_Audit_In_and_Out_${format(new Date(), "yyyyMMdd_HHmm")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: "Stock Audit Exported",
      description: `Saved ${auditEntries.length} movement records to CSV.`,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto flex flex-col p-4 sm:p-6">
        {/* Header */}
        <DialogHeader className="pb-4 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold flex items-center gap-2">
                  Stock Movement & Usage Audit
                  <Badge variant="outline" className="text-[11px] font-medium bg-muted/40">
                    {dateRangeDisplay}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Complete audit of stock that came in (Stock In / Restocking) and stock that went out (Stock Out / Store Issuance).
                </DialogDescription>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="text-xs h-9 gap-1.5 self-start sm:self-auto shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Export Audit (CSV)
            </Button>
          </div>

          {/* Quick Filters & Controls */}
          <div className="flex flex-col gap-3 pt-4">
            {/* Movement Type Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 bg-muted/60 p-1 rounded-lg border">
                <Button
                  type="button"
                  variant={movementFilter === "ALL" ? "default" : "ghost"}
                  size="sm"
                  className="h-7 px-3 text-xs font-semibold gap-1.5"
                  onClick={() => setMovementFilter("ALL")}
                >
                  <Layers className="w-3.5 h-3.5" />
                  All Movements ({allMovementEntries.length})
                </Button>
                <Button
                  type="button"
                  variant={movementFilter === "IN" ? "default" : "ghost"}
                  size="sm"
                  className={cn(
                    "h-7 px-3 text-xs font-semibold gap-1.5",
                    movementFilter === "IN"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "text-emerald-700 dark:text-emerald-400"
                  )}
                  onClick={() => setMovementFilter("IN")}
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Stock In (+) ({allMovementEntries.filter((r) => r.movementType === "IN").length})
                </Button>
                <Button
                  type="button"
                  variant={movementFilter === "OUT" ? "default" : "ghost"}
                  size="sm"
                  className={cn(
                    "h-7 px-3 text-xs font-semibold gap-1.5",
                    movementFilter === "OUT"
                      ? "bg-rose-600 text-white hover:bg-rose-700"
                      : "text-rose-700 dark:text-rose-400"
                  )}
                  onClick={() => setMovementFilter("OUT")}
                >
                  <PackageMinus className="w-3.5 h-3.5" />
                  Stock Out (-) ({allMovementEntries.filter((r) => r.movementType === "OUT").length})
                </Button>
              </div>

              {/* Date Presets */}
              <div className="flex items-center gap-1 overflow-x-auto py-1">
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "today" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("today")}
                >
                  Today
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "yesterday" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("yesterday")}
                >
                  Yesterday
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "this_week" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("this_week")}
                >
                  This Week
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "this_month" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("this_month")}
                >
                  This Month
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "last_30_days" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("last_30_days")}
                >
                  Last 30 Days
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={selectedPreset === "all" ? "secondary" : "ghost"}
                  className="h-7 text-xs px-2.5 font-medium"
                  onClick={() => handleSelectPreset("all")}
                >
                  All Time
                </Button>
              </div>
            </div>

            {/* Date Range Calendar Picker, Employee & Search */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Calendar Range Picker */}
              <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs justify-start font-normal bg-background gap-2"
                  >
                    <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="truncate">{dateRangeDisplay}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <div className="p-3 border-b bg-muted/20 flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">Select Custom Date Range</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => {
                        handleSelectPreset("this_month");
                        setIsCalendarOpen(false);
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                  <CalendarComponent
                    initialFocus
                    mode="range"
                    defaultMonth={dateRange?.from}
                    selected={dateRange}
                    onSelect={(range) => {
                      setDateRange(range);
                      setSelectedPreset("custom");
                    }}
                    numberOfMonths={2}
                  />
                </PopoverContent>
              </Popover>

              {/* Employee Filter */}
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-muted-foreground shrink-0" />
                <Select
                  value={selectedEmployeeId}
                  onValueChange={setSelectedEmployeeId}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue placeholder="All Personnel" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL" className="text-xs">
                      All Personnel / Suppliers
                    </SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id} className="text-xs">
                        {u.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search item, person, or PO..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Aggregate KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 py-4">
          <Card className="border bg-background shadow-none">
            <CardContent className="p-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                  Total Stock In (+)
                </p>
                <h3 className="text-lg font-black text-emerald-600 mt-0.5">
                  +{totalUnitsIn} units
                </h3>
              </div>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-background shadow-none">
            <CardContent className="p-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-400">
                  Total Stock Out (-)
                </p>
                <h3 className="text-lg font-black text-rose-600 mt-0.5">
                  -{totalUnitsOut} units
                </h3>
              </div>
              <div className="p-2 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40">
                <ArrowDownRight className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-background shadow-none">
            <CardContent className="p-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground">
                  Net Movement
                </p>
                <h3
                  className={cn(
                    "text-lg font-black mt-0.5",
                    totalUnitsIn - totalUnitsOut >= 0 ? "text-emerald-600" : "text-amber-600"
                  )}
                >
                  {totalUnitsIn - totalUnitsOut >= 0 ? `+${totalUnitsIn - totalUnitsOut}` : `${totalUnitsIn - totalUnitsOut}`} units
                </h3>
              </div>
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <Warehouse className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>

          <Card className="border bg-background shadow-none">
            <CardContent className="p-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase text-muted-foreground">
                  Store Deficit Items
                </p>
                <h3
                  className={cn(
                    "text-lg font-black mt-0.5",
                    deficitItemsInInventory > 0 ? "text-rose-600" : "text-emerald-600"
                  )}
                >
                  {deficitItemsInInventory} items
                </h3>
              </div>
              <div
                className={cn(
                  "p-2 rounded-lg",
                  deficitItemsInInventory > 0
                    ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40"
                    : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40"
                )}
              >
                <Warehouse className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Table Content */}
        <div className="flex-1 overflow-x-auto pb-4">
          {auditEntries.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-8 border rounded-xl border-dashed">
              <Package className="w-10 h-10 text-muted-foreground/40 mb-2" />
              <h4 className="font-semibold text-sm">No stock movement records found</h4>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                No items were stocked in or issued from store during the selected period or matching your search criteria.
              </p>
            </div>
          ) : (
            <div className="border rounded-xl overflow-hidden bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-[11px]">
                    <TableHead>Date & Time</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>PO / Ref #</TableHead>
                    <TableHead>Material / Item</TableHead>
                    <TableHead className="text-center">Movement Qty</TableHead>
                    <TableHead className="text-center">Store Balance</TableHead>
                    <TableHead>Handled By / Recipient</TableHead>
                    <TableHead>Job / Purpose</TableHead>
                    <TableHead>Authorized By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {auditEntries.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-mono text-[11px] whitespace-nowrap text-muted-foreground">
                        {format(new Date(row.date), "MMM d, yyyy h:mm a")}
                      </TableCell>
                      <TableCell>
                        {row.movementType === "IN" ? (
                          <Badge
                            variant="secondary"
                            className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 border-emerald-200 font-bold gap-1"
                          >
                            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            Stock In
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="bg-rose-50 text-rose-700 dark:bg-rose-950/40 border-rose-200 font-bold gap-1"
                          >
                            <ArrowDownRight className="w-3 h-3 text-rose-600" />
                            Stock Out
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-semibold text-foreground">
                        #{row.poNumber}
                      </TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate">
                        {row.itemName}
                      </TableCell>
                      <TableCell className="text-center">
                        {row.movementType === "IN" ? (
                          <span className="font-bold text-emerald-600">
                            +{row.quantity} units
                          </span>
                        ) : (
                          <span className="font-bold text-rose-600">
                            -{row.quantity} units
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        {row.currentStockRemaining < 0 ? (
                          <Badge
                            variant="destructive"
                            className="bg-rose-600 text-white font-mono font-bold"
                          >
                            Deficit: {row.currentStockRemaining}
                          </Badge>
                        ) : row.currentStockRemaining === 0 ? (
                          <Badge
                            variant="outline"
                            className="border-amber-400 text-amber-600 bg-amber-50"
                          >
                            0 in stock
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-emerald-400 text-emerald-600 bg-emerald-50 font-semibold"
                          >
                            {row.currentStockRemaining} left
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground whitespace-nowrap">
                        {row.employeeName}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-[11px] max-w-[150px] truncate">
                        {row.jobLabel}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-[11px] whitespace-nowrap">
                        {row.authorizerName}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Showing {auditEntries.length} record(s) ({auditEntries.filter((r) => r.movementType === "IN").length} Stock In, {auditEntries.filter((r) => r.movementType === "OUT").length} Stock Out) for {dateRangeDisplay}
          </span>
          <Button variant="ghost" size="sm" onClick={onClose} className="text-xs h-8">
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
