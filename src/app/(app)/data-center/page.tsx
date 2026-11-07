"use client";

import React, { useState, useMemo } from "react";
import { useSettings } from "@/hooks/use-settings";
import { PageHeader } from "@/components/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Search,
  Database,
  Building,
  TrendingUp,
  Tag,
  DollarSign,
  Calendar,
  ExternalLink,
  Copy,
  Check,
  FileSpreadsheet,
  Layers,
  ArrowUpDown,
  History,
  FileText,
  Briefcase,
  ShoppingCart,
  ChevronRight,
  Info,
  Clock,
  ShieldCheck,
  ShieldAlert,
  EyeOff,
  Eye,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { format } from "date-fns";
import Papa from "papaparse";
import {
  extractMaterialPriceCatalog,
  searchMaterialCatalog,
  MaterialCatalogItem,
  PriceOccurrence,
} from "@/lib/data-center-utils";
import { useToast } from "@/hooks/use-toast";
import { downloadBlob } from "@/lib/report-export-utils";

export default function DataCenterPage() {
  const { jobOrders = [], requests = [], currency = "NGN", exchangeRates, users = [] } = useSettings();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "JOB_ORDER" | "REQUISITION">("ALL");
  const [selectedItemForHistory, setSelectedItemForHistory] = useState<MaterialCatalogItem | null>(null);
  const [copiedPriceId, setCopiedPriceId] = useState<string | null>(null);

  // Staff and payroll protection toggle (enabled by default)
  const [excludeStaffAndPayroll, setExcludeStaffAndPayroll] = useState(true);

  // User-excluded items (stored in localStorage)
  const [excludedItemKeys, setExcludedItemKeys] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("data_center_excluded_items");
        return stored ? JSON.parse(stored) : [];
      } catch {
        return [];
      }
    }
    return [];
  });
  const [isExclusionsDialogOpen, setIsExclusionsDialogOpen] = useState(false);

  // Dynamic registry of staff and employee names
  const staffNamesList = useMemo(() => {
    const names = new Set<string>();
    users.forEach((u) => {
      if (u.name) names.add(u.name.trim());
      if ((u as any).displayName) names.add((u as any).displayName.trim());
      if ((u as any).firstName) names.add((u as any).firstName.trim());
      if ((u as any).lastName) names.add((u as any).lastName.trim());
    });
    requests.forEach((r) => {
      if (r.requesterName) names.add(r.requesterName.trim());
      if (r.receivedByName) names.add(r.receivedByName.trim());
    });
    return Array.from(names);
  }, [users, requests]);

  // Extract all catalog intelligence in real time with protection
  const fullCatalog = useMemo(() => {
    return extractMaterialPriceCatalog(jobOrders, requests, currency, exchangeRates, {
      excludeStaffAndPayroll,
      staffNamesList,
      customExcludedKeys: excludedItemKeys,
      requisitionsScope: "all_materials",
    });
  }, [jobOrders, requests, currency, exchangeRates, excludeStaffAndPayroll, staffNamesList, excludedItemKeys]);

  const handleExcludeItem = (itemKey: string, itemName: string) => {
    const updated = Array.from(new Set([...excludedItemKeys, itemKey]));
    setExcludedItemKeys(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("data_center_excluded_items", JSON.stringify(updated));
      } catch {}
    }
    toast({
      title: "Item Excluded",
      description: `"${itemName}" was removed from the Data Center catalog.`,
    });
  };

  const handleRestoreItem = (itemKey: string) => {
    const updated = excludedItemKeys.filter((k) => k !== itemKey);
    setExcludedItemKeys(updated);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("data_center_excluded_items", JSON.stringify(updated));
      } catch {}
    }
    toast({
      title: "Item Restored",
      description: "Item restored back to the Data Center catalog.",
    });
  };

  // Filter by source
  const sourceFilteredCatalog = useMemo(() => {
    if (sourceFilter === "JOB_ORDER") {
      return fullCatalog.filter((item) => item.primarySource === "Job Order" || item.primarySource === "Both");
    }
    if (sourceFilter === "REQUISITION") {
      return fullCatalog.filter((item) => item.primarySource === "Requisition" || item.primarySource === "Both");
    }
    return fullCatalog;
  }, [fullCatalog, sourceFilter]);

  // Filter by search query
  const filteredCatalog = useMemo(() => {
    return searchMaterialCatalog(sourceFilteredCatalog, searchQuery);
  }, [sourceFilteredCatalog, searchQuery]);

  // Aggregate KPI metrics
  const stats = useMemo(() => {
    const totalItems = fullCatalog.length;
    const totalTransactions = fullCatalog.reduce((sum, item) => sum + item.totalUsageCount, 0);
    const clientSalesCount = fullCatalog.filter(
      (item) => item.primarySource === "Job Order" || item.primarySource === "Both"
    ).length;
    const purchaseCount = fullCatalog.filter(
      (item) => item.primarySource === "Requisition" || item.primarySource === "Both"
    ).length;

    return {
      totalItems,
      totalTransactions,
      clientSalesCount,
      purchaseCount,
    };
  }, [fullCatalog]);

  const handleCopyPrice = (price: number, id: string) => {
    navigator.clipboard.writeText(price.toString());
    setCopiedPriceId(id);
    toast({
      title: "Price Copied",
      description: `${currency} ${price.toLocaleString()} copied to clipboard.`,
    });
    setTimeout(() => {
      setCopiedPriceId(null);
    }, 2000);
  };

  const handleExportCsv = () => {
    if (filteredCatalog.length === 0) {
      toast({ title: "No Data", description: "No records to export.", variant: "destructive" });
      return;
    }

    const rows = filteredCatalog.map((item, index) => ({
      "S/N": index + 1,
      "Material / Item Name": item.displayName,
      "Source": item.primarySource,
      "Latest Unit Price": item.latestPrice,
      "Currency": item.latestCurrency,
      "Lowest Price": item.minPrice,
      "Highest Price": item.maxPrice,
      "Average Price": item.avgPrice,
      "Times Used": item.totalUsageCount,
      "Last Client / Vendor": item.latestEntityName,
      "Last Reference #": item.latestReferenceNumber,
      "Last Quoted Date": item.latestDate
        ? (() => {
            try {
              return format(new Date(item.latestDate), "yyyy-MM-dd");
            } catch {
              return "";
            }
          })()
        : "",
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const fileName = `Material_Price_Intelligence_Catalog_${format(new Date(), "yyyy-MM-dd")}.csv`;
    downloadBlob(blob, fileName);

    toast({
      title: "Export Successful",
      description: `${filteredCatalog.length} materials exported to CSV.`,
    });
  };

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Data Center & Material Price Intelligence"
        description="Search, analyze, and verify commercial material and equipment prices across previous Job Orders, client quotes, and purchase requisitions."
      >
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {excludeStaffAndPayroll ? (
            <Badge
              variant="outline"
              className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer shadow-2xs hover:bg-emerald-100 transition-colors"
              onClick={() => {
                setExcludeStaffAndPayroll(false);
                toast({
                  title: "Staff Filter Paused",
                  description: "Internal payroll and staff requisitions will be shown.",
                });
              }}
              title="Click to toggle staff filter"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Staff & Payroll Protected</span>
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium cursor-pointer shadow-2xs hover:bg-amber-100 transition-colors"
              onClick={() => {
                setExcludeStaffAndPayroll(true);
                toast({
                  title: "Staff Protection Active",
                  description: "Employee names, personal loans, and salaries are hidden.",
                });
              }}
              title="Click to activate staff & payroll protection"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
              <span>Staff Protection Off (Click to Protect)</span>
            </Badge>
          )}

          {excludedItemKeys.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsExclusionsDialogOpen(true)}
              className="text-xs h-8 gap-1.5 border-dashed"
            >
              <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Excluded ({excludedItemKeys.length})</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="gap-1.5 text-xs font-medium border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            title="Export current price catalog to CSV"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span className="hidden sm:inline">Export Price Book (CSV)</span>
          </Button>
        </div>
      </PageHeader>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Cataloged Materials</CardTitle>
            <Database className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-foreground">{stats.totalItems}</div>
            <p className="text-[11px] text-muted-foreground mt-1">Unique items cataloged</p>
          </CardContent>
        </Card>

        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Historical Records</CardTitle>
            <Layers className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
              {stats.totalTransactions}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Quotes & purchases analyzed</p>
          </CardContent>
        </Card>

        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Job Order Items</CardTitle>
            <Briefcase className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-400">
              {stats.clientSalesCount}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Client sales & quoted materials</p>
          </CardContent>
        </Card>

        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Purchase Materials</CardTitle>
            <ShoppingCart className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400">
              {stats.purchaseCount}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Supplier purchase records</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Search & Filters Card */}
      <Card className="border border-border shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />
                Material Pricing Lookup
              </CardTitle>
              <CardDescription className="text-xs">
                Instant price lookup by material name, client name, or order reference number.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <Button
                size="sm"
                variant={sourceFilter === "ALL" ? "default" : "outline"}
                onClick={() => setSourceFilter("ALL")}
                className="text-xs h-8"
              >
                All ({fullCatalog.length})
              </Button>
              <Button
                size="sm"
                variant={sourceFilter === "JOB_ORDER" ? "default" : "outline"}
                onClick={() => setSourceFilter("JOB_ORDER")}
                className="text-xs h-8 gap-1"
              >
                <Briefcase className="h-3 w-3" />
                Client Sales
              </Button>
              <Button
                size="sm"
                variant={sourceFilter === "REQUISITION" ? "default" : "outline"}
                onClick={() => setSourceFilter("REQUISITION")}
                className="text-xs h-8 gap-1"
              >
                <ShoppingCart className="h-3 w-3" />
                Purchases
              </Button>
            </div>
          </div>

          <div className="pt-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search any material, tool, chemical, or service (e.g. 15 1/2 String Stab, Rhomboid, Gas, Oil)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-10 text-sm font-medium bg-background"
                autoFocus
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="border-t overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 text-[11px] uppercase tracking-wider font-semibold">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="min-w-[220px]">Material / Service Description</TableHead>
                  <TableHead className="w-28">Source</TableHead>
                  <TableHead className="w-40 text-right">Latest Unit Price</TableHead>
                  <TableHead className="w-48 text-right">Price Range (Min - Max)</TableHead>
                  <TableHead className="min-w-[170px]">Last Client / Vendor</TableHead>
                  <TableHead className="w-28 text-center">Last Date</TableHead>
                  <TableHead className="w-20 text-center">Usage</TableHead>
                  <TableHead className="w-32 text-right pr-4">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCatalog.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-12 text-muted-foreground">
                      <Database className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm font-medium">No material found matching &quot;{searchQuery}&quot;</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Try typing a partial name or check that the item was included in at least one Job Order or Requisition.
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCatalog.map((item, idx) => {
                    const isCopied = copiedPriceId === item.id;
                    return (
                      <TableRow key={item.id} className="hover:bg-muted/30 transition-colors">
                        <TableCell className="text-center font-mono text-xs text-muted-foreground">
                          {idx + 1}
                        </TableCell>

                        <TableCell>
                          <div className="font-semibold text-xs text-foreground line-clamp-2" title={item.displayName}>
                            {item.displayName}
                          </div>
                          {Object.keys(item.clientBreakdown).length > 1 && (
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium mt-0.5 inline-block">
                              ⚡ Multi-client pricing ({Object.keys(item.clientBreakdown).length} clients)
                            </span>
                          )}
                        </TableCell>

                        <TableCell>
                          {item.primarySource === "Both" ? (
                            <Badge variant="outline" className="text-[10px] bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300">
                              Sales &amp; Purchases
                            </Badge>
                          ) : item.primarySource === "Job Order" ? (
                            <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300">
                              Client Sale
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300">
                              Requisition
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                            {item.latestCurrency} {item.latestPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">
                            Ref: {item.latestReferenceNumber}
                          </div>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="font-mono text-xs text-foreground">
                            {item.latestCurrency} {item.minPrice.toLocaleString()} - {item.maxPrice.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            Avg: {item.latestCurrency} {item.avgPrice.toLocaleString()}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs font-medium text-foreground truncate max-w-[170px]" title={item.latestEntityName}>
                            {item.latestEntityName}
                          </div>
                        </TableCell>

                        <TableCell className="text-center whitespace-nowrap text-xs text-muted-foreground">
                          {item.latestDate ? (() => {
                            try {
                              return format(new Date(item.latestDate), "dd MMM yyyy");
                            } catch {
                              return "—";
                            }
                          })() : "—"}
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {item.totalUsageCount}x
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right pr-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                              title="Copy unit price to clipboard"
                              onClick={() => handleCopyPrice(item.latestPrice, item.id)}
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </Button>

                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                              onClick={() => setSelectedItemForHistory(item)}
                              title="View full client price breakdown and chronological history"
                            >
                              <History className="h-3 w-3 text-indigo-600" />
                              <span className="hidden lg:inline">History</span>
                            </Button>

                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              title="Exclude / hide this item from Data Center"
                              onClick={() => handleExcludeItem(item.id, item.displayName)}
                            >
                              <EyeOff className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Full Price Breakdown & History Dialog */}
      <Dialog open={Boolean(selectedItemForHistory)} onOpenChange={(open) => !open && setSelectedItemForHistory(null)}>
        <DialogContent className="w-full max-w-3xl max-h-[85vh] overflow-y-auto p-6">
          {selectedItemForHistory && (
            <>
              <DialogHeader className="text-left space-y-1">
                <div className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-indigo-600" />
                  <DialogTitle className="text-base font-bold text-foreground">
                    Price Intelligence: {selectedItemForHistory.displayName}
                  </DialogTitle>
                </div>
                <DialogDescription className="text-xs">
                  Full client pricing breakdown and audit timeline across {selectedItemForHistory.occurrences.length} historical order(s).
                </DialogDescription>
              </DialogHeader>

              {/* Quick Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <div className="p-2.5 rounded-lg border bg-muted/40">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Latest Price</span>
                  <span className="text-sm font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    {selectedItemForHistory.latestCurrency} {selectedItemForHistory.latestPrice.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-muted-foreground block truncate">
                    {selectedItemForHistory.latestEntityName}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg border bg-muted/40">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Lowest Quoted</span>
                  <span className="text-sm font-bold font-mono text-foreground">
                    {selectedItemForHistory.latestCurrency} {selectedItemForHistory.minPrice.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-muted-foreground block">Best Historical Rate</span>
                </div>

                <div className="p-2.5 rounded-lg border bg-muted/40">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Highest Quoted</span>
                  <span className="text-sm font-bold font-mono text-foreground">
                    {selectedItemForHistory.latestCurrency} {selectedItemForHistory.maxPrice.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-muted-foreground block">Peak Rate</span>
                </div>

                <div className="p-2.5 rounded-lg border bg-muted/40">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Average Price</span>
                  <span className="text-sm font-bold font-mono text-indigo-600 dark:text-indigo-400">
                    {selectedItemForHistory.latestCurrency} {selectedItemForHistory.avgPrice.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-muted-foreground block">Across all orders</span>
                </div>
              </div>

              {/* Client Breakdown Section */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Building className="h-3.5 w-3.5 text-indigo-600" />
                  Client-Specific Pricing Rates ({Object.keys(selectedItemForHistory.clientBreakdown).length})
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.values(selectedItemForHistory.clientBreakdown).map((client) => (
                    <div
                      key={client.clientName}
                      className="p-3 border rounded-lg bg-card space-y-1.5 shadow-2xs hover:border-indigo-400 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs text-foreground truncate max-w-[200px]" title={client.clientName}>
                          {client.clientName}
                        </span>
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {client.totalCount} order{client.totalCount > 1 ? "s" : ""}
                        </Badge>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Last Charged Rate</span>
                          <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                            {client.latestCurrency} {client.latestPrice.toLocaleString()}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-muted-foreground block">Spread</span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {client.minPrice === client.maxPrice
                              ? "Fixed Rate"
                              : `${client.minPrice.toLocaleString()} - ${client.maxPrice.toLocaleString()}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chronological Audit Timeline Table */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  Historical Order Transactions ({selectedItemForHistory.occurrences.length})
                </h4>

                <div className="border rounded-lg overflow-hidden max-h-[35vh] overflow-y-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 text-[10px] uppercase font-semibold">
                        <TableHead className="w-24">Date</TableHead>
                        <TableHead className="w-24">Order Ref</TableHead>
                        <TableHead>Client / Vendor</TableHead>
                        <TableHead className="w-16 text-center">Qty</TableHead>
                        <TableHead className="w-28 text-right">Unit Price</TableHead>
                        <TableHead className="w-28 text-right">Total Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedItemForHistory.occurrences.map((occ, oIdx) => (
                        <TableRow key={occ.id || oIdx} className="text-xs">
                          <TableCell className="text-muted-foreground whitespace-nowrap">
                            {occ.date ? (() => {
                              try {
                                return format(new Date(occ.date), "dd/MM/yyyy");
                              } catch {
                                return "—";
                              }
                            })() : "—"}
                          </TableCell>
                          <TableCell className="font-mono font-semibold text-foreground whitespace-nowrap">
                            {occ.referenceNumber}
                          </TableCell>
                          <TableCell className="font-medium truncate max-w-[150px]" title={occ.entityName}>
                            {occ.entityName}
                          </TableCell>
                          <TableCell className="text-center font-mono">
                            {occ.quantity}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {occ.currency} {occ.unitPrice.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">
                            {occ.currency} {(occ.unitPrice * occ.quantity).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <DialogFooter className="pt-3 border-t">
                <Button variant="default" onClick={() => setSelectedItemForHistory(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Excluded Items Management Dialog */}
      <Dialog open={isExclusionsDialogOpen} onOpenChange={setIsExclusionsDialogOpen}>
        <DialogContent className="w-full max-w-lg max-h-[80vh] flex flex-col p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <EyeOff className="h-5 w-5 text-rose-600" />
              <span>Manually Excluded Items ({excludedItemKeys.length})</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              These items were manually hidden from the Data Center catalog and suggestions. You can restore any item below.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-2 py-4">
            {excludedItemKeys.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground p-4">No items have been manually excluded.</p>
            ) : (
              excludedItemKeys.map((key) => (
                <div key={key} className="flex items-center justify-between p-2.5 rounded-md border bg-muted/20 text-xs">
                  <span className="font-medium text-foreground truncate max-w-[280px]">{key}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    onClick={() => handleRestoreItem(key)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Restore</span>
                  </Button>
                </div>
              ))
            )}
          </div>

          <DialogFooter className="pt-3 border-t flex items-center justify-between">
            {excludedItemKeys.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-rose-600 hover:bg-rose-50"
                onClick={() => {
                  setExcludedItemKeys([]);
                  if (typeof window !== "undefined") {
                    localStorage.removeItem("data_center_excluded_items");
                  }
                  toast({ title: "All Restored", description: "All excluded items restored." });
                }}
              >
                Restore All
              </Button>
            )}
            <Button variant="default" size="sm" onClick={() => setIsExclusionsDialogOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
