
"use client"

import * as React from "react"
import { X, Trash2, Download } from "lucide-react"
import { Table } from "@tanstack/react-table"
import { DateRange } from "react-day-picker"
import { addDays, format, startOfDay } from "date-fns"
import Papa from "papaparse"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DataTableViewOptions } from "./data-table-view-options"
import { DataTableFacetedFilter } from "./data-table-faceted-filter"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar as CalendarIcon } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { cn } from "@/lib/utils"

interface DataTableToolbarProps<TData> {
  table: Table<TData>
  filterColumn?: string // Keep for backward compatibility, but make optional
  statuses?: { value: string, label: string }[]
  onDelete?: (selectedIds: string[]) => void
  children?: React.ReactNode
}

export function DataTableToolbar<TData extends {id: string}>({
  table,
  filterColumn, // No longer the primary way to filter
  statuses = [],
  onDelete,
  children,
}: DataTableToolbarProps<TData>) {
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: startOfDay(new Date(new Date().getFullYear(), 0, 1)), // Start of the current year
    to: new Date(),
  })
  
  React.useEffect(() => {
    // Check if the 'date' column exists before trying to access it
    const dateColumn = table.getAllColumns().find(c => c.id === 'date');
    if (dateColumn) {
        if (date?.from) {
            // Create a new Date object for 'to' if it's undefined
            const toDate = date.to ? new Date(date.to) : new Date(date.from);
            // Set the time to the end of the day
            toDate.setHours(23, 59, 59, 999);
            dateColumn.setFilterValue([date.from, toDate]);
        } else {
            // If date is cleared, remove the filter
            dateColumn.setFilterValue(undefined);
        }
    }
  }, [date, table]);

  const handleExport = () => {
    const dataToExport = table.getFilteredRowModel().rows.map(row => {
        const exportedRow: {[key: string]: any} = {};
        
        row.getVisibleCells().forEach(cell => {
            const column = cell.column;
            // Only export columns that can be hidden (i.e., data columns, not actions/select)
            if (column.getCanHide()) {
                const header = typeof column.columnDef.header === 'string'
                    ? column.columnDef.header
                    : column.id;
                exportedRow[header] = cell.getValue();
            }
        });

        return exportedRow;
    });

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `export_${new Date().toISOString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  
  const filterValue = filterColumn ? (table.getColumn(filterColumn)?.getFilterValue() as string) ?? "" : table.getState().globalFilter ?? '';
  const onFilterChange = filterColumn 
      ? (event: React.ChangeEvent<HTMLInputElement>) => table.getColumn(filterColumn)?.setFilterValue(event.target.value)
      : (event: React.ChangeEvent<HTMLInputElement>) => table.setGlobalFilter(event.target.value);

  const hasDateColumn = table.getAllColumns().some(c => c.id === 'date');

  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-1 items-center space-x-2">
        <Input
          placeholder={filterColumn ? `Filter by ${filterColumn}...` : "Search all columns..."}
          value={filterValue}
          onChange={onFilterChange}
          className="h-8 w-[150px] lg:w-[250px]"
        />
        {hasDateColumn && (
            <Popover>
                <PopoverTrigger asChild>
                <Button
                    id="date"
                    variant={"outline"}
                    className={cn(
                    "w-[260px] justify-start text-left font-normal h-8",
                    !date && "text-muted-foreground"
                    )}
                >
                    <CalendarIcon className="mr-2 h-4 w-4" />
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
                </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                    initialFocus
                    mode="range"
                    defaultMonth={date?.from}
                    selected={date}
                    onSelect={setDate}
                    numberOfMonths={2}
                />
                </PopoverContent>
            </Popover>
        )}
         {statuses.length > 0 && table.getColumn("status") && (
          <DataTableFacetedFilter
            column={table.getColumn("status")}
            title="Status"
            options={statuses}
          />
        )}
      </div>
      <div className="flex items-center space-x-2">
        {table.getFilteredSelectedRowModel().rows.length > 0 && onDelete && (
            <Button
                variant="destructive"
                size="sm"
                className="h-8"
                onClick={() => {
                    const selectedIds = table.getFilteredSelectedRowModel().rows.map(row => row.original.id);
                    onDelete(selectedIds);
                    table.resetRowSelection();
                }}
            >
                <Trash2 className="mr-2 h-4 w-4" /> Delete ({table.getFilteredSelectedRowModel().rows.length})
            </Button>
        )}
         <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={handleExport}
        >
            <Download className="mr-2 h-4 w-4" /> Export
        </Button>
        {children}
        <DataTableViewOptions table={table} />
      </div>
    </div>
  )
}
