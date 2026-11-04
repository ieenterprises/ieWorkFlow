
"use client"

import * as React from "react"
import { X, Trash2, Download, Loader2, GitMerge, Pin, PinOff } from "lucide-react"
import { Table } from "@tanstack/react-table"
import { DateRange } from "react-day-picker"
import { format, startOfMonth, endOfMonth } from "date-fns"
import Papa from "papaparse"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DataTableViewOptions } from "./data-table-view-options"
import { DataTableFacetedFilter } from "./data-table-faceted-filter"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar as CalendarIcon } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage"
import { useSettings } from "@/hooks/use-settings"
import { useRouter, usePathname } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

interface DataTableToolbarProps<TData> {
  table?: Table<TData>
  filterColumn?: string
  statusesFilterColumn?: string
  statuses?: { value: string, label: string }[]
  onDelete?: (selectedIds: string[]) => void
  deleteActionLabel?: string;
  onMerge?: (selectedRows: TData[]) => void;
  mergeActionLabel?: string;
  hideExport?: boolean;
  dateRangeStorageKey?: string;
  children?: React.ReactNode
}

export function DataTableToolbar<TData extends {id: string}>({
  table,
  filterColumn,
  statusesFilterColumn,
  statuses = [],
  onDelete,
  deleteActionLabel = "Delete",
  onMerge,
  mergeActionLabel = "Merge Selected",
  hideExport = false,
  dateRangeStorageKey,
  children,
}: DataTableToolbarProps<TData>) {
  const { loggedInUser } = useSettings();
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();
  const [isExporting, setIsExporting] = React.useState(false);
  if (!table) return null;
  const hasDateColumn = table.getAllColumns().some(c => c.id === 'date');


  const storageKey = dateRangeStorageKey || `ieworkflow_pinned_date_${(pathname || 'default').replace(/[^a-zA-Z0-9]/g, '_')}`;
  const pinKey = `${storageKey}_pinned`;
  const rangeKey = `${storageKey}_range`;

  const [isDatePinned, setIsDatePinned] = React.useState<boolean>(false);

  const [date, setDate] = React.useState<DateRange | undefined>(() => 
    hasDateColumn ? {
      from: startOfMonth(new Date()),
      to: endOfMonth(new Date()),
    } : undefined
  );

  // Restore pinned date range across page refreshes
  React.useEffect(() => {
    if (!hasDateColumn) return;
    try {
      const isPinned = localStorage.getItem(pinKey) === 'true';
      const savedRange = localStorage.getItem(rangeKey);
      if (isPinned && savedRange) {
        const parsed = JSON.parse(savedRange);
        if (parsed.from) {
          setDate({
            from: new Date(parsed.from),
            to: parsed.to ? new Date(parsed.to) : undefined,
          });
          setIsDatePinned(true);
        }
      }
    } catch (e) {
      console.error("Error restoring pinned date in toolbar:", e);
    }
  }, [hasDateColumn, pinKey, rangeKey]);

  const togglePinDateRange = () => {
    if (isDatePinned) {
      try {
        localStorage.removeItem(pinKey);
        localStorage.removeItem(rangeKey);
      } catch (e) {}
      setIsDatePinned(false);
      setDate({
        from: startOfMonth(new Date()),
        to: endOfMonth(new Date()),
      });
      toast({
        title: "Date Range Unlocked",
        description: "Returned to current month default.",
      });
    } else {
      if (!date?.from) {
        toast({
          title: "No Date Range Selected",
          description: "Please pick a date range first before pinning.",
          variant: "destructive",
        });
        return;
      }
      try {
        localStorage.setItem(pinKey, 'true');
        localStorage.setItem(rangeKey, JSON.stringify({
          from: date.from.toISOString(),
          to: date.to ? date.to.toISOString() : undefined,
        }));
      } catch (e) {}
      setIsDatePinned(true);
      toast({
        title: "Date Range Pinned & Locked",
        description: "This date range will stay locked across refreshes until unlocked.",
      });
    }
  };

  const handleDateSelect = (newDate: DateRange | undefined) => {
    setDate(newDate);
    if (isDatePinned && newDate?.from) {
      try {
        localStorage.setItem(rangeKey, JSON.stringify({
          from: newDate.from.toISOString(),
          to: newDate.to ? newDate.to.toISOString() : undefined,
        }));
      } catch (e) {}
    }
  };
  
  React.useEffect(() => {
    if (hasDateColumn) {
      const dateColumn = table.getColumn("date");
      if (dateColumn) {
          if (date?.from) {
              const fromDate = new Date(date.from);
              fromDate.setHours(0, 0, 0, 0);
              const toDate = date.to ? new Date(date.to) : new Date(date.from);
              toDate.setHours(23, 59, 59, 999);
              dateColumn.setFilterValue([fromDate, toDate]);
          } else {
              dateColumn.setFilterValue(undefined);
          }
      }
    }
  }, [date, table, hasDateColumn]);

  const handleExport = async () => {
    if (!loggedInUser?.businessId) {
        toast({ title: "Error", description: "Could not identify business to save the export.", variant: "destructive" });
        return;
    }
    setIsExporting(true);

    const dataToExport = table.getFilteredRowModel().rows.map(row => {
        const exportedRow: {[key: string]: any} = {};
        
        row.getVisibleCells().forEach(cell => {
            const column = cell.column;
            // Only export columns that are not actions or selections
            if (column.id !== 'actions' && column.id !== 'select') {
                const header = typeof column.columnDef.header === 'string'
                    ? column.columnDef.header
                    : column.id;
                
                let value = cell.getValue();

                if (typeof value === 'string' && /^\D\d/.test(value)) {
                    // This regex checks if the string starts with a non-digit followed by a digit.
                    // This is a simple way to guess it's a currency string.
                    // It then attempts to parse the number out of it.
                    const numericPart = value.replace(/[^\d.-]/g, '');
                    const parsedNumber = parseFloat(numericPart);
                    if (!isNaN(parsedNumber)) {
                        value = parsedNumber;
                    }
                }

                exportedRow[header] = value;
            }
        });

        return exportedRow;
    });

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const fileName = `export_${new Date().toISOString().split('T')[0]}.csv`;
    const filePath = `generated_documents/${fileName}`;

    try {
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
        const url = await getPublicUrl(loggedInUser.businessId, filePath);

        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');

    } catch (error: any) {
        toast({ title: "Export Failed", description: error.message, variant: "destructive" });
    } finally {
        setIsExporting(false);
    }
  }
  
  const filterValue = filterColumn ? (table.getColumn(filterColumn)?.getFilterValue() as string) ?? "" : table.getState().globalFilter ?? '';
  const onFilterChange = filterColumn 
      ? (event: React.ChangeEvent<HTMLInputElement>) => table.getColumn(filterColumn)?.setFilterValue(event.target.value)
      : (event: React.ChangeEvent<HTMLInputElement>) => table.setGlobalFilter(event.target.value);

  const statusColumn = statusesFilterColumn ? table.getColumn(statusesFilterColumn) : undefined;


  return (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <div className="flex flex-1 items-center space-x-2 min-w-0 flex-wrap sm:flex-nowrap gap-y-2">
        <Input
          placeholder={filterColumn ? `Filter by ${filterColumn}...` : "Search all columns..."}
          value={filterValue}
          onChange={onFilterChange}
          className="h-8 w-full sm:w-[150px] lg:w-[250px]"
        />
        {hasDateColumn && (
          <div className="flex items-center gap-1">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  id="date"
                  variant={"outline"}
                  className={cn(
                    "w-auto lg:w-[260px] justify-start text-left font-normal h-8",
                    !date && "text-muted-foreground",
                    isDatePinned && "border-amber-500/60 bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 font-medium"
                  )}
                  title={date?.from ? (date.to ? `${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")}` : format(date.from, "LLL dd, y")) : "Pick a date"}
                >
                  <CalendarIcon className={cn("mr-0 lg:mr-2 h-4 w-4 shrink-0", isDatePinned && "text-amber-600")} />
                  <span className="hidden lg:inline truncate">
                    {date?.from ? (
                      date.to ? (
                        <>
                          {format(date.from, "LLL dd, y")} -{" "}
                          {format(date.to, "LLL dd, y")}
                        </>
                      ) : (
                        format(date.from, "LLL dd, y")
                      )
                    ) : (
                      <span>Pick a date</span>
                    )}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <div className="p-2 border-b flex items-center justify-between bg-muted/30">
                  <span className="text-xs font-medium text-muted-foreground">Filter by Date</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={isDatePinned ? "default" : "outline"}
                    className={cn(
                      "h-7 text-xs gap-1.5",
                      isDatePinned && "bg-amber-600 hover:bg-amber-700 text-white"
                    )}
                    onClick={togglePinDateRange}
                  >
                    {isDatePinned ? (
                      <>
                        <Pin className="h-3.5 w-3.5 fill-current rotate-45" />
                        <span>Pinned (Locked)</span>
                      </>
                    ) : (
                      <>
                        <PinOff className="h-3.5 w-3.5" />
                        <span>Pin Date</span>
                      </>
                    )}
                  </Button>
                </div>
                <Calendar
                  initialFocus
                  mode="range"
                  defaultMonth={date?.from}
                  selected={date}
                  onSelect={handleDateSelect}
                  numberOfMonths={2}
                />
              </PopoverContent>
            </Popover>
            <Button
              type="button"
              variant={isDatePinned ? "default" : "outline"}
              size="icon"
              className={cn(
                "h-8 w-8 shrink-0 transition-colors",
                isDatePinned
                  ? "bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={togglePinDateRange}
              title={
                isDatePinned
                  ? "Date range is locked/pinned. Stays on refresh. Click to unlock & return to current month."
                  : "Pin this date range so it does not reset on page refresh"
              }
            >
              {isDatePinned ? (
                <Pin className="h-3.5 w-3.5 fill-current rotate-45" />
              ) : (
                <PinOff className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        )}
         {statuses.length > 0 && statusColumn && (
          <DataTableFacetedFilter
            column={statusColumn}
            title="Status"
            options={statuses}
          />
        )}
      </div>
      <div className="flex items-center space-x-2">
        {table.getFilteredSelectedRowModel().rows.length >= 2 && onMerge && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-0 lg:gap-1.5 bg-indigo-50 border-indigo-300 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-700 font-medium"
            onClick={() => {
              const selected = table.getFilteredSelectedRowModel().rows.map(row => row.original);
              onMerge(selected);
            }}
            title={`${mergeActionLabel} (${table.getFilteredSelectedRowModel().rows.length})`}
          >
            <GitMerge className="h-4 w-4 text-indigo-600" />
            <span className="hidden lg:inline">
              {mergeActionLabel} ({table.getFilteredSelectedRowModel().rows.length})
            </span>
          </Button>
        )}
        {table.getFilteredSelectedRowModel().rows.length > 0 && onDelete && (
            <Button
                variant={deleteActionLabel === "Delete" ? "destructive" : "default"}
                size="sm"
                className="h-8 gap-0 lg:gap-1.5"
                onClick={() => {
                    const selectedIds = table.getFilteredSelectedRowModel().rows.map(row => row.original.id);
                    onDelete(selectedIds);
                    table.resetRowSelection();
                }}
                title={`${deleteActionLabel} (${table.getFilteredSelectedRowModel().rows.length})`}
            >
                {deleteActionLabel === "Delete" && <Trash2 className="h-4 w-4" />}
                <span className="hidden lg:inline">
                  {deleteActionLabel} ({table.getFilteredSelectedRowModel().rows.length})
                </span>
            </Button>
        )}
        {children}
        {!hideExport && (
          <Button onClick={handleExport} variant="outline" size="sm" className="h-8" disabled={isExporting} title="Export">
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin mr-0 lg:mr-2" /> : <Download className="h-4 w-4 mr-0 lg:mr-2" />}
              <span className="hidden lg:inline">Export</span>
          </Button>
        )}
        <DataTableViewOptions table={table} />
      </div>
    </div>
  )
}

    