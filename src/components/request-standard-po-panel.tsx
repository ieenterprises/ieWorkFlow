"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Eye,
  FileText,
  Loader2,
  RotateCcw,
  Save,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  Business,
  GeneratedDocumentRecord,
  PoDisplayMode,
  Request,
  RequestItem,
  Supplier,
} from "@/lib/types";

export interface PoStandardDetailsState {
  vendorId: string;
  vendorName: string;
  vendorAddress: string;
  shipToName: string;
  shipToAddress: string;
  quoteRefNumber: string;
  validityPeriod: string;
  vendorContactPerson: string;
  vendorPhone: string;
  vendorEmail: string;
  vendorCode: string;
  termsAndConditions: string;
  displayMode: PoDisplayMode;
}

export const EMPTY_PO_STANDARD_DETAILS: PoStandardDetailsState = {
  vendorId: "",
  vendorName: "",
  vendorAddress: "",
  shipToName: "",
  shipToAddress: "",
  quoteRefNumber: "",
  validityPeriod: "",
  vendorContactPerson: "",
  vendorPhone: "",
  vendorEmail: "",
  vendorCode: "",
  termsAndConditions: "",
  displayMode: "supplier_and_terms",
};

export const PO_DISPLAY_MODE_OPTIONS: { value: PoDisplayMode; label: string; shortLabel: string }[] = [
  {
    value: "supplier_and_terms",
    label: "Supplier Details & Terms (Default)",
    shortLabel: "Supplier + Terms",
  },
  {
    value: "supplier_only",
    label: "Supplier Details Only",
    shortLabel: "Supplier Only",
  },
  {
    value: "supplier_and_buyer",
    label: "Supplier & Buyer / Ship To Details",
    shortLabel: "Supplier + Buyer/Ship To",
  },
  {
    value: "terms_only",
    label: "Terms & Conditions Only",
    shortLabel: "Terms Only",
  },
  {
    value: "all",
    label: "Show All (Supplier, Buyer/Ship To & Terms)",
    shortLabel: "All Sections",
  },
  {
    value: "none",
    label: "Hide All PO Details",
    shortLabel: "Hidden",
  },
];

function findMatchedSupplier(requisition: Partial<Request>, suppliers: Supplier[]): Supplier | undefined {
  const firstVendorId = (requisition.vendorId || "").split(",")[0]?.trim();
  if (firstVendorId) {
    const byId = suppliers.find((s) => s.id === firstVendorId);
    if (byId) return byId;
  }
  const firstVendorName = (requisition.vendorName || "").split(",")[0]?.trim().toLowerCase();
  if (firstVendorName) {
    return suppliers.find((s) => s.name?.trim().toLowerCase() === firstVendorName);
  }
  return undefined;
}

export function buildInitialPoDetails(
  requisition: Partial<Request>,
  suppliers: Supplier[] = [],
  defaultPoTerms?: string | null
): PoStandardDetailsState {
  const matchedSupplier = findMatchedSupplier(requisition, suppliers);
  return {
    vendorId: (requisition.vendorId || "").split(",")[0]?.trim() || matchedSupplier?.id || "",
    vendorName:
      requisition.vendorName && requisition.vendorName !== "—"
        ? requisition.vendorName
        : (matchedSupplier?.name || ""),
    vendorAddress: requisition.vendorAddress || matchedSupplier?.address || "",
    shipToName: requisition.shipToName || "",
    shipToAddress: requisition.shipToAddress || "",
    quoteRefNumber: requisition.quoteRefNumber || "",
    validityPeriod: requisition.validityPeriod || "",
    vendorContactPerson: requisition.vendorContactPerson || matchedSupplier?.contactPerson || "",
    vendorPhone: requisition.vendorPhone || matchedSupplier?.phone || "",
    vendorEmail: requisition.vendorEmail || matchedSupplier?.email || "",
    vendorCode: requisition.vendorCode || matchedSupplier?.vendorCode || "",
    termsAndConditions:
      requisition.termsAndConditions !== undefined && requisition.termsAndConditions !== null
        ? requisition.termsAndConditions
        : (defaultPoTerms || ""),
    displayMode: requisition.poDisplayMode || "supplier_and_terms",
  };
}

export function buildPoDetailsFromHistory(
  record: GeneratedDocumentRecord<RequestItem>,
  req: Request,
  suppliers: Supplier[] = [],
  defaultPoTerms?: string | null
): PoStandardDetailsState {
  const base = buildInitialPoDetails(
    { ...req, ...(record.requestSnapshot || {}) },
    suppliers,
    defaultPoTerms
  );
  return {
    ...base,
    shipToName: record.poShipToName ?? base.shipToName,
    shipToAddress: record.poShipToAddress ?? base.shipToAddress,
    quoteRefNumber: record.poQuoteRef ?? base.quoteRefNumber,
    validityPeriod: record.poValidity ?? base.validityPeriod,
    termsAndConditions:
      record.poTermsAndConditions !== undefined && record.poTermsAndConditions !== null
        ? record.poTermsAndConditions
        : base.termsAndConditions,
    displayMode: record.poDisplayMode ?? base.displayMode,
  };
}

interface RequestStandardPoPanelProps {
  details: PoStandardDetailsState;
  onChange: (next: PoStandardDetailsState) => void;
  suppliers?: Supplier[];
  businessProfile?: Business | null;
  defaultCompanyTerms?: string | null;
  onSaveToRequest?: () => Promise<void> | void;
  onSaveAsDefaultTerms?: (terms: string) => Promise<void> | void;
  isSavingPoDetails?: boolean;
  isSavingDefaultTerms?: boolean;
  isRequestMode?: boolean;
}

export function RequestStandardPoPanel({
  details,
  onChange,
  suppliers = [],
  businessProfile,
  defaultCompanyTerms,
  onSaveToRequest,
  onSaveAsDefaultTerms,
  isSavingPoDetails = false,
  isSavingDefaultTerms = false,
  isRequestMode = false,
}: RequestStandardPoPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);

  if (isRequestMode) return null;

  const updateField = <K extends keyof PoStandardDetailsState>(key: K, value: PoStandardDetailsState[K]) => {
    onChange({ ...details, [key]: value });
  };

  const handlePickSupplier = (supplier: Supplier) => {
    onChange({
      ...details,
      vendorId: supplier.id,
      vendorName: supplier.name || "",
      vendorAddress: supplier.address || "",
      vendorContactPerson: supplier.contactPerson || details.vendorContactPerson || "",
      vendorPhone: supplier.phone || "",
      vendorEmail: supplier.email || "",
      vendorCode: supplier.vendorCode || "",
    });
    setSupplierPickerOpen(false);
  };

  const hasBuyerOverride = Boolean(details.shipToName.trim() || details.shipToAddress.trim());
  const buyerVisibleOnPo = details.displayMode === "supplier_and_buyer" || details.displayMode === "all";

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Building2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-foreground">
            PO Delivery (Ship To), Supplier Contact &amp; Terms:
          </span>
          {details.vendorName && (
            <Badge variant="outline" className="text-[10px] bg-background font-medium max-w-[200px] truncate">
              Supplier: {details.vendorName}
            </Badge>
          )}
          {hasBuyerOverride && (
            <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-300 font-normal max-w-[220px] truncate">
              Buyer Override: {details.shipToName || details.shipToAddress}
            </Badge>
          )}
          {details.quoteRefNumber && (
            <Badge variant="outline" className="text-[10px] bg-background font-mono">
              Ref: {details.quoteRefNumber}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <Select
              value={details.displayMode || "supplier_and_terms"}
              onValueChange={(val) => updateField("displayMode", val as PoDisplayMode)}
            >
              <SelectTrigger className="h-7 text-xs bg-background min-w-[215px]">
                <SelectValue placeholder="Choose sections to display" />
              </SelectTrigger>
              <SelectContent>
                {PO_DISPLAY_MODE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs gap-1 bg-background"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{expanded ? "Collapse Editor" : "Edit PO Details & Terms"}</span>
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {/* Row 1: Quick Supplier Client-Base Search Dropdown + Supplier Name & Address Inputs */}
          <div className="p-2.5 rounded-md border bg-background/80 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                1. Supplier / Vendor Details (Pick from Client Base or Edit Below)
              </span>
              {suppliers.length > 0 && (
                <Popover open={supplierPickerOpen} onOpenChange={setSupplierPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={supplierPickerOpen}
                      size="sm"
                      className="h-7 text-xs justify-between gap-1.5 min-w-[230px]"
                    >
                      <span className="truncate">
                        {details.vendorName ? `Client Base: ${details.vendorName}` : "Search & Pick Supplier..."}
                      </span>
                      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[320px] p-0" align="end">
                    <Command>
                      <CommandInput placeholder="Search supplier name, email, code..." className="h-8 text-xs" />
                      <CommandList>
                        <CommandEmpty>No supplier found in client base.</CommandEmpty>
                        <CommandGroup>
                          {suppliers.map((sup) => (
                            <CommandItem
                              key={sup.id}
                              value={`${sup.name} ${sup.email || ""} ${sup.phone || ""} ${sup.vendorCode || ""} ${sup.contactPerson || ""}`}
                              onSelect={() => handlePickSupplier(sup)}
                              className="text-xs flex flex-col items-start gap-0.5 py-1.5 cursor-pointer"
                            >
                              <div className="flex items-center w-full justify-between">
                                <span className="font-semibold">{sup.name}</span>
                                {(details.vendorId === sup.id ||
                                  (details.vendorName && details.vendorName.toLowerCase() === sup.name.toLowerCase())) && (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                )}
                              </div>
                              {(sup.address || sup.email || sup.phone) && (
                                <span className="text-[10px] text-muted-foreground truncate max-w-full">
                                  {[sup.contactPerson, sup.email, sup.phone].filter(Boolean).join(" • ")}
                                </span>
                              )}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Supplier / Vendor Name</Label>
                <Input
                  value={details.vendorName}
                  onChange={(e) =>
                    onChange({
                      ...details,
                      vendorName: e.target.value,
                      vendorId: "",
                    })
                  }
                  placeholder="Type supplier name or pick above..."
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Supplier Address</Label>
                <Input
                  value={details.vendorAddress}
                  onChange={(e) => updateField("vendorAddress", e.target.value)}
                  placeholder="Supplier physical / office address..."
                  className="h-7 text-xs bg-background"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Vendor Contact Person</Label>
                <Input
                  value={details.vendorContactPerson}
                  onChange={(e) => updateField("vendorContactPerson", e.target.value)}
                  placeholder="Supplier contact name..."
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Vendor Telephone</Label>
                <Input
                  value={details.vendorPhone}
                  onChange={(e) => updateField("vendorPhone", e.target.value)}
                  placeholder="Vendor phone number..."
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Vendor Email</Label>
                <Input
                  value={details.vendorEmail}
                  onChange={(e) => updateField("vendorEmail", e.target.value)}
                  placeholder="Vendor email address..."
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Vendor No. / ID</Label>
                <Input
                  value={details.vendorCode}
                  onChange={(e) => updateField("vendorCode", e.target.value)}
                  placeholder="e.g. VND-00142"
                  className="h-7 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          {/* Row 2: Buyer / Ship To Override (Overrides Settings Address, no duplicate row) + Quote Ref / Validity */}
          <div className="p-2.5 rounded-md border bg-background/80 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-emerald-600" />
                2. Buyer &amp; Delivery Override + Quote Ref
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                {hasBuyerOverride && !buyerVisibleOnPo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-6 px-2 text-[10.5px] text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200"
                    onClick={() =>
                      updateField(
                        "displayMode",
                        details.displayMode === "supplier_only" ? "supplier_and_buyer" : "all"
                      )
                    }
                  >
                    Show Buyer / Ship To on PO
                  </Button>
                )}
                {hasBuyerOverride && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[10.5px] text-muted-foreground gap-1"
                    onClick={() =>
                      onChange({
                        ...details,
                        shipToName: "",
                        shipToAddress: "",
                      })
                    }
                  >
                    <RotateCcw className="h-3 w-3" />
                    Use Settings Default
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Buyer / Ship To Name (Overrides Settings)
                </Label>
                <Input
                  value={details.shipToName}
                  onChange={(e) => updateField("shipToName", e.target.value)}
                  placeholder={businessProfile?.name ? `Default: ${businessProfile.name}` : "Leave blank for Settings"}
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  Buyer / Ship To Address (Overrides Settings)
                </Label>
                <Input
                  value={details.shipToAddress}
                  onChange={(e) => updateField("shipToAddress", e.target.value)}
                  placeholder={businessProfile?.address ? `Default: ${businessProfile.address}` : "Leave blank for Settings"}
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Quote / Contract Ref No.</Label>
                <Input
                  value={details.quoteRefNumber}
                  onChange={(e) => updateField("quoteRefNumber", e.target.value)}
                  placeholder="e.g. QTN-2026-014"
                  className="h-7 text-xs bg-background"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Validity / Delivery Window</Label>
                <Input
                  value={details.validityPeriod}
                  onChange={(e) => updateField("validityPeriod", e.target.value)}
                  placeholder="e.g. 30 Days"
                  className="h-7 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          {/* Row 3: Terms & Conditions */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-[11px] font-semibold text-foreground flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 text-slate-600" />
                3. Terms and Conditions / Specific Instructions:
              </Label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {defaultCompanyTerms && details.termsAndConditions !== defaultCompanyTerms && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[11px] text-indigo-600 hover:text-indigo-700"
                    onClick={() => updateField("termsAndConditions", defaultCompanyTerms)}
                  >
                    Load Company Default
                  </Button>
                )}
                {onSaveAsDefaultTerms && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSavingDefaultTerms}
                    className="h-6 px-2 text-[11px] gap-1"
                    onClick={() => onSaveAsDefaultTerms(details.termsAndConditions)}
                  >
                    {isSavingDefaultTerms ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                    <span>Save as Company Default</span>
                  </Button>
                )}
                {onSaveToRequest && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSavingPoDetails}
                    className="h-6 px-2 text-[11px] gap-1"
                    onClick={() => onSaveToRequest()}
                  >
                    {isSavingPoDetails ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-emerald-600" />}
                    <span>Save to This PO</span>
                  </Button>
                )}
              </div>
            </div>
            <Textarea
              rows={3}
              value={details.termsAndConditions}
              onChange={(e) => updateField("termsAndConditions", e.target.value)}
              placeholder="e.g. Delivery must be accompanied with signed Waybill. 50% upfront payment, balance 30 days after invoice delivery. Defective items will be rejected at vendor's cost."
              className="text-xs bg-background"
            />
          </div>
        </div>
      )}
    </div>
  );
}
