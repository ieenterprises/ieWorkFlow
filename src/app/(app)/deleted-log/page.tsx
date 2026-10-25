"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy 
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useSettings } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import { 
  DeletedLogEntry, 
  isUserOwner, 
  restoreDeletedItem, 
  purgeDeletedItem 
} from "@/lib/deleted-log-utils";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
} from "@/components/ui/alert-dialog";
import { 
  Trash2, 
  RotateCcw, 
  Eye, 
  Search, 
  Filter, 
  ShieldAlert, 
  Briefcase, 
  ShoppingCart, 
  Warehouse, 
  ClipboardList, 
  Contact, 
  FileText, 
  BookUser, 
  Layers, 
  CheckCircle2, 
  Clock, 
  User as UserIcon,
  AlertTriangle,
  RefreshCw
} from "lucide-react";
import { format, formatDistanceToNow, isAfter, subDays, startOfDay } from "date-fns";

export default function DeletedLogPage() {
  const router = useRouter();
  const { loggedInUser, businessProfile } = useSettings();
  const { toast } = useToast();

  const [logs, setLogs] = useState<DeletedLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());

  // Dialog state for previewing full JSON / document details
  const [previewLog, setPreviewLog] = useState<DeletedLogEntry | null>(null);

  // Alert dialog state for single permanent deletion
  const [logToPurge, setLogToPurge] = useState<DeletedLogEntry | null>(null);

  // Alert dialog state for bulk permanent deletion
  const [isBulkPurgeOpen, setIsBulkPurgeOpen] = useState(false);

  // Processing state to disable buttons during async operations
  const [isActionProcessing, setIsActionProcessing] = useState(false);

  // 1. Strict Owner Access Guard
  const hasOwnerAccess = useMemo(() => {
    return isUserOwner(loggedInUser, businessProfile);
  }, [loggedInUser, businessProfile]);

  useEffect(() => {
    if (!loggedInUser) return;
    if (!hasOwnerAccess) {
      toast({
        title: "Access Denied",
        description: "The Deleted Log is strictly restricted to the Business Owner.",
        variant: "destructive",
      });
      router.replace("/dashboard");
    }
  }, [loggedInUser, hasOwnerAccess, router, toast]);

  // 2. Real-time Subscription to `deleted_logs`
  useEffect(() => {
    if (!loggedInUser || !hasOwnerAccess) {
      setIsLoading(false);
      return;
    }

    const businessId = loggedInUser.businessId;
    let q;

    if (loggedInUser.isSuperAdmin && !businessId) {
      q = query(collection(db, "deleted_logs"));
    } else if (businessId) {
      q = query(
        collection(db, "deleted_logs"),
        where("businessId", "==", businessId)
      );
    } else {
      setIsLoading(false);
      return;
    }

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: DeletedLogEntry[] = [];
        snapshot.forEach((docSnap) => {
          list.push({
            id: docSnap.id,
            ...(docSnap.data() as Omit<DeletedLogEntry, "id">),
          });
        });
        // Sort in memory by deletedAt descending (most recent first) - avoids composite index requirements
        list.sort((a, b) => {
          const timeA = a.deletedAt ? new Date(a.deletedAt).getTime() : 0;
          const timeB = b.deletedAt ? new Date(b.deletedAt).getTime() : 0;
          return timeB - timeA;
        });
        setLogs(list);
        setIsLoading(false);
      },
      (error) => {
        console.error("Error listening to deleted_logs:", error);
        toast({
          title: "Error Loading Deleted Log",
          description: error.message,
          variant: "destructive",
        });
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [loggedInUser, hasOwnerAccess, toast]);

  // 3. Filtered Records
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // Category filter
      if (categoryFilter !== "all") {
        if (categoryFilter === "job_orders" && log.collectionName !== "job_orders") return false;
        if (categoryFilter === "requests" && log.collectionName !== "requests") return false;
        if (categoryFilter === "inventory" && log.collectionName !== "inventory") return false;
        if (categoryFilter === "tasks" && log.collectionName !== "tasks") return false;
        if (categoryFilter === "clients" && log.collectionName !== "customers" && log.collectionName !== "suppliers") return false;
        if (categoryFilter === "daily_logs" && log.collectionName !== "daily_logs") return false;
        if (categoryFilter === "general_journal_ledger" && log.collectionName !== "general_journal_ledger") return false;
        if (categoryFilter === "contracts" && log.collectionName !== "contracts") return false;
        if (
          categoryFilter === "other" &&
          ["job_orders", "requests", "inventory", "tasks", "customers", "suppliers", "daily_logs", "general_journal_ledger", "contracts"].includes(log.collectionName)
        ) {
          return false;
        }
      }

      // Date filter
      if (dateFilter !== "all") {
        const deletedTime = new Date(log.deletedAt);
        const now = new Date();
        if (dateFilter === "today") {
          if (deletedTime < startOfDay(now)) return false;
        } else if (dateFilter === "7days") {
          if (deletedTime < subDays(now, 7)) return false;
        } else if (dateFilter === "30days") {
          if (deletedTime < subDays(now, 30)) return false;
        }
      }

      // Search term
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesTitle = log.title?.toLowerCase().includes(term);
        const matchesDesc = log.description?.toLowerCase().includes(term);
        const matchesId = log.originalId?.toLowerCase().includes(term);
        const matchesType = log.itemType?.toLowerCase().includes(term);
        const matchesUser = log.deletedByUserName?.toLowerCase().includes(term);
        const matchesEmail = log.deletedByUserEmail?.toLowerCase().includes(term);

        if (!matchesTitle && !matchesDesc && !matchesId && !matchesType && !matchesUser && !matchesEmail) {
          return false;
        }
      }

      return true;
    });
  }, [logs, categoryFilter, dateFilter, searchTerm]);

  // 4. KPI Metrics Calculation
  const metrics = useMemo(() => {
    const total = logs.length;
    const jobOrders = logs.filter((l) => l.collectionName === "job_orders").length;
    const requests = logs.filter((l) => l.collectionName === "requests").length;
    const inventory = logs.filter((l) => l.collectionName === "inventory").length;
    const tasks = logs.filter((l) => l.collectionName === "tasks").length;
    const others = total - (jobOrders + requests + inventory + tasks);

    return { total, jobOrders, requests, inventory, tasks, others };
  }, [logs]);

  // 5. Selection Handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedLogIds(new Set(filteredLogs.map((l) => l.id)));
    } else {
      setSelectedLogIds(new Set());
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // 6. Restore Handler (Single Item)
  const handleRestoreItem = async (log: DeletedLogEntry) => {
    setIsActionProcessing(true);
    try {
      const res = await restoreDeletedItem(log);
      if (res.success) {
        // Immediately vanish from Deleted Log view
        setLogs((prev) => prev.filter((item) => item.id !== log.id));
        setSelectedLogIds((prev) => {
          const next = new Set(prev);
          next.delete(log.id);
          return next;
        });
        toast({
          title: "Restored Successfully",
          description: `"${log.title}" has been restored back to ${log.itemType} and all connected pages.`,
        });
      } else {
        throw new Error(res.error);
      }
    } catch (err: any) {
      console.error("Restore failed:", err);
      toast({
        title: "Restore Failed",
        description: err.message || "Could not restore the item.",
        variant: "destructive",
      });
    } finally {
      setIsActionProcessing(false);
    }
  };

  // 7. Bulk Restore
  const handleBulkRestore = async () => {
    if (selectedLogIds.size === 0) return;
    setIsActionProcessing(true);
    const targetLogs = logs.filter((l) => selectedLogIds.has(l.id));

    let successCount = 0;
    let failCount = 0;
    const restoredIds = new Set<string>();

    for (const log of targetLogs) {
      const res = await restoreDeletedItem(log);
      if (res.success) {
        successCount++;
        restoredIds.add(log.id);
      } else {
        failCount++;
      }
    }

    // Immediately vanish restored records from local list
    setLogs((prev) => prev.filter((item) => !restoredIds.has(item.id)));
    setIsActionProcessing(false);
    setSelectedLogIds(new Set());

    if (failCount === 0) {
      toast({
        title: "Bulk Restoration Complete",
        description: `Successfully restored ${successCount} item(s) back to their respective pages.`,
      });
    } else {
      toast({
        title: "Restoration Partial",
        description: `Restored ${successCount} item(s). Failed to restore ${failCount} item(s).`,
        variant: "destructive",
      });
    }
  };

  // 8. Permanent Purge (Single Item)
  const handleConfirmPurge = async () => {
    if (!logToPurge) return;
    setIsActionProcessing(true);
    try {
      const res = await purgeDeletedItem(logToPurge.id);
      if (res.success) {
        setLogs((prev) => prev.filter((item) => item.id !== logToPurge.id));
        setSelectedLogIds((prev) => {
          const next = new Set(prev);
          next.delete(logToPurge.id);
          return next;
        });
        toast({
          title: "Permanently Purged",
          description: `"${logToPurge.title}" has been permanently erased from the Deleted Log.`,
        });
      } else {
        throw new Error(res.error);
      }
    } catch (err: any) {
      console.error("Purge failed:", err);
      toast({
        title: "Purge Failed",
        description: err.message || "Could not permanently erase item.",
        variant: "destructive",
      });
    } finally {
      setIsActionProcessing(false);
      setLogToPurge(null);
    }
  };

  // 9. Bulk Permanent Purge
  const handleConfirmBulkPurge = async () => {
    if (selectedLogIds.size === 0) return;
    setIsActionProcessing(true);
    const idsToPurge = Array.from(selectedLogIds);

    let successCount = 0;
    const purgedIds = new Set<string>();
    for (const id of idsToPurge) {
      const res = await purgeDeletedItem(id);
      if (res.success) {
        successCount++;
        purgedIds.add(id);
      }
    }

    setLogs((prev) => prev.filter((item) => !purgedIds.has(item.id)));
    setIsActionProcessing(false);
    setIsBulkPurgeOpen(false);
    setSelectedLogIds(new Set());

    toast({
      title: "Permanently Purged",
      description: `Permanently removed ${successCount} item(s) from the Deleted Log.`,
    });
  };

  // Helper for collection icons
  const getCollectionIcon = (collectionName: string) => {
    switch (collectionName) {
      case "job_orders":
        return <Briefcase className="w-4 h-4 text-blue-600" />;
      case "requests":
        return <ShoppingCart className="w-4 h-4 text-amber-600" />;
      case "inventory":
        return <Warehouse className="w-4 h-4 text-emerald-600" />;
      case "tasks":
        return <ClipboardList className="w-4 h-4 text-purple-600" />;
      case "customers":
      case "suppliers":
        return <Contact className="w-4 h-4 text-sky-600" />;
      case "daily_logs":
      case "contracts":
        return <FileText className="w-4 h-4 text-indigo-600" />;
      case "general_journal_ledger":
        return <BookUser className="w-4 h-4 text-orange-600" />;
      default:
        return <Layers className="w-4 h-4 text-slate-600" />;
    }
  };

  // Unauthorized view
  if (!hasOwnerAccess) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center p-6">
        <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center text-red-600">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-800">Owner Access Required</h1>
        <p className="text-muted-foreground max-w-md">
          The Deleted Log is strictly restricted to the Business Owner. Other accounts do not have permission to view or restore deleted platform records.
        </p>
        <Button onClick={() => router.push("/dashboard")}>Return to Dashboard</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        title="Deleted Log"
        description="Owner-only audit and recycle log. View, inspect, and restore any records or files deleted from anywhere across the web application."
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
        <Card className="border-l-4 border-l-slate-600 shadow-sm">
          <CardHeader className="p-3 md:p-4 pb-1">
            <CardDescription className="text-xs uppercase font-semibold">Total In Trash</CardDescription>
            <CardTitle className="text-2xl font-bold">{metrics.total}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0 text-xs text-muted-foreground">
            All deleted records
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-blue-600 shadow-sm">
          <CardHeader className="p-3 md:p-4 pb-1">
            <CardDescription className="text-xs uppercase font-semibold">Job Orders</CardDescription>
            <CardTitle className="text-2xl font-bold text-blue-600">{metrics.jobOrders}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0 text-xs text-muted-foreground">
            Repair & rental orders
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-600 shadow-sm">
          <CardHeader className="p-3 md:p-4 pb-1">
            <CardDescription className="text-xs uppercase font-semibold">Requests / PO</CardDescription>
            <CardTitle className="text-2xl font-bold text-amber-600">{metrics.requests}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0 text-xs text-muted-foreground">
            Requisitions & stock items
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-emerald-600 shadow-sm">
          <CardHeader className="p-3 md:p-4 pb-1">
            <CardDescription className="text-xs uppercase font-semibold">Inventory</CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600">{metrics.inventory}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0 text-xs text-muted-foreground">
            Stock catalog items
          </CardContent>
        </Card>

        <Card className="col-span-2 md:col-span-1 border-l-4 border-l-purple-600 shadow-sm">
          <CardHeader className="p-3 md:p-4 pb-1">
            <CardDescription className="text-xs uppercase font-semibold">Tasks & Others</CardDescription>
            <CardTitle className="text-2xl font-bold text-purple-600">{metrics.tasks + metrics.others}</CardTitle>
          </CardHeader>
          <CardContent className="p-3 md:p-4 pt-0 text-xs text-muted-foreground">
            Tasks, clients, logs & ledger
          </CardContent>
        </Card>
      </div>

      {/* Filter and Action Bar */}
      <Card className="shadow-sm">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search deleted records by title, ID, deleted by..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Filter Dropdowns */}
            <div className="flex items-center gap-2">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[160px] md:w-[190px]">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  <SelectItem value="job_orders">Job Orders</SelectItem>
                  <SelectItem value="requests">Requests / Requisitions</SelectItem>
                  <SelectItem value="inventory">Inventory Items</SelectItem>
                  <SelectItem value="tasks">Tasks</SelectItem>
                  <SelectItem value="clients">Clients & Suppliers</SelectItem>
                  <SelectItem value="daily_logs">Daily Dump / Logs</SelectItem>
                  <SelectItem value="general_journal_ledger">Journal Ledger</SelectItem>
                  <SelectItem value="contracts">Contracts</SelectItem>
                  <SelectItem value="other">Other Records</SelectItem>
                </SelectContent>
              </Select>

              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger className="w-[130px] md:w-[150px]">
                  <SelectValue placeholder="All Time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="7days">Past 7 Days</SelectItem>
                  <SelectItem value="30days">Past 30 Days</SelectItem>
                </SelectContent>
              </Select>

              {(searchTerm || categoryFilter !== "all" || dateFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchTerm("");
                    setCategoryFilter("all");
                    setDateFilter("all");
                  }}
                  className="text-xs"
                >
                  Reset
                </Button>
              )}
            </div>
          </div>

          {/* Bulk Selection Bar */}
          {selectedLogIds.size > 0 && (
            <div className="flex items-center justify-between p-2.5 bg-muted/60 rounded-md border border-muted text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="font-semibold">
                  {selectedLogIds.size} Selected
                </Badge>
                <span className="text-muted-foreground hidden sm:inline text-xs">
                  Apply batch operations to selected deleted items
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleBulkRestore}
                  disabled={isActionProcessing}
                  className="text-emerald-700 border-emerald-300 hover:bg-emerald-50 h-8 gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Selected</span>
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setIsBulkPurgeOpen(true)}
                  disabled={isActionProcessing}
                  className="h-8 gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Purge Selected</span>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Content: Desktop Table & Mobile Cards */}
      <Card className="shadow-sm overflow-hidden">
        <CardHeader className="p-4 border-b bg-muted/20 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">
              Deleted Items Log ({filteredLogs.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Restoring any item immediately returns it to its original collection and all connected desks.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-12 gap-3 text-muted-foreground">
              <RefreshCw className="w-6 h-6 animate-spin text-primary" />
              <p className="text-sm">Loading deleted records...</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                <Trash2 className="w-6 h-6" />
              </div>
              <p className="font-semibold text-slate-700">Trash is Empty</p>
              <p className="text-xs text-muted-foreground max-w-sm">
                No deleted records found matching your filters. When items are deleted from Job Orders, Requests, Inventory, Workshop, or other pages, they will appear here.
              </p>
            </div>
          ) : (
            <>
              {/* DESKTOP TABLE VIEW (hidden on phone, visible on md and up) */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[40px] text-center">
                        <Checkbox
                          checked={
                            filteredLogs.length > 0 &&
                            selectedLogIds.size === filteredLogs.length
                          }
                          onCheckedChange={handleSelectAll}
                          aria-label="Select all"
                        />
                      </TableHead>
                      <TableHead>Record / Title</TableHead>
                      <TableHead>Category / Type</TableHead>
                      <TableHead>Original Ref ID</TableHead>
                      <TableHead>Deleted At</TableHead>
                      <TableHead>Deleted By</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.map((log) => {
                      const isSelected = selectedLogIds.has(log.id);
                      let formattedDate = "";
                      let relativeDate = "";
                      try {
                        const d = new Date(log.deletedAt);
                        formattedDate = format(d, "MMM d, yyyy h:mm a");
                        relativeDate = formatDistanceToNow(d, { addSuffix: true });
                      } catch (e) {
                        formattedDate = log.deletedAt || "N/A";
                      }

                      return (
                        <TableRow
                          key={log.id}
                          className={isSelected ? "bg-muted/40" : ""}
                        >
                          <TableCell className="text-center">
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => handleToggleSelect(log.id)}
                              aria-label={`Select ${log.title}`}
                            />
                          </TableCell>
                          <TableCell className="max-w-[320px]">
                            <div className="flex items-start gap-2.5">
                              <div className="mt-0.5 p-1.5 rounded bg-muted">
                                {getCollectionIcon(log.collectionName)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-sm truncate text-slate-900" title={log.title}>
                                  {log.title}
                                </p>
                                {log.description && (
                                  <p className="text-xs text-muted-foreground truncate" title={log.description}>
                                    {log.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs font-normal">
                              {log.itemType}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                              {log.originalId}
                            </code>
                          </TableCell>
                          <TableCell>
                            <div className="text-xs">
                              <div className="font-medium text-slate-700">{formattedDate}</div>
                              <div className="text-muted-foreground text-[11px]">{relativeDate}</div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5 text-xs">
                              <UserIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                              <span className="truncate max-w-[120px]" title={log.deletedByUserName || "User"}>
                                {log.deletedByUserName || "System User"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {/* Inspect button */}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setPreviewLog(log)}
                                title="Inspect Record Data"
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="w-4 h-4 text-slate-600" />
                              </Button>

                              {/* Restore button */}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleRestoreItem(log)}
                                disabled={isActionProcessing}
                                title="Restore to original page"
                                className="h-8 gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50 px-2.5"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span className="text-xs font-medium">Restore</span>
                              </Button>

                              {/* Permanently Delete button */}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setLogToPurge(log)}
                                disabled={isActionProcessing}
                                title="Permanently delete from Trash"
                                className="h-8 w-8 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* MOBILE CARDS VIEW (optimized for phone resolutions) */}
              <div className="md:hidden divide-y">
                {filteredLogs.map((log) => {
                  const isSelected = selectedLogIds.has(log.id);
                  let formattedDate = "";
                  let relativeDate = "";
                  try {
                    const d = new Date(log.deletedAt);
                    formattedDate = format(d, "MMM d, yyyy h:mm a");
                    relativeDate = formatDistanceToNow(d, { addSuffix: true });
                  } catch (e) {
                    formattedDate = log.deletedAt || "N/A";
                  }

                  return (
                    <div
                      key={log.id}
                      className={`p-3.5 flex flex-col gap-2.5 ${isSelected ? "bg-muted/40" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => handleToggleSelect(log.id)}
                            className="mt-1"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {getCollectionIcon(log.collectionName)}
                              <Badge variant="outline" className="text-[11px] py-0 px-1.5">
                                {log.itemType}
                              </Badge>
                            </div>
                            <p className="font-semibold text-sm text-slate-900 mt-0.5 break-words">
                              {log.title}
                            </p>
                          </div>
                        </div>

                        {/* Mobile quick action buttons (icons only) */}
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPreviewLog(log)}
                            className="h-8 w-8 p-0"
                            title="Inspect"
                          >
                            <Eye className="w-4 h-4 text-slate-600" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRestoreItem(log)}
                            disabled={isActionProcessing}
                            className="h-8 w-8 p-0 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                            title="Restore"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setLogToPurge(log)}
                            disabled={isActionProcessing}
                            className="h-8 w-8 p-0 text-red-600 hover:bg-red-50"
                            title="Permanently Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      {log.description && (
                        <p className="text-xs text-muted-foreground pl-6">
                          {log.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pl-6 border-t pt-2 mt-1">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{relativeDate}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <UserIcon className="w-3 h-3" />
                          <span className="truncate max-w-[140px]">{log.deletedByUserName || "User"}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* INSPECT RECORD DIALOG */}
      <Dialog open={Boolean(previewLog)} onOpenChange={(open) => !open && setPreviewLog(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              {previewLog && getCollectionIcon(previewLog.collectionName)}
              <span>Inspect Deleted Record</span>
            </DialogTitle>
            <DialogDescription>
              Review document properties and raw snapshot data before restoring.
            </DialogDescription>
          </DialogHeader>

          {previewLog && (
            <div className="space-y-4 overflow-y-auto flex-1 pr-1 text-sm">
              <div className="grid grid-cols-2 gap-3 p-3 bg-muted/40 rounded-lg text-xs">
                <div>
                  <span className="text-muted-foreground">Title:</span>
                  <p className="font-semibold text-slate-800">{previewLog.title}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Original Collection:</span>
                  <p className="font-semibold text-slate-800">
                    <code className="bg-muted px-1.5 py-0.5 rounded">{previewLog.collectionName}</code>
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Original Document ID:</span>
                  <p className="font-semibold text-slate-800">
                    <code className="bg-muted px-1.5 py-0.5 rounded">{previewLog.originalId}</code>
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Deleted At:</span>
                  <p className="font-semibold text-slate-800">
                    {previewLog.deletedAt ? format(new Date(previewLog.deletedAt), "PPpp") : "N/A"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Deleted By:</span>
                  <p className="font-semibold text-slate-800">
                    {previewLog.deletedByUserName} {previewLog.deletedByUserEmail ? `(${previewLog.deletedByUserEmail})` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Business ID:</span>
                  <p className="font-semibold text-slate-800 truncate">{previewLog.businessId || "N/A"}</p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-1.5">
                  Raw Document Snapshot (Restorable Payload)
                </h4>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-xs overflow-x-auto max-h-[300px]">
                  {JSON.stringify(previewLog.data, null, 2)}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setPreviewLog(null)}>
              Close
            </Button>
            {previewLog && (
              <Button
                onClick={() => {
                  const target = previewLog;
                  setPreviewLog(null);
                  handleRestoreItem(target);
                }}
                disabled={isActionProcessing}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restore This Record</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SINGLE PURGE CONFIRMATION ALERT DIALOG */}
      <AlertDialog open={Boolean(logToPurge)} onOpenChange={(open) => !open && setLogToPurge(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Permanently Delete Record?</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete <strong>&quot;{logToPurge?.title}&quot;</strong>?
              <br /><br />
              <span className="text-red-500 font-semibold">Warning:</span> This will permanently erase this record from the Deleted Log and it will no longer be restorable.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isActionProcessing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmPurge}
              disabled={isActionProcessing}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Permanently Erase
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* BULK PURGE CONFIRMATION ALERT DIALOG */}
      <AlertDialog open={isBulkPurgeOpen} onOpenChange={setIsBulkPurgeOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Permanently Delete {selectedLogIds.size} Records?</span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently erase the selected <strong>{selectedLogIds.size}</strong> record(s) from the Deleted Log?
              <br /><br />
              <span className="text-red-500 font-semibold">Warning:</span> Once purged, these records cannot be recovered or restored back to the web application.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isActionProcessing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmBulkPurge}
              disabled={isActionProcessing}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Permanently Erase Selected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
