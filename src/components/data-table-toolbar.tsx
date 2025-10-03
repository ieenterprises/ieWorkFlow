
"use client"

import * as React from "react"
import { X, Trash2, Download } from "lucide-react"
import { Table } from "@tanstack/react-table"
import { DateRange } from "react-day-picker"
import { addDays, format } from "date-fns"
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
  filterColumn: string
  statuses?: { value: string, label: string }[]
  onDelete?: (selectedIds: string[]) => void
  children?: React.ReactNode
}

export function DataTableToolbar<TData extends {id: string}>({
  table,
  filterColumn,
  statuses = [],
  onDelete,
  children,
}: DataTableToolbarProps<TData>) {
  const isFiltered = table.getState().columnFilters.length > 0
  const [date, setDate] = React.useState<DateRange | undefined>({
    from: addDays(new Date(), -30),
    to: new Date(),
  })
  
  React.useEffect(() => {
    if (date?.from && date?.to) {
        table.setColumnFilters(prev => ([...prev.filter(f => f.id !== 'date'), {
            id: 'date',
            value: [date.from, date.to]
        }]));
    }
  }, [date, table]);

  const handleExport = () => {
    const dataToExport = table.getFilteredRowModel().rows.map(row => {
        const original = row.original as any;
        // Customize this to format your data for export
        return {
            ID: original.id,
            Date: format(new Date(original.date), 'yyyy-MM-dd'),
            'Job Order': original.jobOrderNumber,
            Description: original.description,
            'Requested By': original.requesterName,
            'Assigned To': original.assigneeName,
            'Total Cost': original.totalCost,
            Status: original.status
        }
    });
    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `requests_export_${new Date().toISOString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  return (
    <div className="flex items-center justify-between">
      <div className="flex flex-1 items-center space-x-2">
        <Input
          placeholder={`Filter by ${filterColumn}...`}
          value={(table.getColumn(filterColumn)?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn(filterColumn)?.setFilterValue(event.target.value)
          }
          className="h-8 w-[150px] lg:w-[250px]"
        />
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
        {table.getColumn("status") && statuses.length > 0 && (
          <DataTableFacetedFilter
            column={table.getColumn("status")}
            title="Status"
            options={statuses}
          />
        )}
        {isFiltered && (
          <Button
            variant="ghost"
            onClick={() => {
                table.resetColumnFilters();
                setDate(undefined);
            }}
            className="h-8 px-2 lg:px-3"
          >
            Reset
            <X className="ml-2 h-4 w-4" />
          </Button>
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
