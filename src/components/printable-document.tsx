"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { JobOrder, Request, WorkshopStage, JobOrderItem, Complaint, BankAccount, JobMovement, Tax } from "@/lib/types";
import { getJobOrderPOs } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import { numberToWords } from "@/lib/utils";
import { History, MapPin, CheckCircle, AlertTriangle, Check } from "lucide-react";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { getCurrencySymbol } from "@/lib/currency";

type DocumentType = 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice';

type PrintableDocumentProps = {
  data: JobOrder;
  type: DocumentType;
  items: JobOrderItem[];
  customInvoiceNumber?: string;
  selectedBankAccounts?: BankAccount[];
  selectedTaxes?: Tax[];
  hidePrices?: boolean;
  recipientType?: 'Customer' | 'Partner' | null;
  recipientName?: string;
  recipientAddress?: string;
  waybillRemark?: string;
  generatedDate?: string;
  displayCurrency?: string;
  conversionRate?: number;
  originalCurrency?: string;
  splitPercentage?: number;
  selectedPoIndex?: number;
  selectedPoSuffix?: string;
  activePoNumber?: string;
  activeWaybillNumber?: string;
  activeWaybillDate?: string;
  authorizedSignatory?: string;
  authorizedSignatoryTitle?: string;
  signerName?: string;
  signerSignatureUrl?: string;
  customerSignatory?: string;
  headerStyle?: 'standard' | 'banner';
  showSortCode?: boolean;
  showSwiftCode?: boolean;
  showCorrespondingBank?: boolean;
  paymentTerms?: string;
  hideInvoicePaymentStatus?: boolean;
  initiatorName?: string;
  initiatorEmail?: string;
  initiatorPortfolio?: string;
  contactPerson?: string;
};

export const PrintableDocument = React.forwardRef<HTMLDivElement, PrintableDocumentProps>(
  ({ data: jobOrder, type, items, customInvoiceNumber, selectedBankAccounts, selectedTaxes, hidePrices, recipientType, recipientName, recipientAddress, waybillRemark, generatedDate, displayCurrency, conversionRate, originalCurrency, splitPercentage, selectedPoIndex, selectedPoSuffix, activePoNumber, activeWaybillNumber, activeWaybillDate, authorizedSignatory, authorizedSignatoryTitle, signerName, signerSignatureUrl, customerSignatory, headerStyle, showSortCode, showSwiftCode, showCorrespondingBank, paymentTerms, hideInvoicePaymentStatus, initiatorName, initiatorEmail, initiatorPortfolio, contactPerson }, ref) => {
    const { users, requests, currency, businessProfile, workshopStages, complaints, loggedInUser } = useSettings();
    const canViewFinancials = canUserViewFinancials(loggedInUser);
    const effectiveHidePrices = hidePrices || !canViewFinancials;

    const effectiveInitiatorName = (initiatorName && initiatorName.trim().length > 0)
        ? initiatorName
        : (loggedInUser?.name || 'Staff');

    const matchedInitiatorUser = (users || []).find(u => 
        (initiatorName && u.name?.trim().toLowerCase() === initiatorName.trim().toLowerCase()) ||
        (effectiveInitiatorName && u.name?.trim().toLowerCase() === effectiveInitiatorName.trim().toLowerCase()) ||
        (initiatorEmail && u.email?.trim().toLowerCase() === initiatorEmail.trim().toLowerCase())
    ) || loggedInUser;

    const effectiveInitiatorEmail = (initiatorEmail && initiatorEmail.trim().length > 0)
        ? initiatorEmail
        : (matchedInitiatorUser?.email || loggedInUser?.email || '');

    const effectiveInitiatorPortfolio = (initiatorPortfolio !== undefined && initiatorPortfolio !== null && initiatorPortfolio.trim().length > 0)
        ? initiatorPortfolio
        : (matchedInitiatorUser?.portfolio || (matchedInitiatorUser === loggedInUser ? loggedInUser?.portfolio : ''));

    const matchedAuthUser = (users || []).find(u => authorizedSignatory && u.name?.trim().toLowerCase() === authorizedSignatory.trim().toLowerCase());
    const effectiveAuthSignatoryTitle = (authorizedSignatoryTitle && authorizedSignatoryTitle.trim().length > 0)
        ? authorizedSignatoryTitle
        : (matchedAuthUser?.portfolio || matchedAuthUser?.department || '');

    const effectiveSignerName = (signerName && signerName.trim().length > 0)
        ? signerName.trim()
        : (authorizedSignatory || '');

    const matchedSignerUser = (users || []).find(u =>
        effectiveSignerName && (
            u.name?.trim().toLowerCase() === effectiveSignerName.toLowerCase() ||
            u.id === effectiveSignerName
        )
    );

    const effectiveSignerSignatureUrl = signerSignatureUrl || matchedSignerUser?.signatureUrl || (
        (!signerName || signerName.trim().toLowerCase() === authorizedSignatory?.trim().toLowerCase())
            ? matchedAuthUser?.signatureUrl
            : null
    );

    const isSigningForAnother = Boolean(
        authorizedSignatory &&
        effectiveSignerName &&
        authorizedSignatory.trim().toLowerCase() !== effectiveSignerName.toLowerCase()
    );

    const useBannerHeader = (headerStyle === 'banner' || (!headerStyle && businessProfile?.headerStyle === 'banner') || (!headerStyle && !businessProfile?.headerStyle && !!businessProfile?.headerBannerUrl)) && !!businessProfile?.headerBannerUrl;

    const activeCurrency = displayCurrency || jobOrder.currency || currency || 'NGN';
    const convRate = (conversionRate !== undefined && conversionRate > 0) ? conversionRate : 1;
    const currencySymbol = getCurrencySymbol(activeCurrency);
    const origCurrency = originalCurrency || jobOrder.currency || currency || 'NGN';
    const isConverted = Boolean(displayCurrency && displayCurrency !== origCurrency && convRate !== 1);
    const conv = (amount: number) => Math.round(((amount || 0) * convRate) * 100) / 100;

    const themeColors = businessProfile?.themeColors || ['#000000', '#fef08a', '#fef08a', '#22c55e'];
    const businessNameColor = themeColors[0];
    const tableHeaderBg = themeColors[1];
    const quoteTotalBg = themeColors[2];
    const invoiceTotalBg = themeColors[3];

    const formatNumber = (num: number) => {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
    };

    const jobOrderRequests = useMemo(() => {
        return requests.filter(r => r.jobOrderId === jobOrder.id);
    }, [requests, jobOrder.id]);
    
    const jobComplaints = useMemo(() => {
        return complaints.filter(c => c.jobOrderId === jobOrder.id);
    }, [complaints, jobOrder.id]);

    const isRental = jobOrder.type === 'Rental';
    const isSplit = Boolean(splitPercentage && splitPercentage > 0 && splitPercentage !== 100);
    const splitFactor = isSplit ? (splitPercentage! / 100) : 1;

    const equipmentRentalSubtotal = useMemo(() => {
        if (!isRental) return 0;
        const defaultDays = (jobOrder.rentalDays && jobOrder.rentalDays > 0) ? jobOrder.rentalDays : 1;
        return (items || []).reduce((acc, item) => {
            const days = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays;
            return acc + (item.price || 0) * splitFactor * item.quantity * days;
        }, 0);
    }, [isRental, items, jobOrder.rentalDays, splitFactor]);

    const rentalChargesTotal = useMemo(() => {
        if (!isRental) return 0;
        return (jobOrder.rentalCharges || []).reduce((acc, ch) => acc + (ch.amount || 0) * splitFactor, 0);
    }, [isRental, jobOrder.rentalCharges, splitFactor]);

    const subtotalBeforeDiscount = useMemo(() => {
        if (isRental) {
            return equipmentRentalSubtotal + rentalChargesTotal;
        }
        if (items !== undefined) {
            if (items.length === 0) return 0;
            const calculated = items.reduce((acc, item) => acc + (item.price || 0) * splitFactor * item.quantity, 0);
            if (calculated > 0 || (jobOrder.items && jobOrder.items.length === items.length && calculated === 0 && !jobOrder.finalCost)) {
                return calculated;
            }
        }
        if (jobOrder.finalCost && jobOrder.finalCost > 0) {
            return Math.max(0, (jobOrder.finalCost - (jobOrder.vat || 0) + (jobOrder.discount || 0)) * splitFactor);
        }
        return (items || []).reduce((acc, item) => acc + (item.price || 0) * splitFactor * item.quantity, 0);
    }, [isRental, equipmentRentalSubtotal, rentalChargesTotal, items, jobOrder.finalCost, jobOrder.vat, jobOrder.discount, jobOrder.items, splitFactor]);

    const isExplicitFlatDiscount = useMemo(() => {
        if (!jobOrder.discount || jobOrder.discount <= 0) return false;
        if (!jobOrder.discountPercentage || jobOrder.discountPercentage <= 0) return true;
        const pctAmt = (subtotalBeforeDiscount * jobOrder.discountPercentage) / 100;
        return Math.abs(pctAmt - jobOrder.discount * splitFactor) > 0.05;
    }, [jobOrder.discount, jobOrder.discountPercentage, subtotalBeforeDiscount, splitFactor]);

    const discountAmount = useMemo(() => {
        const hasExplicitDisc = jobOrder.discount !== undefined && jobOrder.discount !== null && Number(jobOrder.discount) > 0;
        const hasDiscPct = jobOrder.discountPercentage !== undefined && jobOrder.discountPercentage !== null && Number(jobOrder.discountPercentage) > 0;
        if (hasExplicitDisc && hasDiscPct) {
            const pctAmt = (subtotalBeforeDiscount * Number(jobOrder.discountPercentage)) / 100;
            if (Math.abs(pctAmt - Number(jobOrder.discount) * splitFactor) > 0.05) {
                return Math.min(subtotalBeforeDiscount, Number(jobOrder.discount) * splitFactor);
            }
            return pctAmt;
        }
        if (hasExplicitDisc) {
            return Math.min(subtotalBeforeDiscount, Number(jobOrder.discount) * splitFactor);
        }
        if (hasDiscPct) {
            return (subtotalBeforeDiscount * Number(jobOrder.discountPercentage)) / 100;
        }
        return 0;
    }, [jobOrder.discountPercentage, jobOrder.discount, subtotalBeforeDiscount, splitFactor]);

    const totalCost = useMemo(() => {
        return Math.max(0, subtotalBeforeDiscount - discountAmount);
    }, [subtotalBeforeDiscount, discountAmount]);

    const totalPaid = useMemo(() => {
        return (jobOrder.payments || []).reduce((acc, p) => acc + p.amount, 0);
    }, [jobOrder]);

    const formatTaxDisplayName = (tax: { name: string; rate: number; type: 'Included' | 'Added' }) => {
        const cleanName = (tax.name || 'VAT').trim();
        const rateStr = `${tax.rate}%`;
        const alreadyContainsRate = cleanName.includes(rateStr) || cleanName.includes(`(${tax.rate})`);
        const baseLabel = alreadyContainsRate ? cleanName : (tax.rate > 0 ? `${cleanName} (${tax.rate}%)` : cleanName);
        return tax.type === 'Included' ? `${baseLabel} (Incl.)` : baseLabel;
    };

    const taxCalcs = useMemo(() => {
        // Waybills and Quotes must NEVER carry VAT or taxes
        if (type === 'Waybill' || type === 'Quote') {
            return [];
        }

        const calcs: { id: string; name: string; rate: number; type: 'Included' | 'Added'; calculatedAmount: number }[] = [];

        // When selectedTaxes is controlled by Print Preview, use it as the single source of truth
        if (selectedTaxes !== undefined) {
            selectedTaxes.forEach(tax => {
                const amount = Math.round(((totalCost * tax.rate) / 100) * 100) / 100;
                calcs.push({ ...tax, calculatedAmount: amount });
            });
            return calcs;
        }

        // Fallback only when PrintableDocument is rendered without a selectedTaxes prop
        if (jobOrder.vatPercentage && jobOrder.vatPercentage > 0) {
            calcs.push({
                id: 'saved-vat',
                name: 'VAT',
                rate: jobOrder.vatPercentage,
                type: 'Added',
                calculatedAmount: Math.round(((totalCost * jobOrder.vatPercentage) / 100) * 100) / 100
            });
        } else if (jobOrder.vat && jobOrder.vat > 0) {
            calcs.push({
                id: 'saved-vat',
                name: 'VAT',
                rate: totalCost > 0 ? Math.round(((jobOrder.vat / totalCost) * 100) * 100) / 100 : 0,
                type: 'Added',
                calculatedAmount: isSplit ? Math.round(jobOrder.vat * splitFactor * 100) / 100 : jobOrder.vat
            });
        }

        if (Array.isArray(jobOrder.otherTaxes)) {
            jobOrder.otherTaxes.forEach((ot, idx) => {
                const amount = ot.amount !== undefined && ot.amount !== null
                    ? (isSplit ? Math.round(ot.amount * splitFactor * 100) / 100 : ot.amount)
                    : Math.round(((totalCost * (ot.rate || 0)) / 100) * 100) / 100;
                calcs.push({
                    id: ot.id || `saved-tax-${idx}`,
                    name: ot.name || 'Tax',
                    rate: ot.rate || 0,
                    type: ot.type || 'Added',
                    calculatedAmount: amount,
                });
            });
        }

        return calcs;
    }, [type, selectedTaxes, totalCost, jobOrder.vatPercentage, jobOrder.vat, jobOrder.otherTaxes, isSplit, splitFactor]);

    const finalGrandTotal = useMemo(() => {
        let total = totalCost;
        taxCalcs.forEach(calc => {
            if (calc.type === 'Added') {
                total += calc.calculatedAmount;
            }
        });
        return Math.round(total * 100) / 100;
    }, [totalCost, taxCalcs]);
    
    const effectiveTotalPaid = isSplit ? Math.round(totalPaid * splitFactor * 100) / 100 : totalPaid;
    const balanceDue = Math.max(0, finalGrandTotal - effectiveTotalPaid);
    
    const documentTitle = type;
    const documentNumber = ((type === 'Quote' || type === 'Waybill') && customInvoiceNumber)
        ? customInvoiceNumber
        : (type === 'Waybill' && activeWaybillNumber)
        ? activeWaybillNumber
        : `${type.toUpperCase()}-${jobOrder.jobOrderNumber}`;

    const effectiveContactPerson = (contactPerson !== undefined && contactPerson !== null)
        ? contactPerson
        : (jobOrder.contactPerson || '');

    const pos = useMemo(() => getJobOrderPOs(jobOrder), [jobOrder]);

    const effectivePoSuffix = useMemo(() => {
        if (type !== 'Invoice') return '';
        if (selectedPoSuffix) return selectedPoSuffix;
        if (typeof selectedPoIndex === 'number' && selectedPoIndex >= 0 && pos[selectedPoIndex]) {
            return pos[selectedPoIndex].suffix || String.fromCharCode(65 + selectedPoIndex);
        }
        if (pos.length > 0) {
            return pos[0].suffix || 'A';
        }
        return '';
    }, [type, selectedPoSuffix, selectedPoIndex, pos]);

    const effectivePoNumber = useMemo(() => {
        if (type !== 'Invoice') return '';
        if (activePoNumber) return activePoNumber;
        if (typeof selectedPoIndex === 'number' && selectedPoIndex >= 0 && pos[selectedPoIndex]) {
            return pos[selectedPoIndex].poNumber;
        }
        if (pos.length > 0) {
            return pos[0].poNumber;
        }
        return jobOrder.poNumber || '';
    }, [type, activePoNumber, selectedPoIndex, pos, jobOrder.poNumber]);

    const invoiceNumber = useMemo(() => {
        if (type !== 'Invoice' && type !== 'Proforma Invoice') return '';
        if (customInvoiceNumber) return customInvoiceNumber;
        const base = type === 'Proforma Invoice' ? `PI-${jobOrder.jobOrderNumber}` : jobOrder.jobOrderNumber;
        if (effectivePoSuffix && !base.endsWith(`-${effectivePoSuffix}`)) {
            return `${base}-${effectivePoSuffix}`;
        }
        return base;
    }, [type, jobOrder.jobOrderNumber, customInvoiceNumber, effectivePoSuffix]);
    
    const effectiveRecipientType = useMemo<'Customer' | 'Partner'>(() => {
        if (recipientType) return recipientType;
        if (recipientName && jobOrder.customerName && recipientName.trim().toLowerCase() !== jobOrder.customerName.trim().toLowerCase()) {
            return 'Partner';
        }
        return 'Customer';
    }, [recipientType, recipientName, jobOrder.customerName]);

    const effectivePaymentStatus = useMemo<'Fully Paid' | 'Partially Paid' | 'Unpaid'>(() => {
        if (jobOrder.paymentStatus === 'Fully Paid' || (finalGrandTotal > 0 && totalPaid >= finalGrandTotal)) {
            return 'Fully Paid';
        }
        if (jobOrder.paymentStatus === 'Partially Paid' || (totalPaid > 0 && totalPaid < finalGrandTotal)) {
            return 'Partially Paid';
        }
        return 'Unpaid';
    }, [jobOrder.paymentStatus, totalPaid, finalGrandTotal]);
    
    const itemsToDisplay = items;
    const hasPartNumber = (itemsToDisplay && itemsToDisplay.length > 0 ? itemsToDisplay : (jobOrder.items || [])).some(
      (it) => Boolean(it.partNumber && String(it.partNumber).trim() !== '')
    );

    if (type === 'Full Report') {
        const associatedCost = jobOrderRequests.reduce((acc, req) => acc + req.items.reduce((itemAcc, item) => itemAcc + (item.utilizedQuantity || 0) * item.price, 0), 0);

        return (
             <div ref={ref} className="bg-white text-black px-7 py-5 font-sans w-[210mm] min-h-[297mm] flex flex-col relative overflow-hidden box-border">
                {useBannerHeader ? (
                    <header className="pb-3 border-b mb-1">
                        <div className="w-full flex justify-center items-center mb-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={businessProfile!.headerBannerUrl!}
                                alt={`${businessProfile?.name || 'Company'} Header`}
                                className="w-full max-h-36 sm:max-h-40 object-contain object-top"
                                crossOrigin="anonymous"
                                referrerPolicy="no-referrer"
                            />
                        </div>
                        <div className="flex justify-between items-end pt-1">
                            <div className="text-xs space-y-0.5 text-gray-600">
                                <p>
                                    <span className="font-semibold text-gray-700">Initiator:</span> {effectiveInitiatorName}
                                    {effectiveInitiatorPortfolio ? <span className="text-gray-500 font-medium ml-1">({effectiveInitiatorPortfolio})</span> : null}
                                </p>
                                {effectiveInitiatorEmail && <p><span className="font-semibold text-gray-700">Email:</span> {effectiveInitiatorEmail}</p>}
                            </div>
                            <div className="text-right">
                                <h2 className="text-3xl font-bold uppercase text-gray-700">Job Report</h2>
                                <p className="text-sm">Job #: {jobOrder.jobOrderNumber}</p>
                                <p className="text-sm">Date: {format(generatedDate ? new Date(generatedDate) : new Date(), "PPP")}</p>
                                {!effectiveHidePrices && (
                                    <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
                                )}
                            </div>
                        </div>
                    </header>
                ) : (
                    <header className="flex justify-between items-start pb-3 border-b">
                        <div className="flex items-center gap-4">
                            {businessProfile?.logoUrl && (
                                <div className="relative h-16 w-auto shrink-0 flex items-center justify-center">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={businessProfile.logoUrl}
                                        alt={`${businessProfile.name || 'Company'} Logo`}
                                        className="max-h-16 max-w-[140px] object-contain shrink-0"
                                        crossOrigin="anonymous"
                                        referrerPolicy="no-referrer"
                                    />
                                </div>
                            )}
                            <div>
                                <h1 className="text-2xl font-bold" style={{ color: businessNameColor }}>{businessProfile?.name || 'Your Company'}</h1>
                                {businessProfile?.slogan && <p className="text-xs italic text-gray-600">{businessProfile.slogan}</p>}
                                <div className="text-xs space-y-px mt-1">
                                    {businessProfile?.address && <p>{businessProfile.address}</p>}
                                    <p>
                                        <span className="font-semibold">Initiator:</span> {effectiveInitiatorName}
                                        {effectiveInitiatorPortfolio ? <span className="text-gray-500 font-medium ml-1">({effectiveInitiatorPortfolio})</span> : null}
                                    </p>
                                    {effectiveInitiatorEmail && <p><span className="font-semibold">Email:</span> {effectiveInitiatorEmail}</p>}
                                    {businessProfile?.phone && <p><span className="font-semibold">Phone:</span> {businessProfile.phone}</p>}
                                </div>
                            </div>
                        </div>
                        <div className="text-right">
                            <h2 className="text-3xl font-bold uppercase text-gray-700">Job Report</h2>
                            <p className="text-sm">Job #: {jobOrder.jobOrderNumber}</p>
                            <p className="text-sm">Date: {format(generatedDate ? new Date(generatedDate) : new Date(), "PPP")}</p>
                            {!effectiveHidePrices && (
                                <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
                            )}
                        </div>
                    </header>
                )}

                {businessProfile?.registrationNumber && (
                    <div className="mt-2 mb-2 py-1 px-2.5 bg-gray-50 border border-gray-200 rounded text-[11px] text-gray-700 flex items-center gap-1.5 break-inside-avoid print:bg-gray-50" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                        <span className="font-semibold text-gray-800">Business Reg. No:</span>
                        <span className="font-mono font-semibold text-black">{businessProfile.registrationNumber}</span>
                    </div>
                )}

                <section className="my-2 text-xs break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5">Job Details</h3>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                            <p><span className="font-medium text-gray-600">Customer:</span> <span className="font-semibold">{jobOrder.customerName}</span></p>
                            {jobOrder.customerAddress && (
                                <div className="text-gray-600 whitespace-pre-line pl-2 text-[11px] italic my-0.5">
                                    <p className="font-semibold not-italic">Address:</p>
                                    <p>{jobOrder.customerAddress}</p>
                                </div>
                            )}
                            <p className="mt-0.5"><span className="font-medium text-gray-600">Job Date:</span> {format(new Date(jobOrder.date), "PPP")}</p>
                        </div>
                        <div className="text-right">
                             <p><span className="font-medium text-gray-600">Order Type:</span> <span className="font-bold">{isRental ? 'Rental Order' : 'Non-Rental Order'}</span></p>
                             <p><span className="font-medium text-gray-600">Status:</span> {jobOrder.status}</p>
                             <p><span className="font-medium text-gray-600">Deadline:</span> {jobOrder.deadline ? format(new Date(jobOrder.deadline), "PPP") : 'N/A'}</p>
                        </div>
                    </div>
                </section>
                
                {jobOrder.generalRemark && (
                  <section className="my-2 text-xs break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                      <h3 className="font-semibold text-xs mb-1 border-b pb-0.5">General Remarks:</h3>
                      <p className="text-gray-700 p-1.5 border rounded-md bg-gray-50 whitespace-pre-line text-xs">{jobOrder.generalRemark}</p>
                  </section>
                )}
                
                <section className="my-2.5">
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5">Items & Services</h3>
                    <Table className="border border-black border-collapse text-xs">
                        <TableHeader>
                            <TableRow style={{ backgroundColor: tableHeaderBg, pageBreakInside: 'avoid', breakInside: 'avoid' }} className="border-b border-black">
                                <TableHead className="w-10 border-r border-black text-black py-1 px-2 text-[11px] font-bold text-center">S/N</TableHead>
                                {hasPartNumber && <TableHead className="w-24 border-r border-black text-black py-1 px-2 text-[11px] font-bold text-center">Part #</TableHead>}
                                <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Description</TableHead>
                                <TableHead className="text-center w-20 border-r border-black text-black py-1 px-2 text-[11px] font-bold">Qty</TableHead>
                                {isRental && <TableHead className="text-center w-20 border-r border-black text-black py-1 px-2 text-[11px] font-bold">Days</TableHead>}
                                {!effectiveHidePrices && <TableHead className="text-right w-32 border-r border-black text-black py-1 px-2 text-[11px] font-bold">{isRental ? 'Rate / Day' : 'Unit Price'}</TableHead>}
                                {!effectiveHidePrices && <TableHead className="text-right w-32 border-r border-black text-black py-1 px-2 text-[11px] font-bold">Total</TableHead>}
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(itemsToDisplay && itemsToDisplay.length > 0 ? itemsToDisplay : jobOrder.items).map((item, index) => {
                                const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((jobOrder.rentalDays && jobOrder.rentalDays > 0) ? jobOrder.rentalDays : 0);
                                const daysMultiplier = itemDays > 0 ? itemDays : 1;
                                const lineTotal = isRental
                                    ? (item.price || 0) * item.quantity * daysMultiplier
                                    : (item.price || 0) * item.quantity;
                                return (
                                <TableRow key={item.id} className="border-b border-black" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                    <TableCell className="border-r border-black py-1 px-2 text-center font-mono text-[11px]">{index + 1}</TableCell>
                                    {hasPartNumber && (
                                        <TableCell className="border-r border-black py-1 px-2 text-center font-mono text-[11px] font-semibold text-gray-800">
                                            {item.partNumber || '—'}
                                        </TableCell>
                                    )}
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">
                                        <div>
                                            <p className="font-medium text-[11px] leading-tight">{item.description}</p>
                                            {item.remark && item.remark !== 'Pending' && <p className="text-[10px] text-gray-500 italic pl-1.5 mt-0.5">- {item.remark}</p>}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center border-r border-black font-medium py-1 px-2 text-[11px]">{item.quantity}</TableCell>
                                    {isRental && <TableCell className="text-center border-r border-black font-semibold py-1 px-2 text-[11px]">{itemDays > 0 ? itemDays : '—'}</TableCell>}
                                    {!effectiveHidePrices && <TableCell className="text-right border-r border-black py-1 px-2 text-[11px] font-mono">{currencySymbol}{formatNumber(conv(item.price || 0))}</TableCell>}
                                    {!effectiveHidePrices && <TableCell className="text-right border-r border-black py-1 px-2 text-[11px] font-semibold font-mono">{currencySymbol}{formatNumber(conv(lineTotal))}</TableCell>}
                                </TableRow>
                            );})}
                        </TableBody>
                    </Table>

                    {isRental && (jobOrder.rentalCharges?.length || 0) > 0 && !effectiveHidePrices && (
                        <div className="mt-2.5 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                            <h4 className="font-semibold text-xs uppercase tracking-wider text-gray-700 mb-1">Additional Rental Charges</h4>
                            <Table className="border border-black border-collapse text-xs">
                                <TableHeader>
                                    <TableRow style={{ backgroundColor: tableHeaderBg, pageBreakInside: 'avoid', breakInside: 'avoid' }} className="border-b border-black">
                                        <TableHead className="w-10 border-r border-black text-black py-1 px-2 text-[11px] font-bold text-center">S/N</TableHead>
                                        <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Charge Description</TableHead>
                                        <TableHead className="text-right w-36 border-r border-black text-black py-1 px-2 text-[11px] font-bold">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {jobOrder.rentalCharges!.map((ch, idx) => (
                                        <TableRow key={ch.id || idx} className="border-b border-black" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                            <TableCell className="border-r border-black py-1 px-2 text-center font-mono text-[11px]">{idx + 1}</TableCell>
                                            <TableCell className="border-r border-black py-1 px-2 text-[11px] font-medium">{ch.name}</TableCell>
                                            <TableCell className="text-right border-r border-black py-1 px-2 text-[11px] font-mono font-semibold">{currencySymbol}{formatNumber(conv(ch.amount))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </section>

                {!effectiveHidePrices && (
                  <section className="my-2.5 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5">Financial Summary</h3>
                    <div className="flex justify-end mt-1.5">
                        <div className="w-1/2 space-y-1 text-xs">
                            <div className="flex justify-between"><span className="text-gray-600">Associated Internal Cost:</span><span className="font-mono">{currencySymbol}{formatNumber(conv(associatedCost))}</span></div>
                            <Separator className="my-1" />
                            {isRental && (
                                <div className="space-y-0.5 pb-1 border-b text-xs">
                                    <div className="flex justify-between text-gray-600"><span>Equipment Rental {(jobOrder.rentalDays && jobOrder.rentalDays > 0) ? `(${jobOrder.rentalDays} day(s))` : '(Daily Rate)'}:</span><span className="font-mono">{currencySymbol}{formatNumber(conv(equipmentRentalSubtotal))}</span></div>
                                    {(jobOrder.rentalCharges || []).map((ch, idx) => (
                                        <div key={ch.id || idx} className="flex justify-between text-gray-600"><span>• {ch.name || 'Additional Charge'}:</span><span className="font-mono">{currencySymbol}{formatNumber(conv(ch.amount || 0))}</span></div>
                                    ))}
                                </div>
                            )}
                            <div className="space-y-0.5 pb-1 border-b text-xs">
                                <div className="flex justify-between text-gray-700">
                                    <span>Gross Total:</span>
                                    <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(subtotalBeforeDiscount))}</span>
                                </div>
                                {discountAmount > 0 && (
                                    <div className="flex justify-between text-emerald-700 font-medium">
                                        <span>Less: Discount {!isExplicitFlatDiscount && jobOrder.discountPercentage ? `(${jobOrder.discountPercentage}%)` : ''}:</span>
                                        <span className="font-mono">-{currencySymbol}{formatNumber(conv(discountAmount))}</span>
                                    </div>
                                )}
                                {(discountAmount > 0 && taxCalcs.length > 0) && (
                                    <div className="flex justify-between text-gray-600 pt-0.5">
                                        <span>Subtotal (Excl. Tax):</span>
                                        <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(totalCost))}</span>
                                    </div>
                                )}
                            </div>
                            
                            {taxCalcs.length > 0 && (
                                <div className="space-y-0.5 pb-1 border-b text-xs">
                                    {taxCalcs.map(tax => (
                                        <div key={tax.id} className="flex justify-between text-gray-600">
                                            <span>Add: {formatTaxDisplayName(tax)}</span>
                                            <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(tax.calculatedAmount))}</span>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="flex justify-between p-1 rounded font-bold" style={{ backgroundColor: invoiceTotalBg }}>
                                <span>Net Total:</span>
                                <span className="font-bold font-mono">{currencySymbol}{formatNumber(conv(finalGrandTotal))}</span>
                            </div>
                            
                            <Separator className="my-1" />
                            {(jobOrder.payments || []).map(p => (<div key={p.id} className="flex justify-between text-gray-600"><span>Payment ({format(new Date(p.date), 'MMM d, yyyy')})</span><span className="font-mono">({currencySymbol}{formatNumber(conv(p.amount))})</span></div>))}
                            <div className="flex justify-between font-semibold"><span>Total Paid:</span><span className="font-mono">{currencySymbol}{formatNumber(conv(totalPaid))}</span></div>
                            <Separator className="my-1" />
                            <div className="flex justify-between font-bold text-sm"><span>Balance Due:</span><span className="font-mono">{currencySymbol}{formatNumber(conv(balanceDue))}</span></div>
                        </div>
                    </div>
                    <div className="mt-2 text-xs italic">
                        <p><span className="font-bold not-italic">Amount in words:</span> {numberToWords(conv(finalGrandTotal), activeCurrency)}</p>
                    </div>
                    {isConverted && (
                        <div className="mt-1.5 text-[11px] text-gray-600 italic bg-gray-50 border border-gray-200 rounded p-1.5">
                            <span className="font-semibold not-italic">Currency Exchange Note: </span>
                            Converted from {origCurrency} to {activeCurrency} at exchange rate 1 {origCurrency} = {convRate < 1 ? convRate.toFixed(4) : convRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {activeCurrency}. (Original Net Total: {getCurrencySymbol(origCurrency)}{formatNumber(finalGrandTotal)})
                        </div>
                    )}
                  </section>
                )}

                <section className="my-2.5">
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>Movement Log</h3>
                    {jobOrder.movements && jobOrder.movements.length > 0 ? (
                        <div className="space-y-1.5 pt-0.5">
                            {jobOrder.movements.map((mv, i) => (
                                <div key={mv.id} className="text-xs border p-1.5 rounded bg-gray-50/50 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                    <p className="font-bold text-blue-700">{mv.type.toUpperCase()} MOVEMENT - {format(new Date(mv.date), "MMM d, yyyy h:mm a")}</p>
                                    <p className="mt-0.5"><span className="font-semibold">Recipient:</span> {mv.recipientName}</p>
                                    <p className="text-gray-500 italic">"{mv.details}"</p>
                                    <p className="mt-0.5"><span className="font-semibold">Items:</span> {mv.items.join(', ')}</p>
                                </div>
                            ))}
                        </div>
                    ) : <p className="text-xs text-gray-500 italic">No physical movements recorded.</p>}
                </section>

                <section className="my-2.5">
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>Associated Requests</h3>
                     {jobOrderRequests.length > 0 ? (
                        <Table className="border border-black border-collapse text-xs">
                            <TableHeader>
                                <TableRow style={{ backgroundColor: tableHeaderBg, pageBreakInside: 'avoid', breakInside: 'avoid' }} className="border-b border-black break-inside-avoid">
                                    <TableHead className="w-10 border-r border-black text-black py-1 px-2 text-[11px] font-bold text-center">S/N</TableHead>
                                    <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Date</TableHead>
                                    <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Description</TableHead>
                                    {!effectiveHidePrices && <TableHead className="text-right border-r border-black text-black py-1 px-2 text-[11px] font-bold">Cost</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {jobOrderRequests.map((req, index) => (
                                <TableRow key={req.id} className="border-b border-black break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                    <TableCell className="border-r border-black py-1 px-2 text-center font-mono text-[11px]">{index + 1}</TableCell>
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">{format(new Date(req.date), "PPP")}</TableCell>
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">{req.description}</TableCell>
                                    {!effectiveHidePrices && <TableCell className="text-right border-r border-black py-1 px-2 text-[11px] font-mono">{currencySymbol}{formatNumber(conv(req.totalCost))}</TableCell>}
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-xs text-gray-500 italic">No requests for this job.</p>}
                </section>

                <section className="my-2.5">
                    <h3 className="font-semibold text-xs mb-1 border-b pb-0.5 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>Complaint History</h3>
                     {jobComplaints.length > 0 ? (
                        <Table className="border border-black border-collapse text-xs">
                            <TableHeader>
                                <TableRow style={{ backgroundColor: tableHeaderBg, pageBreakInside: 'avoid', breakInside: 'avoid' }} className="border-b border-black break-inside-avoid">
                                    <TableHead className="w-10 border-r border-black text-black py-1 px-2 text-[11px] font-bold text-center">S/N</TableHead>
                                    <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Date</TableHead>
                                    <TableHead className="border-r border-black text-black py-1 px-2 text-[11px] font-bold">Subject</TableHead>
                                    <TableHead className="text-black border-r border-black py-1 px-2 text-[11px] font-bold">Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                            {jobComplaints.map((complaint, index) => (
                                <TableRow key={complaint.id} className="border-b border-black break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                    <TableCell className="border-r border-black py-1 px-2 text-center font-mono text-[11px]">{index + 1}</TableCell>
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">{format(new Date(complaint.date), "PPP")}</TableCell>
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">{complaint.subject}</TableCell>
                                    <TableCell className="border-r border-black py-1 px-2 text-[11px]">{complaint.status}</TableCell>
                                </TableRow>
                            ))}
                            </TableBody>
                        </Table>
                    ) : <p className="text-xs text-gray-500 italic">No complaints logged for this job.</p>}
                </section>

                {selectedBankAccounts && selectedBankAccounts.length > 0 && (
                    <section className="my-2.5 text-xs break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                        <h3 className="font-bold mb-1.5 text-xs uppercase tracking-wider text-gray-500">BANK / PAYMENT DETAILS:</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {selectedBankAccounts.map(acc => (
                                <div key={acc.id} className="p-2 border rounded bg-gray-50 space-y-0.5">
                                    <p><span className="font-semibold">Bank:</span> {acc.bankName}</p>
                                    <p><span className="font-semibold">Account Name:</span> {acc.accountName}</p>
                                    <p><span className="font-semibold">Account Number:</span> <span className="font-mono">{acc.accountNumber}</span></p>
                                    {showSortCode && acc.sortCode && (
                                        <p><span className="font-semibold">Sort Code:</span> <span className="font-mono">{acc.sortCode}</span></p>
                                    )}
                                    {showSwiftCode && acc.swiftCode && (
                                        <p><span className="font-semibold">Swift Code:</span> <span className="font-mono">{acc.swiftCode}</span></p>
                                    )}
                                    {showCorrespondingBank && acc.correspondingBank && (
                                        <p><span className="font-semibold">Corresponding Bank:</span> {acc.correspondingBank}</p>
                                    )}
                                </div>
                            ))}
                        </div>
                        {paymentTerms && paymentTerms.trim().length > 0 && (
                            <div className="mt-2 p-2 border rounded bg-gray-50/90 text-xs">
                                <span className="font-semibold text-gray-700">Terms of Payment: </span>
                                <span className="text-gray-800">{paymentTerms}</span>
                            </div>
                        )}
                    </section>
                )}

                 <footer className="mt-auto pt-4 text-xs text-gray-500 space-y-2 break-inside-avoid" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                    <p className="text-center text-[11px]">This is a system-generated report.</p>
                </footer>
            </div>
        );
    }


    return (
      <div ref={ref} className="bg-white text-black px-7 py-5 font-sans w-[210mm] min-h-[297mm] flex flex-col relative overflow-hidden box-border">
        {/* Invoice Payment Status Watermark */}
        {type === 'Invoice' && !hideInvoicePaymentStatus && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden" aria-hidden="true">
                <div 
                    className={`transform -rotate-30 text-7xl md:text-8xl font-black uppercase tracking-widest border-[10px] px-14 py-4 rounded-3xl select-none text-center ${
                        effectivePaymentStatus === 'Fully Paid'
                            ? 'text-emerald-600/10 border-emerald-600/15 print:text-emerald-700/20 print:border-emerald-700/25'
                            : effectivePaymentStatus === 'Partially Paid'
                            ? 'text-amber-600/10 border-amber-600/15 print:text-amber-700/20 print:border-amber-700/25'
                            : 'text-rose-600/10 border-rose-600/15 print:text-rose-700/20 print:border-rose-700/25'
                    }`}
                >
                    {effectivePaymentStatus === 'Fully Paid' ? 'PAID' : effectivePaymentStatus === 'Partially Paid' ? 'PARTIALLY PAID' : 'UNPAID'}
                </div>
            </div>
        )}

        {useBannerHeader ? (
          <header className="pb-3 border-b mb-1 relative z-10">
            <div className="w-full flex justify-center items-center mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={businessProfile!.headerBannerUrl!}
                alt={`${businessProfile?.name || 'Company'} Header`}
                className="w-full max-h-36 sm:max-h-40 object-contain object-top"
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex justify-between items-end pt-1">
              <div className="text-xs space-y-0.5 text-gray-600">
                <p>
                  <span className="font-semibold text-gray-700">Initiator:</span> {effectiveInitiatorName}
                  {effectiveInitiatorPortfolio ? <span className="text-gray-500 font-medium ml-1">({effectiveInitiatorPortfolio})</span> : null}
                </p>
                {effectiveInitiatorEmail && <p><span className="font-semibold text-gray-700">Email:</span> {effectiveInitiatorEmail}</p>}
              </div>
              <div className="text-right">
                <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
                {type === 'Invoice' || type === 'Proforma Invoice' ? (
                    <>
                        <p className="text-sm">Job Order No: {jobOrder.jobOrderNumber}</p>
                        <p className="text-sm font-bold">{type === 'Proforma Invoice' ? 'Proforma Invoice No:' : 'Invoice No:'} {invoiceNumber}</p>
                        {effectivePoNumber && <p className="text-sm font-semibold text-gray-800">PO No: {effectivePoNumber}</p>}
                        {activeWaybillNumber && <p className="text-sm font-semibold text-emerald-800">Delivery Waybill: #{activeWaybillNumber}</p>}
                    </>
                ) : (
                    <>
                        <p className="text-sm">Ref No: {documentNumber}</p>
                        {effectivePoNumber && <p className="text-sm font-semibold">PO No: {effectivePoNumber}</p>}
                        {type !== 'Waybill' && activeWaybillNumber && <p className="text-sm font-semibold text-emerald-800">Waybill Ref: #{activeWaybillNumber}</p>}
                    </>
                )}
                <p className="text-sm">Date: {format(generatedDate ? new Date(generatedDate) : new Date(), "PPP")}</p>
                {type !== 'Waybill' && (
                    <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
                )}
                
                {/* Invoice Payment Status Badge */}
                {type === 'Invoice' && !hideInvoicePaymentStatus && (
                    <div className="mt-2 flex justify-end">
                        {effectivePaymentStatus === 'Fully Paid' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-emerald-50 text-emerald-800 border-2 border-emerald-600 shadow-sm print:border-emerald-700 print:text-emerald-900 print:bg-emerald-50">
                                <Check className="h-3.5 w-3.5 stroke-[3]" />
                                PAID IN FULL
                            </span>
                        ) : effectivePaymentStatus === 'Partially Paid' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-amber-50 text-amber-900 border-2 border-amber-500 shadow-sm print:border-amber-700 print:text-amber-950 print:bg-amber-50">
                                <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" />
                                PARTIALLY PAID ({currencySymbol}{formatNumber(conv(totalPaid))} of {currencySymbol}{formatNumber(conv(finalGrandTotal))})
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-rose-50 text-rose-800 border-2 border-rose-500 shadow-sm print:border-rose-700 print:text-rose-900 print:bg-rose-50">
                                PAYMENT DUE / UNPAID
                            </span>
                        )}
                    </div>
                )}

                {/* Waybill Type Badge */}
                {type === 'Waybill' && (
                    <div className="mt-2 flex justify-end">
                        {effectiveRecipientType === 'Partner' ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-amber-50 text-amber-950 border-2 border-amber-500 shadow-sm print:border-amber-700 print:text-amber-950 print:bg-amber-50">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 stroke-[2.5]" />
                                Waybill for Movement only and not Delivery
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-emerald-50 text-emerald-950 border-2 border-emerald-600 shadow-sm print:border-emerald-700 print:text-emerald-950 print:bg-emerald-50">
                                <CheckCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0 stroke-[2.5]" />
                                Original waybill for delivery to Client
                            </span>
                        )}
                    </div>
                )}
              </div>
            </div>
          </header>
        ) : (
          <header className="flex justify-between items-start pb-3 border-b relative z-10">
            <div className="flex items-center gap-4">
              {businessProfile?.logoUrl && (
                  <div className="relative h-16 w-auto shrink-0 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                          src={businessProfile.logoUrl}
                          alt={`${businessProfile.name || 'Company'} Logo`}
                          className="max-h-16 max-w-[140px] object-contain shrink-0"
                          crossOrigin="anonymous"
                          referrerPolicy="no-referrer"
                      />
                  </div>
              )}
              <div>
                <h1 className="text-2xl font-bold" style={{ color: businessNameColor }}>{businessProfile?.name || 'Your Company'}</h1>
                 {businessProfile?.slogan && <p className="text-sm italic text-gray-600">{businessProfile.slogan}</p>}
                  <div className="text-xs space-y-px mt-1">
                      {businessProfile?.address && <p>{businessProfile.address}</p>}
                      <p>
                        <span className="font-semibold">Initiator:</span> {effectiveInitiatorName}
                        {effectiveInitiatorPortfolio ? <span className="text-gray-500 font-medium ml-1">({effectiveInitiatorPortfolio})</span> : null}
                      </p>
                      {effectiveInitiatorEmail && <p><span className="font-semibold">Email:</span> {effectiveInitiatorEmail}</p>}
                      {businessProfile?.phone && <p><span className="font-semibold">Phone:</span> {businessProfile.phone}</p>}
                  </div>
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-3xl font-bold uppercase text-gray-700">{documentTitle}</h2>
              {type === 'Invoice' || type === 'Proforma Invoice' ? (
                  <>
                      <p className="text-sm">Job Order No: {jobOrder.jobOrderNumber}</p>
                      <p className="text-sm font-bold">{type === 'Proforma Invoice' ? 'Proforma Invoice No:' : 'Invoice No:'} {invoiceNumber}</p>
                      {effectivePoNumber && <p className="text-sm font-semibold text-gray-800">PO No: {effectivePoNumber}</p>}
                      {activeWaybillNumber && <p className="text-sm font-semibold text-emerald-800">Delivery Waybill: #{activeWaybillNumber}</p>}
                  </>
              ) : (
                  <>
                      <p className="text-sm">Ref No: {documentNumber}</p>
                      {effectivePoNumber && <p className="text-sm font-semibold">PO No: {effectivePoNumber}</p>}
                      {type !== 'Waybill' && activeWaybillNumber && <p className="text-sm font-semibold text-emerald-800">Waybill Ref: #{activeWaybillNumber}</p>}
                  </>
              )}
              <p className="text-sm">Date: {format(generatedDate ? new Date(generatedDate) : new Date(), "PPP")}</p>
              {type !== 'Waybill' && (
                  <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
              )}
              
              {/* Invoice Payment Status Badge */}
              {type === 'Invoice' && !hideInvoicePaymentStatus && (
                  <div className="mt-2 flex justify-end">
                      {effectivePaymentStatus === 'Fully Paid' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-emerald-50 text-emerald-800 border-2 border-emerald-600 shadow-sm print:border-emerald-700 print:text-emerald-900 print:bg-emerald-50">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                              PAID IN FULL
                          </span>
                      ) : effectivePaymentStatus === 'Partially Paid' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-amber-50 text-amber-900 border-2 border-amber-500 shadow-sm print:border-amber-700 print:text-amber-950 print:bg-amber-50">
                              <AlertTriangle className="h-3.5 w-3.5 stroke-[2.5]" />
                              PARTIALLY PAID ({currencySymbol}{formatNumber(conv(totalPaid))} of {currencySymbol}{formatNumber(conv(finalGrandTotal))})
                          </span>
                      ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest bg-rose-50 text-rose-800 border-2 border-rose-500 shadow-sm print:border-rose-700 print:text-rose-900 print:bg-rose-50">
                              PAYMENT DUE / UNPAID
                          </span>
                      )}
                  </div>
              )}

              {/* Waybill Type Badge */}
              {type === 'Waybill' && (
                  <div className="mt-2 flex justify-end">
                      {effectiveRecipientType === 'Partner' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-amber-50 text-amber-950 border-2 border-amber-500 shadow-sm print:border-amber-700 print:text-amber-950 print:bg-amber-50">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 stroke-[2.5]" />
                              Waybill for Movement only and not Delivery
                          </span>
                      ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider bg-emerald-50 text-emerald-950 border-2 border-emerald-600 shadow-sm print:border-emerald-700 print:text-emerald-950 print:bg-emerald-50">
                              <CheckCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0 stroke-[2.5]" />
                              Original waybill for delivery to Client
                          </span>
                      )}
                  </div>
              )}
            </div>
          </header>
        )}

        {/* Business Registration Number & Tax Identification Number Bar */}
        {(businessProfile?.registrationNumber || ((type === 'Invoice' || type === 'Proforma Invoice') && businessProfile?.taxIdentificationNumber)) && (
            <div className="mt-2 mb-1 py-1 px-2.5 bg-gray-50 border border-gray-200 rounded text-[11px] text-gray-700 flex flex-wrap items-center justify-between gap-2 z-10 relative break-inside-avoid print:bg-gray-50" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                {businessProfile?.registrationNumber ? (
                    <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-gray-800">Business Reg. No:</span>
                        <span className="font-mono font-semibold text-black">{businessProfile.registrationNumber}</span>
                    </div>
                ) : <div />}
                {(type === 'Invoice' || type === 'Proforma Invoice') && businessProfile?.taxIdentificationNumber && (
                    <div className="flex items-center gap-1.5 ml-auto">
                        <span className="font-semibold text-gray-800">Tax ID (TIN):</span>
                        <span className="font-mono font-semibold text-black">{businessProfile.taxIdentificationNumber}</span>
                    </div>
                )}
            </div>
        )}

        {/* Waybill Prominent Full-Width Banner */}
        {type === 'Waybill' && (
            <div className={`mt-3 py-1.5 px-3 rounded text-xs font-black uppercase tracking-wider flex items-center justify-between border-2 z-10 relative ${
                effectiveRecipientType === 'Partner'
                    ? 'bg-amber-50/90 border-amber-500 text-amber-950 print:border-amber-600 print:text-amber-950'
                    : 'bg-emerald-50/90 border-emerald-600 text-emerald-950 print:border-emerald-700 print:text-emerald-950'
            }`}>
                <span className="flex items-center gap-2">
                    {effectiveRecipientType === 'Partner' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 stroke-[2.5]" />
                    ) : (
                        <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 stroke-[2.5]" />
                    )}
                    <span>
                        {effectiveRecipientType === 'Partner'
                            ? 'Waybill for Movement only and not Delivery'
                            : 'Original waybill for delivery to Client'}
                    </span>
                </span>
                <span className="text-[10px] font-bold opacity-80">
                    {effectiveRecipientType === 'Partner' ? 'THIRD-PARTY / SUBCONTRACTOR' : 'ORIGINAL CLIENT SHIPMENT'}
                </span>
            </div>
        )}

        <section className="my-3 grid grid-cols-2 gap-6 text-xs relative z-10">
            <div>
                <div className="flex items-center gap-2 mb-1.5">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-gray-500">{type === 'Waybill' ? 'DELIVER TO:' : 'BILLED TO:'}</h3>
                    {type === 'Waybill' && (
                        effectiveRecipientType === 'Partner' ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-400">
                                Movement Only
                            </span>
                        ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-400">
                                Original Client
                            </span>
                        )
                    )}
                </div>
                <p className="font-bold">{recipientName || jobOrder.customerName}</p>
                {effectiveContactPerson && (
                    <p className="text-gray-800 mt-1 font-medium">
                        <span className="font-semibold text-gray-600">Contact Person:</span> {effectiveContactPerson}
                    </p>
                )}
                {(recipientAddress || jobOrder.customerAddress) && <p className="text-gray-600 whitespace-pre-line mt-0.5">{recipientAddress || jobOrder.customerAddress}</p>}
            </div>
             <div className="text-right">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                    {isRental ? 'Rental Order' : 'Non-Rental Order'}
                </p>
                {(type === 'Invoice' || type === 'Proforma Invoice') && (
                    <>
                        <h3 className="font-semibold mb-1">Job Order No:</h3>
                        <p className="text-gray-700">{jobOrder.jobOrderNumber}</p>
                    </>
                )}
                {effectivePoNumber && (
                    <div className="mt-1">
                        <h3 className="font-semibold mb-0.5">Customer PO No:</h3>
                        <p className="text-gray-900 font-bold">{effectivePoNumber}</p>
                    </div>
                )}
                {activeWaybillNumber && (
                    <div className="mt-1">
                        <h3 className="font-semibold mb-0.5 text-emerald-900">Delivery Waybill:</h3>
                        <p className="text-emerald-800 font-bold">
                            #{activeWaybillNumber}
                            {activeWaybillDate ? ` (${format(new Date(activeWaybillDate), 'MMM d, yyyy')})` : ''}
                        </p>
                    </div>
                )}
                <h3 className="font-semibold mb-1 mt-2">Job Date:</h3>
                <p className="text-gray-700">{format(new Date(jobOrder.date), "PPP")}</p>
                {isRental && (
                    <div className="mt-1 text-xs">
                        <span className="font-semibold text-gray-600">Rental Period:</span>{' '}
                        <span className="font-medium">
                            {jobOrder.rentalDays && jobOrder.rentalDays > 0 && jobOrder.rentalEndDate ? (
                                <>
                                    {format(new Date(jobOrder.rentalStartDate || jobOrder.date), "MMM d, yyyy")} – {format(new Date(jobOrder.rentalEndDate), "MMM d, yyyy")} ({jobOrder.rentalDays} {jobOrder.rentalDays === 1 ? 'Day' : 'Days'})
                                </>
                            ) : jobOrder.rentalStartDate ? (
                                <>From {format(new Date(jobOrder.rentalStartDate), "MMM d, yyyy")} (Open-Ended / Days: —)</>
                            ) : (
                                <>Open-Ended (Return Date Undetermined / Days: —)</>
                            )}
                        </span>
                    </div>
                )}
            </div>
        </section>

        {(waybillRemark || jobOrder.generalRemark) && (
          <section className="my-2 text-xs space-y-1.5">
              {type === 'Waybill' && waybillRemark && (
                <div>
                  <h3 className="font-bold mb-1 text-xs uppercase tracking-wider text-gray-500">Movement / Delivery Remark:</h3>
                  <p className="text-gray-700 p-2 border rounded bg-gray-50/70 whitespace-pre-line">{waybillRemark}</p>
                </div>
              )}
              {jobOrder.generalRemark && (
                <div>
                  <h3 className="font-bold mb-1 text-xs uppercase tracking-wider text-gray-500">Remarks:</h3>
                  <p className="text-gray-700 p-2 border rounded bg-gray-50/70 whitespace-pre-line">{jobOrder.generalRemark}</p>
                </div>
              )}
          </section>
        )}

        {isSplit && (
            <div className="my-2 p-2 rounded bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center justify-between print:border-amber-400">
                <span className="font-bold flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-600"></span>
                    Split Valuation Notice: Generated at {splitPercentage}% of original order rate.
                </span>
                <span className="font-medium text-amber-900 font-mono">
                    (Original 100% Net Total: {currencySymbol}{formatNumber(conv(finalGrandTotal / splitFactor))})
                </span>
            </div>
        )}

        <section className="my-2.5 flex-1">
          <Table className="border border-black border-collapse text-xs">
            <TableHeader>
              <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                <TableHead className="w-10 border-r border-black text-black py-1.5 px-2 text-xs font-bold text-center">S/N</TableHead>
                {hasPartNumber && (
                  <TableHead className="w-28 border-r border-black text-black py-1.5 px-2 text-xs font-bold text-center">Part #</TableHead>
                )}
                <TableHead className="border-r border-black text-black py-1.5 px-2 text-xs font-bold">{type === 'Waybill' ? 'Equipment / Item Description' : (isRental ? 'Equipment Description' : 'Item / Service Description')}</TableHead>
                <TableHead className="text-center w-20 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Quantity</TableHead>
                {isRental && <TableHead className="text-center w-20 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Days</TableHead>}
                {type !== 'Waybill' && !effectiveHidePrices && (
                  <TableHead className="text-right w-32 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                    {isSplit 
                      ? `RATE ${splitPercentage}% (${activeCurrency})` 
                      : (isRental ? 'Rate / Day' : 'Unit Price')}
                  </TableHead>
                )}
                {type !== 'Waybill' && !effectiveHidePrices && (
                  <TableHead className="text-right w-32 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                    {isSplit 
                      ? `TOTAL ${splitPercentage}% (${activeCurrency})` 
                      : 'Total Price'}
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemsToDisplay.map((item, index) => {
                const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((jobOrder.rentalDays && jobOrder.rentalDays > 0) ? jobOrder.rentalDays : 0);
                const daysMultiplier = itemDays > 0 ? itemDays : 1;
                const scaledPrice = (item.price || 0) * splitFactor;
                const lineTotal = isRental 
                  ? scaledPrice * item.quantity * daysMultiplier
                  : scaledPrice * item.quantity;

                return (
                  <TableRow key={index} className="border-b border-black">
                    <TableCell className="border-r border-black py-1.5 px-2 text-center font-mono text-xs">{index + 1}</TableCell>
                    {hasPartNumber && (
                      <TableCell className="border-r border-black py-1.5 px-2 text-center font-mono text-xs font-semibold text-gray-800">
                        {item.partNumber || '—'}
                      </TableCell>
                    )}
                    <TableCell className="border-r border-black py-1.5 px-2 text-xs">
                      <p className="font-medium">{item.description}</p>
                      {item.remark && item.remark !== 'Pending' && <p className="text-[11px] text-gray-500 italic pl-2">- {item.remark}</p>}
                    </TableCell>
                    <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                    {isRental && <TableCell className="text-center border-r border-black font-semibold py-1.5 px-2 text-xs">{itemDays > 0 ? itemDays : '—'}</TableCell>}
                    {type !== 'Waybill' && !effectiveHidePrices && <TableCell className="text-right border-r border-black py-1.5 px-2 text-xs font-mono">{currencySymbol}{formatNumber(conv(scaledPrice))}</TableCell>}
                    {type !== 'Waybill' && !effectiveHidePrices && <TableCell className="text-right border-r border-black font-semibold py-1.5 px-2 text-xs font-mono">{currencySymbol}{formatNumber(conv(lineTotal))}</TableCell>}
                  </TableRow>
                );
              })}
              {itemsToDisplay.length === 0 && (
                <TableRow>
                  <TableCell colSpan={(isRental ? (type === 'Waybill' || effectiveHidePrices ? 4 : 6) : (type === 'Waybill' || effectiveHidePrices ? 3 : 5)) + (hasPartNumber ? 1 : 0)} className="text-center py-8 text-gray-500 border-r border-black">{type === 'Waybill' ? 'No completed items to ship.' : 'No items listed for this job.'}</TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {isRental && (jobOrder.rentalCharges?.length || 0) > 0 && type !== 'Waybill' && !effectiveHidePrices && (
            <div className="mt-2.5">
              <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 mb-1">Additional Rental Charges</h4>
              <Table className="border border-black border-collapse text-xs">
                <TableHeader>
                  <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                    <TableHead className="w-10 border-r border-black text-black py-1.5 px-2 text-xs font-bold text-center">S/N</TableHead>
                    <TableHead className="border-r border-black text-black py-1.5 px-2 text-xs font-bold">Charge Description</TableHead>
                    <TableHead className="text-right w-32 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isSplit ? `Amount ${splitPercentage}%` : 'Amount'}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobOrder.rentalCharges!.map((ch, idx) => (
                    <TableRow key={ch.id || idx} className="border-b border-black">
                      <TableCell className="border-r border-black py-1.5 px-2 text-center font-mono text-xs">{idx + 1}</TableCell>
                      <TableCell className="border-r border-black py-1.5 px-2 font-medium text-xs">{ch.name}</TableCell>
                      <TableCell className="text-right border-r border-black py-1.5 px-2 font-mono text-xs">{currencySymbol}{formatNumber(conv((ch.amount || 0) * splitFactor))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {type !== 'Waybill' && !effectiveHidePrices && (
            <div className="flex justify-end mt-2.5">
                <div className="w-1/2 space-y-1.5 text-xs">
                    {isRental && (
                      <div className="space-y-0.5 pb-1 border-b text-xs">
                        <div className="flex justify-between text-gray-600">
                          <span>Equipment Rental {(jobOrder.rentalDays && jobOrder.rentalDays > 0) ? `(${jobOrder.rentalDays} day(s))` : '(Daily Rate)'} {isSplit ? `(${splitPercentage}%)` : ''}:</span>
                          <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(equipmentRentalSubtotal))}</span>
                        </div>
                        {(jobOrder.rentalCharges || []).map((ch, idx) => (
                          <div key={ch.id || idx} className="flex justify-between text-gray-600">
                            <span>• {ch.name || 'Other Charge'} {isSplit ? `(${splitPercentage}%)` : ''}:</span>
                            <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv((ch.amount || 0) * splitFactor))}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* Gross Total and Discount */}
                    <div className="space-y-0.5 pb-1 border-b text-xs">
                        <div className="flex justify-between text-gray-700">
                          <span>Gross Total {isSplit ? `(${splitPercentage}%):` : ':'}</span>
                          <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(subtotalBeforeDiscount))}</span>
                        </div>
                        {discountAmount > 0 && (
                          <div className="flex justify-between text-emerald-700 font-medium">
                            <span>Less: Discount {!isExplicitFlatDiscount && jobOrder.discountPercentage ? `(${jobOrder.discountPercentage}%)` : ''}:</span>
                            <span className="font-mono">-{currencySymbol}{formatNumber(conv(discountAmount))}</span>
                          </div>
                        )}
                        {(discountAmount > 0 && taxCalcs.length > 0) && (
                          <div className="flex justify-between text-gray-600 pt-0.5">
                            <span>Subtotal (Excl. Tax):</span>
                            <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(totalCost))}</span>
                          </div>
                        )}
                    </div>

                    {/* Taxes (e.g. VAT) */}
                    {taxCalcs.length > 0 && (
                        <div className="space-y-0.5 pb-1 border-b text-xs">
                            {taxCalcs.map(tax => (
                                 <div key={tax.id} className="flex justify-between text-gray-600">
                                     <span>Add: {formatTaxDisplayName(tax)}</span>
                                     <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(tax.calculatedAmount))}</span>
                                 </div>
                            ))}
                        </div>
                    )}

                    {/* Final Net Total */}
                    <div 
                      className="flex justify-between p-1.5 rounded" 
                      style={{ 
                        backgroundColor: type === 'Quote' ? quoteTotalBg : (type === 'Proforma Invoice' ? '#e0f2fe' : invoiceTotalBg) 
                      }}
                    >
                        <span className="font-bold text-xs uppercase tracking-wide">Net Total {isSplit ? `(${splitPercentage}%):` : ':'}</span>
                        <span className="font-bold font-mono text-sm">{currencySymbol}{formatNumber(conv(finalGrandTotal))}</span>
                    </div>
                    {type === 'Invoice' && !hideInvoicePaymentStatus && (
                        <>
                            <Separator className="my-1" />
                            {(jobOrder.payments || []).map(p => (
                                <div key={p.id} className="flex justify-between text-gray-600 text-xs">
                                    <span>Payment ({format(new Date(p.date), 'MMM d, yyyy')}) - {p.method}</span>
                                    <span className="font-mono">({currencySymbol}{formatNumber(conv(p.amount * (isSplit ? splitFactor : 1)))})</span>
                                </div>
                            ))}
                            <div className="flex justify-between font-semibold text-xs">
                                <span>Total Paid{isSplit ? ` (${splitPercentage}%):` : ':'}</span>
                                <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(effectiveTotalPaid))}</span>
                            </div>
                            <Separator className="my-1" />
                            <div className="flex justify-between font-bold text-sm">
                                <span>Balance Due:</span>
                                <span className="font-mono text-base">{currencySymbol}{formatNumber(conv(balanceDue))}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>
           )}

           {type !== 'Waybill' && !effectiveHidePrices && (
               <div className="mt-1.5 text-xs italic">
                   <p><span className="font-bold not-italic">Amount in words:</span> {numberToWords(conv(finalGrandTotal), activeCurrency)}</p>
               </div>
           )}

           {isConverted && type !== 'Waybill' && (
               <div className="mt-1.5 text-[11px] text-gray-600 italic bg-gray-50 border border-gray-200 rounded p-1.5">
                   <span className="font-semibold not-italic">Currency Exchange Note: </span>
                   Converted from {origCurrency} to {activeCurrency} at exchange rate 1 {origCurrency} = {convRate < 1 ? convRate.toFixed(4) : convRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {activeCurrency}. (Original Net Total: {getCurrencySymbol(origCurrency)}{formatNumber(finalGrandTotal)})
               </div>
           )}

           {(type === 'Invoice' || type === 'Proforma Invoice') && selectedBankAccounts && selectedBankAccounts.length > 0 && (
               <section className="my-3 text-xs">
                   <h3 className="font-bold mb-1.5 text-xs uppercase tracking-wider text-gray-500">{type === 'Proforma Invoice' ? 'PAYMENT / BANK TRANSFER DETAILS:' : 'PAYMENT INFORMATION:'}</h3>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                       {selectedBankAccounts.map(acc => (
                           <div key={acc.id} className="p-2 border rounded bg-gray-50 space-y-0.5">
                               <p><span className="font-semibold">Bank:</span> {acc.bankName}</p>
                               <p><span className="font-semibold">Account Name:</span> {acc.accountName}</p>
                               <p><span className="font-semibold">Account Number:</span> <span className="font-mono">{acc.accountNumber}</span></p>
                               {showSortCode && acc.sortCode && (
                                   <p><span className="font-semibold">Sort Code:</span> <span className="font-mono">{acc.sortCode}</span></p>
                               )}
                               {showSwiftCode && acc.swiftCode && (
                                   <p><span className="font-semibold">Swift Code:</span> <span className="font-mono">{acc.swiftCode}</span></p>
                               )}
                               {showCorrespondingBank && acc.correspondingBank && (
                                   <p><span className="font-semibold">Corresponding Bank:</span> {acc.correspondingBank}</p>
                               )}
                           </div>
                       ))}
                   </div>
                   {paymentTerms && paymentTerms.trim().length > 0 && (
                       <div className="mt-2 p-2 border rounded bg-gray-50/90 text-xs">
                           <p><span className="font-semibold text-gray-700">Terms of Payment:</span> <span className="text-gray-900 font-medium">{paymentTerms}</span></p>
                       </div>
                   )}
               </section>
           )}

           {type === 'Proforma Invoice' && (
               <div className="mt-2 p-2 rounded bg-sky-50 border border-sky-200 text-[11px] text-sky-900">
                   <p><span className="font-semibold">Notice:</span> This is a Proforma Invoice issued for preview, internal approvals, advance payment, or bank transfer purposes. It is not a commercial tax invoice or legal demand for payment.</p>
               </div>
           )}

        </section>

        <footer className="mt-auto pt-4 text-xs text-gray-500 space-y-3">
            <div className="grid grid-cols-2 gap-12">
                <div className="text-center">
                    <div className="h-11 flex items-end justify-center pb-0.5">
                        {effectiveSignerSignatureUrl ? (
                            <div className="flex items-center justify-center gap-1.5">
                                {isSigningForAnother && (
                                    <span className="font-serif italic font-bold text-xs text-gray-800">For:</span>
                                )}
                                <img
                                    src={effectiveSignerSignatureUrl}
                                    alt="Authorized Signature"
                                    className="h-10 max-w-[140px] object-contain"
                                />
                            </div>
                        ) : (
                            authorizedSignatory ? (
                                <div className="flex items-center justify-center gap-1.5">
                                    {isSigningForAnother && (
                                        <span className="font-serif italic font-bold text-xs text-gray-800">For:</span>
                                    )}
                                    <span className="font-serif italic font-semibold text-xs text-gray-800 tracking-wide">
                                        {isSigningForAnother ? effectiveSignerName : authorizedSignatory}
                                    </span>
                                </div>
                            ) : null
                        )}
                    </div>
                    <Separator className="bg-black h-[1px] mb-1.5"/>
                    <p className="text-[11px] font-semibold text-gray-800 uppercase tracking-wider">Authorized Signature</p>
                    {authorizedSignatory && (
                        <p className="text-xs font-bold text-gray-900 mt-0.5">{authorizedSignatory}</p>
                    )}
                    {effectiveAuthSignatoryTitle && (
                        <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{effectiveAuthSignatoryTitle}</p>
                    )}
                </div>
                 <div className="text-center">
                    <div className="h-11 flex items-end justify-center pb-0.5">
                        {/* Always empty for Customer Signatory so the customer can physically hand-sign */}
                    </div>
                    <Separator className="bg-black h-[1px] mb-1.5"/>
                    <p className="text-[11px] font-semibold text-gray-800 uppercase tracking-wider">Customer Signature</p>
                    {customerSignatory && (
                        <p className="text-xs font-bold text-gray-900 mt-0.5">{customerSignatory}</p>
                    )}
                    {customerSignatory && (
                        <p className="text-[10px] text-gray-500 italic">
                            {customerSignatory.trim().toLowerCase() === (recipientName || jobOrder.customerName || '').trim().toLowerCase()
                                ? 'Client / Customer'
                                : 'Contact Person / Representative'}
                        </p>
                    )}
                </div>
            </div>
          <p className="text-center text-[11px]">Thank you for your business!</p>
        </footer>
      </div>
    );
  }
);
PrintableDocument.displayName = "PrintableDocument";
