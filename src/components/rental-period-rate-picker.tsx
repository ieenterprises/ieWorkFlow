"use client";

import { useState, useEffect } from "react";
import { format } from "date-fns";
import { CalendarIcon, X, Clock } from "lucide-react";
import { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

export interface RentalPeriodRatePickerProps {
    startDate?: string;
    endDate?: string;
    rentalDays?: number;
    ratePerDay?: number;
    currency?: string;
    onRangeChange: (startDate: string, endDate: string, days: number) => void;
    onRateChange: (rate: number) => void;
    className?: string;
}

export function calculateRentalDays(start?: string, end?: string): number {
    if (!start || !end) return 0;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays >= 0 ? diffDays + 1 : 1);
}

export function RentalPeriodRatePicker({
    startDate,
    endDate,
    rentalDays,
    ratePerDay,
    currency = "₦",
    onRangeChange,
    onRateChange,
    className,
}: RentalPeriodRatePickerProps) {
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);

    const hasSpecifiedDays = typeof rentalDays === 'number' && rentalDays > 0;
    const computedDays = hasSpecifiedDays ? rentalDays : calculateRentalDays(startDate, endDate);
    const hasKnownDuration = Boolean(hasSpecifiedDays && endDate);

    const [isCalendarOn, setIsCalendarOn] = useState<boolean>(hasKnownDuration);

    useEffect(() => {
        setIsCalendarOn(Boolean(typeof rentalDays === 'number' && rentalDays > 0 && endDate));
    }, [rentalDays, endDate]);

    const fromDate = startDate ? new Date(startDate.includes('T') ? startDate : `${startDate}T00:00:00`) : undefined;
    const toDate = endDate ? new Date(endDate.includes('T') ? endDate : `${endDate}T00:00:00`) : undefined;

    const validFrom = fromDate && !isNaN(fromDate.getTime()) ? fromDate : undefined;
    const validTo = toDate && !isNaN(toDate.getTime()) ? toDate : undefined;

    const handleToggleCalendar = (checked: boolean) => {
        setIsCalendarOn(checked);
        if (!checked) {
            // User turned OFF the calendar -> open-ended / unknown duration, days is 0 (blank)
            onRangeChange(startDate || "", "", 0);
            setIsCalendarOpen(false);
        } else {
            // User turned ON the calendar -> default to today (1 day) so they can pick dates
            const todayStr = format(new Date(), "yyyy-MM-dd");
            const start = startDate || todayStr;
            const end = endDate || start;
            const days = calculateRentalDays(start, end) || 1;
            onRangeChange(start, end, days);
        }
    };

    const handleSelectRange = (range: DateRange | undefined) => {
        if (!range?.from) {
            onRangeChange("", "", 0);
            return;
        }
        const startStr = format(range.from, "yyyy-MM-dd");
        if (range.to) {
            const endStr = format(range.to, "yyyy-MM-dd");
            const days = calculateRentalDays(startStr, endStr);
            onRangeChange(startStr, endStr, days);
            setIsCalendarOpen(false);
        } else {
            // Only start date picked, user hasn't chosen end date yet
            onRangeChange(startStr, startStr, 1);
        }
    };

    const handleSetTodayOnly = () => {
        const todayStr = format(new Date(), "yyyy-MM-dd");
        onRangeChange(todayStr, todayStr, 1);
        setIsCalendarOpen(false);
    };

    return (
        <div className={cn("space-y-3 p-3.5 border rounded-lg bg-muted/20 shadow-xs", className)}>
            {/* Header: Title, State Badge & Toggle Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                <div className="flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-primary" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                        Rental Period & Rate
                    </span>
                    {isCalendarOn && computedDays > 0 ? (
                        <Badge variant="outline" className="text-xs font-bold text-primary border-primary/30 bg-primary/5">
                            {computedDays} {computedDays === 1 ? "Day" : "Days"}
                        </Badge>
                    ) : (
                        <Badge variant="outline" className="text-xs font-semibold text-purple-700 border-purple-300 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-300 flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Calendar OFF (Days: —)
                        </Badge>
                    )}
                </div>

                {/* Calendar ON / OFF Toggle Switch */}
                <div className="flex items-center gap-2 bg-background/90 px-2.5 py-1 rounded-md border shadow-2xs">
                    <Label htmlFor="rental-calendar-toggle" className="text-xs font-medium cursor-pointer select-none">
                        {isCalendarOn ? (
                            <span className="text-foreground font-semibold">Calendar ON</span>
                        ) : (
                            <span className="text-muted-foreground font-medium">Calendar OFF (Undetermined)</span>
                        )}
                    </Label>
                    <Switch
                        id="rental-calendar-toggle"
                        checked={isCalendarOn}
                        onCheckedChange={handleToggleCalendar}
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* 1. Calendar Duration Column */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs font-medium text-foreground">
                            Rental Duration (Calendar)
                        </Label>
                        {isCalendarOn && (
                            <button
                                type="button"
                                onClick={() => handleToggleCalendar(false)}
                                className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-0.5 underline transition-colors"
                                title="Turn off calendar to leave days blank"
                            >
                                <X className="h-3 w-3" /> Turn Calendar OFF
                            </button>
                        )}
                    </div>

                    {isCalendarOn ? (
                        <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="w-full justify-start text-left font-normal text-xs h-9 px-3 bg-background hover:bg-accent/40 border-input"
                                >
                                    <CalendarIcon className="mr-2 h-3.5 w-3.5 text-primary shrink-0" />
                                    <span className="truncate flex-1">
                                        {validFrom && validTo ? (
                                            validFrom.getTime() === validTo.getTime() ? (
                                                <span className="font-semibold text-foreground">{format(validFrom, "dd/MM/yyyy")} (1 Day)</span>
                                            ) : (
                                                <span className="font-semibold text-foreground">{format(validFrom, "dd/MM/yyyy")} – {format(validTo, "dd/MM/yyyy")} ({computedDays} days)</span>
                                            )
                                        ) : validFrom ? (
                                            <span className="font-semibold text-foreground">From {format(validFrom, "dd/MM/yyyy")}</span>
                                        ) : (
                                            <span className="text-muted-foreground">Select date range...</span>
                                        )}
                                    </span>
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <div className="p-2.5 border-b bg-muted/30 text-xs flex items-center justify-between gap-2">
                                    <span className="text-muted-foreground">Select rental date range</span>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-6 text-[11px] px-2 text-destructive border-destructive/30 hover:bg-destructive/10"
                                        onClick={() => handleToggleCalendar(false)}
                                    >
                                        Turn Calendar OFF (Days: —)
                                    </Button>
                                </div>
                                <Calendar
                                    initialFocus
                                    mode="range"
                                    defaultMonth={validFrom || new Date()}
                                    selected={{
                                        from: validFrom,
                                        to: validTo,
                                    }}
                                    onSelect={handleSelectRange}
                                    numberOfMonths={2}
                                />
                                <div className="p-2 border-t flex items-center justify-between gap-2 bg-muted/20">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-7 text-xs flex-1"
                                        onClick={handleSetTodayOnly}
                                    >
                                        Today Only (1 Day)
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 text-xs flex-1 text-muted-foreground hover:text-foreground"
                                        onClick={() => setIsCalendarOpen(false)}
                                    >
                                        Done
                                    </Button>
                                </div>
                            </PopoverContent>
                        </Popover>
                    ) : (
                        <div
                            onClick={() => handleToggleCalendar(true)}
                            className="h-9 px-3 border border-dashed rounded-md bg-background/50 flex items-center justify-between text-xs cursor-pointer hover:bg-muted/30 transition-colors"
                            title="Calendar is OFF. Click to turn on calendar and set specific dates."
                        >
                            <span className="flex items-center gap-1.5 font-medium text-purple-700 dark:text-purple-300">
                                <Clock className="h-3.5 w-3.5 text-purple-600" />
                                Duration Undetermined (Days: —)
                            </span>
                            <span className="text-[10px] text-muted-foreground underline">
                                Click to turn ON
                            </span>
                        </div>
                    )}
                </div>

                {/* 2. Rate Per Day Input Box */}
                <div className="space-y-1.5">
                    <Label htmlFor="rental-rate-input" className="text-xs font-medium text-foreground">
                        Rate Per Day ({currency})
                    </Label>
                    <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                            {currency}
                        </span>
                        <Input
                            id="rental-rate-input"
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={ratePerDay !== undefined && ratePerDay !== null && ratePerDay > 0 ? ratePerDay : (ratePerDay === 0 ? '' : '')}
                            onChange={(e) => onRateChange(parseFloat(e.target.value) || 0)}
                            className="pl-8 text-xs h-9 font-semibold bg-background"
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
