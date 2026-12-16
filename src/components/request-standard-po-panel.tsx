"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Building2, ChevronDown, ChevronUp, FileText, Loader2, Save, Truck } from "lucide-react";
import type { GeneratedDocumentRecord, Request, RequestItem, Supplier } from "@/lib/types";

export interface PoStandardDetailsState {
  shipToName: string;
  shipToAddress: string;
  quoteRefNumber: string;
  validityPeriod: string;
  vendorContactPerson: string;
  vendorPhone: string;
  vendorEmail: string;
  vendorCode: string;
  termsAndConditions: string;
}

export const EMPTY_PO_STANDARD_DETAILS: PoStandardDetailsState = {
  shipToName: "",
  shipToAddress: "",
  quoteRefNumber: "",
  validityPeriod: "",
  vendorContactPerson: "",
  vendorPhone: "",
  vendorEmail: "",
  vendorCode: "",
  termsAndConditions: "",
};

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
  };
}

interface RequestStandardPoPanelProps {
  details: PoStandardDetailsState;
  onChange: (next: PoStandardDetailsState) => void;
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
  defaultCompanyTerms,
  onSaveToRequest,
  onSaveAsDefaultTerms,
  isSavingPoDetails = false,
  isSavingDefaultTerms = false,
  isRequestMode = false,
}: RequestStandardPoPanelProps) {
  const [expanded, setExpanded] = useState(false);

  if (isRequestMode) return null;

  const updateField = <K extends keyof PoStandardDetailsState>(key: K, value: PoStandardDetailsState[K]) => {
    onChange({ ...details, [key]: value });
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Building2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-semibold text-foreground">
            PO Delivery (Ship To), Supplier Contact &amp; Terms:
          </span>
          {details.shipToName || details.shipToAddress ? (
            <Badge variant="outline" className="text-[10px] bg-background font-normal max-w-[260px] truncate">
              Ship To: {details.shipToName || details.shipToAddress}
            </Badge>
          ) : null}
          {details.quoteRefNumber && (
            <Badge variant="outline" className="text-[10px] bg-background font-mono">
              Ref: {details.quoteRefNumber}
            </Badge>
          )}
          {details.termsAndConditions.trim() && (
            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300">
              Terms Attached
            </Badge>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2.5 text-xs gap-1 bg-background"
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{expanded ? "Hide PO Details & Terms" : "Edit PO Details & Terms"}</span>
        </Button>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Truck className="h-3 w-3 text-emerald-600" /> Ship To (Location / Site)
              </Label>
              <Input
                value={details.shipToName}
                onChange={(e) => updateField("shipToName", e.target.value)}
                placeholder="e.g. Company Operational Base / Workshop"
                className="h-7 text-xs bg-background"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Ship To Address</Label>
              <Input
                value={details.shipToAddress}
                onChange={(e) => updateField("shipToAddress", e.target.value)}
                placeholder="Delivery address..."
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

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-[11px] font-semibold text-foreground flex items-center gap-1">
                <FileText className="h-3.5 w-3.5 text-slate-600" />
                Terms and Conditions / Specific Instructions:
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
