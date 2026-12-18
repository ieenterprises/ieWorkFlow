"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { PoDisplayMode, Request } from "@/lib/types";
import { useSettings } from "@/hooks/use-settings";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import Image from "next/image";
import { numberToWords, cn } from "@/lib/utils";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { getCurrencySymbol } from "@/lib/currency";

type PrintableRequestProps = {
  data: Request;
  type: 'Request' | 'Requisition';
  displayCurrency?: string;
  conversionRate?: number;
  originalCurrency?: string;
  splitPercentage?: number;
  headerStyle?: 'standard' | 'banner';
  isRequestMode?: boolean;
  isVendorMode?: boolean;

  // Header Initiator
  initiatorName?: string;
  initiatorEmail?: string;

  // Standard PO Details & Terms Overrides
  vendorName?: string;
  vendorAddress?: string;
  shipToName?: string;
  shipToAddress?: string;
  quoteRefNumber?: string;
  validityPeriod?: string;
  vendorContactPerson?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  vendorCode?: string;
  termsAndConditions?: string;
  poDisplayMode?: PoDisplayMode;

  // Signatories
  requesterSignatory?: string;
  requesterSignatoryTitle?: string;
  requesterSignerName?: string;
  requesterSignatureUrl?: string;

  reviewerSignatory?: string;
  reviewerSignatoryTitle?: string;
  reviewerSignerName?: string;
  reviewerSignatureUrl?: string;
  reviewerDate?: string;

  authorizerSignatory?: string;
  authorizerSignatoryTitle?: string;
  authorizerSignerName?: string;
  authorizerSignatureUrl?: string;

  receivedBySignatory?: string;
  receivedBySignatoryTitle?: string;
  receivedBySignerName?: string;
  receivedBySignatureUrl?: string;
};

export const PrintableRequest = React.forwardRef<HTMLDivElement, PrintableRequestProps>(
  ({
    data,
    type,
    displayCurrency,
    conversionRate,
    originalCurrency,
    splitPercentage,
    headerStyle,
    isRequestMode,
    isVendorMode,
    initiatorName,
    initiatorEmail,
    vendorName,
    vendorAddress,
    shipToName,
    shipToAddress,
    quoteRefNumber,
    validityPeriod,
    vendorContactPerson,
    vendorPhone,
    vendorEmail,
    vendorCode,
    termsAndConditions,
    poDisplayMode,
    requesterSignatory,
    requesterSignatoryTitle,
    requesterSignerName,
    requesterSignatureUrl,
    reviewerSignatory,
    reviewerSignatoryTitle,
    reviewerSignerName,
    reviewerSignatureUrl,
    reviewerDate,
    authorizerSignatory,
    authorizerSignatoryTitle,
    authorizerSignerName,
    authorizerSignatureUrl,
    receivedBySignatory,
    receivedBySignatoryTitle,
    receivedBySignerName,
    receivedBySignatureUrl,
  }, ref) => {
    const { users, jobOrders, suppliers = [], currency, businessProfile, loggedInUser } = useSettings();
    const canViewFinancials = canUserViewFinancials(loggedInUser);

    const activeCurrency = displayCurrency || data.currency || currency || 'NGN';
    const convRate = (conversionRate !== undefined && conversionRate > 0) ? conversionRate : 1;
    const currencySymbol = getCurrencySymbol(activeCurrency);
    const origCurrency = originalCurrency || data.currency || currency || 'NGN';
    const isConverted = Boolean(displayCurrency && displayCurrency !== origCurrency && convRate !== 1);
    const conv = (amount: number) => Math.round(((amount || 0) * convRate) * 100) / 100;
    
    const isSplit = Boolean(splitPercentage && splitPercentage > 0 && splitPercentage !== 100);
    const splitFactor = isSplit ? (splitPercentage! / 100) : 1;

    const themeColors = businessProfile?.themeColors || ['#000000', '#fef08a', '#fef08a', '#22c55e'];
    const businessNameColor = themeColors[0];
    const tableHeaderBg = themeColors[1];
    const totalBg = themeColors[3];

    const useBannerHeader = (headerStyle === 'banner' || (!headerStyle && businessProfile?.headerStyle === 'banner') || (!headerStyle && !businessProfile?.headerStyle && !!businessProfile?.headerBannerUrl)) && !!businessProfile?.headerBannerUrl;

    const formatNumber = (num: number) => {
      return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
    };

    const requester = users.find(u => u.id === data.requestedById);
    const creator = data.createdBy ? users.find(u => u.id === data.createdBy) : null;
    
    const stripVerbalRequestTag = (val?: string | null) =>
      (val || '').replace(/\s*\(Verbal Request\)/gi, '').trim();

    const approvalNames = (data.approvals || [])
        .map(approval => stripVerbalRequestTag(approval.userName))
        .filter(Boolean);

    const currentAssigneeNames = (data.assignedToIds || [])
        .map(id => users.find(u => u.id === id)?.name)
        .filter(Boolean);
    
    let fullAssigneeName = approvalNames.join(' -> ');
    if (data.status !== 'Approved' && data.status !== 'Rejected' && data.status !== 'Completed' && currentAssigneeNames.length > 0) {
        if (approvalNames.length === 0 || approvalNames[approvalNames.length - 1] !== currentAssigneeNames[0]) {
          fullAssigneeName += (fullAssigneeName ? ' -> ' : '') + currentAssigneeNames.join(', ');
        } else if (currentAssigneeNames.length > 1) {
          fullAssigneeName += ' -> ' + currentAssigneeNames.slice(1).join(', ');
        }
    }
    
    const isWorkflowStageNote = (userName?: string) => {
      const lower = (userName || '').toLowerCase();
      return (
        lower.includes('(reviewed)') ||
        lower.includes('moved for review') ||
        lower.includes('sent to ') ||
        lower.includes('returned to ') ||
        lower.includes('(cancelled)')
      );
    };

    const verbalApproval = (data.approvals || []).find(a => (a?.userName || '').includes('Verbal Consent'));
    const realApprovals = (data.approvals || []).filter(a => a?.userName && !isWorkflowStageNote(a.userName));
    const approverUser = data.approvedById ? users.find(u => u.id === data.approvedById) : null;
    const approvedByName = verbalApproval
      ? stripVerbalRequestTag(verbalApproval.userName)
      : approverUser
      ? approverUser.name
      : realApprovals.length > 0
      ? stripVerbalRequestTag(realApprovals[realApprovals.length - 1]?.userName) || 'N/A'
      : 'N/A';

    const receivedByName = data.receivedByName || (data.receivedById ? users.find(u => u.id === data.receivedById)?.name : null);

    // 1. Requester Signatory Resolution
    const defaultRequesterName = requester?.name || creator?.name || '';
    const effectiveRequesterSignatory = requesterSignatory !== undefined ? requesterSignatory : defaultRequesterName;
    const effectiveRequesterSignatoryTitle = requesterSignatoryTitle !== undefined 
      ? requesterSignatoryTitle 
      : (requester?.portfolio || requester?.department || '');
    const effectiveRequesterSignerName = requesterSignerName !== undefined 
      ? requesterSignerName 
      : effectiveRequesterSignatory;
    const effectiveRequesterSignatureUrl = requesterSignatureUrl !== undefined 
      ? requesterSignatureUrl 
      : (users.find(u => u.name === effectiveRequesterSignerName || u.id === effectiveRequesterSignerName)?.signatureUrl || '');
    const isRequesterSigningFor = Boolean(
      effectiveRequesterSignatory && 
      effectiveRequesterSignerName && 
      effectiveRequesterSignerName.trim().toLowerCase() !== effectiveRequesterSignatory.trim().toLowerCase()
    );

    // 2. Reviewer Signatory Resolution
    const reviewerUser = data.reviewedById ? users.find(u => u.id === data.reviewedById) : null;
    const defaultReviewerName = data.reviewedByName || reviewerUser?.name || '';
    const effectiveReviewerSignatory = reviewerSignatory !== undefined ? reviewerSignatory : defaultReviewerName;
    const effectiveReviewerSignatoryTitle = reviewerSignatoryTitle !== undefined
      ? reviewerSignatoryTitle
      : (reviewerUser?.portfolio || reviewerUser?.department || (effectiveReviewerSignatory ? 'Reviewer' : ''));
    const effectiveReviewerSignerName = reviewerSignerName !== undefined
      ? reviewerSignerName
      : effectiveReviewerSignatory;
    const effectiveReviewerSignatureUrl = reviewerSignatureUrl !== undefined
      ? reviewerSignatureUrl
      : (users.find(u => u.name === effectiveReviewerSignerName || u.id === effectiveReviewerSignerName)?.signatureUrl || '');
    const isReviewerSigningFor = Boolean(
      effectiveReviewerSignatory &&
      effectiveReviewerSignerName &&
      effectiveReviewerSignerName.trim().toLowerCase() !== effectiveReviewerSignatory.trim().toLowerCase()
    );

    // 3. Authorizer Signatory Resolution
    const defaultAuthorizerName = approvedByName !== 'N/A' ? approvedByName : '';
    const effectiveAuthorizerSignatory = stripVerbalRequestTag(authorizerSignatory !== undefined ? authorizerSignatory : defaultAuthorizerName);
    const effectiveAuthorizerSignatoryTitle = authorizerSignatoryTitle !== undefined
      ? authorizerSignatoryTitle
      : (approverUser?.portfolio || approverUser?.department || (effectiveAuthorizerSignatory ? 'Authorizer / Approver' : ''));
    const effectiveAuthorizerSignerName = stripVerbalRequestTag(authorizerSignerName !== undefined
      ? authorizerSignerName
      : effectiveAuthorizerSignatory);
    const effectiveAuthorizerSignatureUrl = authorizerSignatureUrl !== undefined
      ? authorizerSignatureUrl
      : (users.find(u => u.name === effectiveAuthorizerSignerName || u.id === effectiveAuthorizerSignerName)?.signatureUrl || '');
    const isAuthorizerSigningFor = Boolean(
      effectiveAuthorizerSignatory &&
      effectiveAuthorizerSignerName &&
      effectiveAuthorizerSignerName.trim().toLowerCase() !== effectiveAuthorizerSignatory.trim().toLowerCase()
    );

    // 3. Received By Signatory Resolution
    const defaultReceiverName = receivedByName || '';
    const receiverUser = data.receivedById ? users.find(u => u.id === data.receivedById) : null;
    const effectiveReceivedBySignatory = receivedBySignatory !== undefined ? receivedBySignatory : defaultReceiverName;
    const effectiveReceivedBySignatoryTitle = receivedBySignatoryTitle !== undefined
      ? receivedBySignatoryTitle
      : (receiverUser?.portfolio || receiverUser?.department || '');
    const effectiveReceivedBySignerName = receivedBySignerName !== undefined
      ? receivedBySignerName
      : effectiveReceivedBySignatory;
    const effectiveReceivedBySignatureUrl = receivedBySignatureUrl !== undefined
      ? receivedBySignatureUrl
      : (users.find(u => u.name === effectiveReceivedBySignerName || u.id === effectiveReceivedBySignerName)?.signatureUrl || '');
    const isReceivedBySigningFor = Boolean(
      effectiveReceivedBySignatory &&
      effectiveReceivedBySignerName &&
      effectiveReceivedBySignerName.trim().toLowerCase() !== effectiveReceivedBySignatory.trim().toLowerCase()
    );

    const isNonCurrentAsset =
      data.requestAssociation === 'NON_CURRENT_ASSET' ||
      data.expenditureType === 'CAPEX' ||
      data.expenseCategoryId === 'MANUAL_ASSET' ||
      data.expenseCategoryName?.toLowerCase().includes('non-current asset');
    const isForStock = !isNonCurrentAsset && (data.requestAssociation === 'FOR_STOCK' || (!data.requestAssociation && (data.jobOrderId === 'FOR_STOCK' || Boolean(data.isPurchaseForStock))));
    const isFromStock = !isNonCurrentAsset && !isForStock && (data.requestAssociation === 'FROM_STOCK' || (!data.requestAssociation && (data.jobOrderId === 'FROM_STOCK' || Boolean(data.isStockRequisition))));
    const reqAssocLabel = isNonCurrentAsset
      ? 'Non-Current Asset (Fixed Asset / CAPEX)'
      : isForStock
      ? 'For Stock (Restocking)'
      : isFromStock
      ? 'From Stock (Store Issue)'
      : 'General Expense';

    const jobOrder = (!isNonCurrentAsset && !isForStock && data.jobOrderId && data.jobOrderId !== 'FROM_STOCK' && data.jobOrderId !== 'FOR_STOCK' && data.jobOrderId !== 'NON_CURRENT_ASSET' && data.jobOrderId !== 'GENERAL_EXPENSE') 
      ? jobOrders.find(jo => jo.id === data.jobOrderId) 
      : null;

    const documentTitle = isRequestMode 
      ? (type === 'Request' ? "Request for Materials" : "Purchase Request") 
      : (type === 'Request' ? "Request for Materials" : "Purchase Order");

    const resolvedInitiatorName = initiatorName !== undefined ? initiatorName : (loggedInUser?.name || '');
    const resolvedInitiatorUser = resolvedInitiatorName
      ? users.find(u => u.name === resolvedInitiatorName || u.id === resolvedInitiatorName)
      : null;
    const resolvedInitiatorEmail = initiatorEmail !== undefined
      ? initiatorEmail
      : (resolvedInitiatorUser?.email || (resolvedInitiatorName === loggedInUser?.name ? loggedInUser?.email || '' : '') || '');

    const matchedSupplier = useMemo(() => {
      if (!suppliers || suppliers.length === 0) return null;
      if (data.vendorId) {
        const byId = suppliers.find(s => s.id === data.vendorId);
        if (byId) return byId;
      }
      if (data.vendorName && data.vendorName !== '—') {
        const norm = data.vendorName.trim().toLowerCase();
        return suppliers.find(s => (s.name || '').trim().toLowerCase() === norm) || null;
      }
      return null;
    }, [suppliers, data.vendorId, data.vendorName]);

    const resolvedSupplierName = vendorName !== undefined
      ? vendorName.trim()
      : ((data.vendorName && data.vendorName !== '—') ? data.vendorName : (matchedSupplier?.name || ''));
    const resolvedSupplierAddress = vendorAddress !== undefined
      ? vendorAddress.trim()
      : (data.vendorAddress || matchedSupplier?.address || '');
    const resolvedSupplierContact = vendorContactPerson !== undefined
      ? vendorContactPerson
      : (data.vendorContactPerson ?? matchedSupplier?.contactPerson ?? '');
    const resolvedSupplierEmail = vendorEmail !== undefined
      ? vendorEmail
      : (data.vendorEmail ?? matchedSupplier?.email ?? '');
    const resolvedSupplierPhone = vendorPhone !== undefined
      ? vendorPhone
      : (data.vendorPhone ?? matchedSupplier?.phone ?? '');
    const resolvedSupplierCode = vendorCode !== undefined
      ? vendorCode
      : (data.vendorCode ?? matchedSupplier?.vendorCode ?? '');

    const effectiveShipToNameOverride = shipToName !== undefined ? shipToName.trim() : (data.shipToName || '').trim();
    const effectiveShipToAddressOverride = shipToAddress !== undefined ? shipToAddress.trim() : (data.shipToAddress || '').trim();
    const resolvedBuyerName = effectiveShipToNameOverride || businessProfile?.name || '';
    const resolvedBuyerAddress = effectiveShipToAddressOverride || businessProfile?.address || '';
    const resolvedQuoteRef = quoteRefNumber !== undefined
      ? quoteRefNumber
      : (data.quoteRefNumber ?? '');
    const resolvedValidity = validityPeriod !== undefined
      ? validityPeriod
      : (data.validityPeriod ?? '');
    const resolvedTerms = (
      termsAndConditions !== undefined
        ? termsAndConditions
        : (data.termsAndConditions ?? businessProfile?.defaultPoTerms ?? '')
    ).trim();

    const activePoDisplayMode: PoDisplayMode = poDisplayMode || data.poDisplayMode || 'supplier_and_terms';
    const canShowPoMetaBoxes = !isRequestMode && type === 'Requisition' && !isFromStock;
    const showSupplierBox = canShowPoMetaBoxes && (
      activePoDisplayMode === 'supplier_only' ||
      activePoDisplayMode === 'supplier_and_buyer' ||
      activePoDisplayMode === 'supplier_and_terms' ||
      activePoDisplayMode === 'all'
    );
    const showBuyerBox = canShowPoMetaBoxes && (
      activePoDisplayMode === 'supplier_and_buyer' ||
      activePoDisplayMode === 'all'
    );
    const showTermsBox = !isRequestMode && Boolean(resolvedTerms) && (
      activePoDisplayMode === 'terms_only' ||
      activePoDisplayMode === 'supplier_and_terms' ||
      activePoDisplayMode === 'all'
    );
    const showUomColumn = !isRequestMode && (Boolean(isVendorMode) || (data.items || []).some(it => Boolean(it.uom && String(it.uom).trim())));
    
    const requestSubtotal = useMemo(() => {
      if (data.items && data.items.length > 0) {
        const sum = data.items.reduce((acc, it) => acc + ((it.price || 0) * splitFactor) * it.quantity, 0);
        if (sum > 0) return sum;
      }
      return ((data.totalCost || 0) + (data.discount || 0)) * splitFactor;
    }, [data.items, data.totalCost, data.discount, splitFactor]);

    const discountAmount = useMemo(() => {
      if (data.discount && Number(data.discount) > 0) {
        return Math.min(requestSubtotal, Number(data.discount) * splitFactor);
      }
      if (data.discountPercentage && Number(data.discountPercentage) > 0) {
        return (requestSubtotal * Number(data.discountPercentage)) / 100;
      }
      return 0;
    }, [data.discountPercentage, data.discount, requestSubtotal, splitFactor]);

    const scaledTotalCost = Math.max(0, requestSubtotal - discountAmount);
    const totalPaid = (data.payments || []).reduce((acc, p) => acc + p.amount, 0);
    const effectiveTotalPaid = isSplit ? Math.round(totalPaid * splitFactor * 100) / 100 : totalPaid;
    const balanceDue = Math.max(0, scaledTotalCost - effectiveTotalPaid);
    
    const showCreatedBy = creator && creator.id !== requester?.id;

    return (
      <div ref={ref} className="bg-white text-black px-7 py-5 font-sans w-[210mm] min-h-[297mm] flex flex-col box-border">
        {useBannerHeader ? (
          <header className="pb-3 border-b mb-2">
            <div className="w-full flex justify-center items-center mb-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={businessProfile!.headerBannerUrl!}
                alt={`${businessProfile?.name || 'Company'} Header`}
                className="w-full max-h-36 sm:max-h-40 object-contain object-top shrink-0"
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex justify-between items-end pt-1">
              <div className="text-xs space-y-0.5 text-gray-600">
                {resolvedInitiatorName && <p><span className="font-semibold text-gray-700">Initiator:</span> {resolvedInitiatorName}</p>}
                {resolvedInitiatorEmail && <p><span className="font-semibold text-gray-700">Email:</span> {resolvedInitiatorEmail}</p>}
              </div>
              <div className="text-right">
                <h2 className="text-2xl font-bold uppercase text-gray-800 tracking-wide">{documentTitle}</h2>
                <p className="text-xs font-mono font-semibold text-gray-800">Ref ID: {isRequestMode ? data.id.substring(0, 8).toUpperCase() : (data.purchaseOrderNumber || data.id.substring(0, 8))}</p>
                <p className="text-xs text-gray-600">Date: {format(new Date(data.date), "PPP")}</p>
                {isRequestMode ? (
                  <p className="text-xs font-semibold text-blue-700 mt-0.5">Mode: <span className="font-bold">Request</span></p>
                ) : (
                  <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
                )}
              </div>
            </div>
          </header>
        ) : (
          <header className="flex justify-between items-start pb-3 border-b">
            <div className="flex items-center gap-3">
              {businessProfile?.logoUrl && (
                  <div className="relative h-14 w-auto shrink-0 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                          src={businessProfile.logoUrl}
                          alt={`${businessProfile.name || 'Company'} Logo`}
                          className="max-h-14 max-w-[130px] object-contain shrink-0"
                          crossOrigin="anonymous"
                          referrerPolicy="no-referrer"
                      />
                  </div>
              )}
              <div>
                <h1 className="text-xl font-bold" style={{ color: businessNameColor }}>{businessProfile?.name || 'Your Company'}</h1>
                {businessProfile?.slogan && <p className="text-xs italic text-gray-600">{businessProfile.slogan}</p>}
                  <div className="text-[11px] space-y-0.5 mt-0.5 text-gray-600">
                      {businessProfile?.address && <p>{businessProfile.address}</p>}
                      {resolvedInitiatorName && <p><span className="font-semibold text-gray-700">Initiator:</span> {resolvedInitiatorName}</p>}
                      {resolvedInitiatorEmail && <p><span className="font-semibold text-gray-700">Email:</span> {resolvedInitiatorEmail}</p>}
                      {businessProfile?.phone && <p><span className="font-semibold text-gray-700">Phone:</span> {businessProfile.phone}</p>}
                  </div>
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-2xl font-bold uppercase text-gray-700">{documentTitle}</h2>
              <p className="text-xs font-mono font-semibold text-gray-800">Ref ID: {isRequestMode ? data.id.substring(0, 8).toUpperCase() : (data.purchaseOrderNumber || data.id.substring(0, 8))}</p>
              <p className="text-xs text-gray-600">Date: {format(new Date(data.date), "PPP")}</p>
              {isRequestMode ? (
                <p className="text-xs font-semibold text-blue-700 mt-0.5">Mode: <span className="font-bold">Request</span></p>
              ) : (
                <p className="text-xs font-semibold text-gray-700 mt-0.5">Currency: <span className="font-bold">{activeCurrency} ({currencySymbol})</span></p>
              )}
            </div>
          </header>
        )}

        {/* Business Registration Number Bar */}
        {businessProfile?.registrationNumber && (
            <div className="mt-2 mb-1 py-1 px-2.5 bg-gray-50 border border-gray-200 rounded text-[11px] text-gray-700 flex items-center gap-1.5 z-10 relative break-inside-avoid print:bg-gray-50" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                <span className="font-semibold text-gray-800">Business Reg. No:</span>
                <span className="font-mono font-semibold text-black">{businessProfile.registrationNumber}</span>
            </div>
        )}

        {(showSupplierBox || showBuyerBox) && (
          <section className="my-2 border border-black text-xs">
            <div className={cn("grid", showSupplierBox && showBuyerBox ? "grid-cols-2 divide-x divide-black" : "grid-cols-1")}>
              {showSupplierBox && (
                <div className="p-2.5 space-y-1">
                  <h3 className="font-bold text-[11px] uppercase tracking-wider text-gray-800 border-b border-gray-300 pb-0.5">
                    Supplier / Vendor Details
                  </h3>
                  <div className={cn(
                    "gap-x-4 gap-y-0.5 text-[11px]",
                    showBuyerBox ? "grid grid-cols-[88px_1fr]" : "grid grid-cols-2"
                  )}>
                    {showBuyerBox ? (
                      <>
                        <span className="font-semibold text-gray-600">Supplier:</span>
                        <span className="font-bold text-gray-900">{resolvedSupplierName || 'N/A'}</span>
                        {resolvedSupplierAddress && (
                          <>
                            <span className="font-semibold text-gray-600">Address:</span>
                            <span className="text-gray-800">{resolvedSupplierAddress}</span>
                          </>
                        )}
                        {resolvedSupplierContact && (
                          <>
                            <span className="font-semibold text-gray-600">Contact:</span>
                            <span className="text-gray-900 font-medium">{resolvedSupplierContact}</span>
                          </>
                        )}
                        {resolvedSupplierEmail && (
                          <>
                            <span className="font-semibold text-gray-600">Email:</span>
                            <span className="text-gray-800">{resolvedSupplierEmail}</span>
                          </>
                        )}
                        {resolvedSupplierPhone && (
                          <>
                            <span className="font-semibold text-gray-600">Telephone:</span>
                            <span className="text-gray-800">{resolvedSupplierPhone}</span>
                          </>
                        )}
                        {resolvedSupplierCode && (
                          <>
                            <span className="font-semibold text-gray-600">Vendor No.:</span>
                            <span className="font-mono text-gray-900">{resolvedSupplierCode}</span>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="grid grid-cols-[82px_1fr] gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-gray-600">Supplier:</span>
                          <span className="font-bold text-gray-900">{resolvedSupplierName || 'N/A'}</span>
                          {resolvedSupplierAddress && (
                            <>
                              <span className="font-semibold text-gray-600">Address:</span>
                              <span className="text-gray-800">{resolvedSupplierAddress}</span>
                            </>
                          )}
                          {resolvedSupplierCode && (
                            <>
                              <span className="font-semibold text-gray-600">Vendor No.:</span>
                              <span className="font-mono text-gray-900">{resolvedSupplierCode}</span>
                            </>
                          )}
                        </div>
                        <div className="grid grid-cols-[82px_1fr] gap-x-2 gap-y-0.5">
                          {resolvedSupplierContact && (
                            <>
                              <span className="font-semibold text-gray-600">Contact:</span>
                              <span className="text-gray-900 font-medium">{resolvedSupplierContact}</span>
                            </>
                          )}
                          {resolvedSupplierEmail && (
                            <>
                              <span className="font-semibold text-gray-600">Email:</span>
                              <span className="text-gray-800">{resolvedSupplierEmail}</span>
                            </>
                          )}
                          {resolvedSupplierPhone && (
                            <>
                              <span className="font-semibold text-gray-600">Telephone:</span>
                              <span className="text-gray-800">{resolvedSupplierPhone}</span>
                            </>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {showBuyerBox && (
                <div className="p-2.5 space-y-1">
                  <h3 className="font-bold text-[11px] uppercase tracking-wider text-gray-800 border-b border-gray-300 pb-0.5">
                    Buyer &amp; Ship To
                  </h3>
                  <div className="grid grid-cols-[88px_1fr] gap-x-2 gap-y-0.5 text-[11px]">
                    <span className="font-semibold text-gray-600">Buyer:</span>
                    <span className="font-bold text-gray-900">{resolvedBuyerName || 'N/A'}</span>
                    {resolvedBuyerAddress && (
                      <>
                        <span className="font-semibold text-gray-600">Address:</span>
                        <span className="text-gray-800">{resolvedBuyerAddress}</span>
                      </>
                    )}
                    {(data.buyerContactName || resolvedInitiatorName) && (
                      <>
                        <span className="font-semibold text-gray-600">Contact:</span>
                        <span className="text-gray-900 font-medium">{data.buyerContactName || resolvedInitiatorName}</span>
                      </>
                    )}
                    {(resolvedInitiatorEmail || businessProfile?.email) && (
                      <>
                        <span className="font-semibold text-gray-600">Email:</span>
                        <span className="text-gray-800">{resolvedInitiatorEmail || businessProfile?.email}</span>
                      </>
                    )}
                    {businessProfile?.phone && (
                      <>
                        <span className="font-semibold text-gray-600">Telephone:</span>
                        <span className="text-gray-800">{businessProfile.phone}</span>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
            {(resolvedQuoteRef || resolvedValidity) && (
              <div className="border-t border-black px-2.5 py-1 bg-gray-50 flex flex-wrap items-center gap-x-6 gap-y-0.5 text-[11px]">
                {resolvedQuoteRef && (
                  <span>
                    <strong className="text-gray-700">Quote / Contract Ref:</strong>{' '}
                    <span className="font-mono font-semibold text-black">{resolvedQuoteRef}</span>
                  </span>
                )}
                {resolvedValidity && (
                  <span>
                    <strong className="text-gray-700">Validity:</strong>{' '}
                    <span className="font-semibold text-black">{resolvedValidity}</span>
                  </span>
                )}
              </div>
            )}
          </section>
        )}

        <section className="my-2.5 grid grid-cols-2 gap-6 text-xs">
            <div>
                <h3 className="font-bold mb-1 text-xs text-gray-500 uppercase tracking-wider">Details:</h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                    <span className="font-medium text-gray-600">Requested By:</span>
                    <span className="text-gray-900 font-medium">{effectiveRequesterSignatory || requester?.name || 'N/A'}</span>

                    <span className="font-medium text-gray-600">Reviewed By:</span>
                    <span className="text-gray-900 font-medium">{effectiveReviewerSignatory || 'Pending'}</span>

                    <span className="font-medium text-gray-600">Approved By:</span>
                    <span className="text-gray-900 font-medium">{effectiveAuthorizerSignatory || 'Pending'}</span>
                    {!showSupplierBox && type === 'Requisition' && !isFromStock && resolvedSupplierName && (
                        <>
                            <span className="font-medium text-gray-600">Vendor:</span>
                            <div className="flex flex-col">
                                <span className="text-gray-900 font-medium">{resolvedSupplierName}</span>
                                {resolvedSupplierAddress && <span className="text-[11px] text-gray-500">{resolvedSupplierAddress}</span>}
                            </div>
                        </>
                    )}
                </div>
            </div>
             <div>
                <h3 className="font-bold mb-1 text-xs text-gray-500 uppercase tracking-wider">
                    {isVendorMode ? "Request:" : "Request & Job Association:"}
                </h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                    <span className="font-medium text-gray-600">Request Type:</span>
                    <span className="font-semibold text-gray-800">{reqAssocLabel}</span>
                    {!isVendorMode && (
                        <>
                            <span className="font-medium text-gray-600">Job Order:</span>
                            <span className="text-gray-900">{jobOrder ? `#${jobOrder.jobOrderNumber} - ${jobOrder.customerName}` : 'None (No Job Linked)'}</span>
                        </>
                    )}
                </div>
            </div>
        </section>

        {data.description && (
            <section className="my-2 text-xs">
                <h3 className="font-bold mb-1 text-xs text-gray-500 uppercase tracking-wider">Description:</h3>
                <p className="text-gray-700 p-2 border rounded bg-gray-50/70">{data.description}</p>
            </section>
        )}

        {isSplit && !isFromStock && !isRequestMode && (
            <div className="my-2 p-2 rounded bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-center justify-between print:border-amber-400">
                <span className="font-bold flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-600"></span>
                    Split Valuation Notice: Generated at {splitPercentage}% of original requisition amount.
                </span>
                <span className="font-medium text-amber-900 font-mono">
                    (Original 100% Total Cost: {currencySymbol}{formatNumber(conv(data.totalCost))})
                </span>
            </div>
        )}

        <section className="my-2.5 flex-1">
          <Table className="border border-black border-collapse text-xs">
            <TableHeader>
              <TableRow style={{ backgroundColor: tableHeaderBg }} className="border-b border-black">
                <TableHead className="w-10 border-r border-black text-black py-1.5 px-2 text-xs font-bold text-center">S/N</TableHead>
                <TableHead className="border-r border-black text-black py-1.5 px-2 text-xs font-bold">Item Description</TableHead>
                {isRequestMode ? (
                  <TableHead className="text-center w-36 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Requested</TableHead>
                ) : !canViewFinancials ? (
                  <>
                    <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isForStock || isFromStock ? "Qty Requested" : "Quantity"}
                    </TableHead>
                    {isForStock && !isVendorMode && (
                      <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Stocked In</TableHead>
                    )}
                    {isFromStock && (
                      <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Issued</TableHead>
                    )}
                    <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Status</TableHead>
                  </>
                ) : isForStock ? (
                  <>
                    <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Requested</TableHead>
                    {!isVendorMode && (
                      <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Stocked In</TableHead>
                    )}
                    {showUomColumn && (
                      <TableHead className="text-center w-16 border-r border-black text-black py-1.5 px-2 text-xs font-bold">UoM</TableHead>
                    )}
                    <TableHead className="text-right w-28 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isSplit ? `RATE ${splitPercentage}% (${activeCurrency})` : 'Unit Price'}
                    </TableHead>
                    <TableHead className="text-right w-28 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isSplit ? `TOTAL ${splitPercentage}% (${activeCurrency})` : 'Total Price'}
                    </TableHead>
                  </>
                ) : isFromStock ? (
                  <>
                    <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Requested</TableHead>
                    <TableHead className="text-center w-24 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Qty Issued</TableHead>
                    {showUomColumn && (
                      <TableHead className="text-center w-16 border-r border-black text-black py-1.5 px-2 text-xs font-bold">UoM</TableHead>
                    )}
                    <TableHead className="text-right w-28 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Issue Mode</TableHead>
                    <TableHead className="text-right w-28 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Cost</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead className="text-center w-20 border-r border-black text-black py-1.5 px-2 text-xs font-bold">Quantity</TableHead>
                    {showUomColumn && (
                      <TableHead className="text-center w-16 border-r border-black text-black py-1.5 px-2 text-xs font-bold">UoM</TableHead>
                    )}
                    <TableHead className="text-right w-32 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isSplit ? `RATE ${splitPercentage}% (${activeCurrency})` : 'Unit Price'}
                    </TableHead>
                    <TableHead className="text-right w-32 border-r border-black text-black py-1.5 px-2 text-xs font-bold">
                      {isSplit ? `TOTAL ${splitPercentage}% (${activeCurrency})` : 'Total Price'}
                    </TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item, index) => {
                const isStockedIn = Boolean(data.isMovedToInventory || data.status === "Completed");
                const qtyStockedIn = isStockedIn ? (item.inspectedQuantity ?? item.utilizedQuantity ?? item.quantity) : 0;
                const isIssued = data.status === "Completed" || item.utilizedQuantity !== undefined;
                const qtyIssued = item.utilizedQuantity !== undefined ? item.utilizedQuantity : (data.status === "Completed" ? item.quantity : 0);
                const scaledPrice = (item.price || 0) * splitFactor;
                const lineTotal = scaledPrice * item.quantity;

                return (
                  <TableRow key={item.id} className="border-b border-black">
                    <TableCell className="border-r border-black py-1.5 px-2 text-center font-mono text-xs">{index + 1}</TableCell>
                    <TableCell className="border-r border-black py-1.5 px-2 font-medium text-xs">{item.name}</TableCell>
                    {isRequestMode ? (
                      <TableCell className="text-center border-r border-black font-semibold py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                    ) : !canViewFinancials ? (
                      <>
                        <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                        {isForStock && !isVendorMode && (
                          <TableCell className="text-center border-r border-black font-semibold text-emerald-800 py-1.5 px-2 text-xs">
                            {isStockedIn ? qtyStockedIn : "0 (Pending)"}
                          </TableCell>
                        )}
                        {isFromStock && (
                          <TableCell className="text-center border-r border-black font-semibold text-blue-800 py-1.5 px-2 text-xs">
                            {isIssued ? qtyIssued : "0 (Pending)"}
                          </TableCell>
                        )}
                        <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">
                          {isFromStock ? (
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-900 border border-blue-300">
                                Utilized
                              </span>
                              {item.returned && (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                  Returned
                                </span>
                              )}
                            </div>
                          ) : (
                            data.status === 'Completed' ? 'Fulfilled' : data.status === 'Approved' ? 'Approved' : 'Pending'
                          )}
                        </TableCell>
                      </>
                    ) : isForStock ? (
                      <>
                        <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                        {!isVendorMode && (
                          <TableCell className="text-center border-r border-black font-semibold text-emerald-800 py-1.5 px-2 text-xs">
                            {isStockedIn ? qtyStockedIn : "0 (Pending)"}
                          </TableCell>
                        )}
                        {showUomColumn && (
                          <TableCell className="text-center border-r border-black py-1.5 px-2 text-xs font-mono">
                            {item.uom || 'EA'}
                          </TableCell>
                        )}
                        <TableCell className="text-right border-r border-black py-1.5 px-2 text-xs font-mono">
                          {currencySymbol}{formatNumber(conv(scaledPrice))}
                        </TableCell>
                        <TableCell className="text-right border-r border-black font-semibold py-1.5 px-2 text-xs font-mono">
                          {currencySymbol}{formatNumber(conv(lineTotal))}
                        </TableCell>
                      </>
                    ) : isFromStock ? (
                      <>
                        <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                        <TableCell className="text-center border-r border-black font-semibold text-blue-800 py-1.5 px-2 text-xs">
                          {isIssued ? qtyIssued : "0 (Pending)"}
                        </TableCell>
                        {showUomColumn && (
                          <TableCell className="text-center border-r border-black py-1.5 px-2 text-xs font-mono">
                            {item.uom || 'EA'}
                          </TableCell>
                        )}
                        <TableCell className="text-center border-r border-black py-1.5 px-2 text-xs">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-900 border border-blue-300">
                              Utilized
                            </span>
                            {item.returned && (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                Returned
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right border-r border-black py-1.5 px-2 text-xs font-mono">No Cost</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell className="text-center border-r border-black font-medium py-1.5 px-2 text-xs">{item.quantity}</TableCell>
                        {showUomColumn && (
                          <TableCell className="text-center border-r border-black py-1.5 px-2 text-xs font-mono">
                            {item.uom || 'EA'}
                          </TableCell>
                        )}
                        <TableCell className="text-right border-r border-black py-1.5 px-2 text-xs font-mono">
                          {currencySymbol}{formatNumber(conv(scaledPrice))}
                        </TableCell>
                        <TableCell className="text-right border-r border-black font-semibold py-1.5 px-2 text-xs font-mono">
                          {currencySymbol}{formatNumber(conv(lineTotal))}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {isRequestMode ? (
            <div className="flex justify-end mt-2.5">
              <div className="w-64 p-2 rounded border border-gray-300 bg-gray-50 text-right text-xs">
                <div className="flex justify-between items-center text-gray-700">
                  <span className="font-semibold">Total Line Items:</span>
                  <span className="font-mono font-bold">{data.items.length}</span>
                </div>
                <div className="flex justify-between items-center text-gray-900 mt-1">
                  <span className="font-semibold">Total Qty Requested:</span>
                  <span className="font-mono font-bold text-sm">{data.items.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)} units</span>
                </div>
              </div>
            </div>
          ) : canViewFinancials ? (
            <>
              <div className="flex justify-end mt-2.5">
                <div className="w-1/2 space-y-1.5 text-xs">
                    {discountAmount > 0 && !isFromStock && (
                      <div className="space-y-0.5 pb-1 border-b text-[11px]">
                        <div className="flex justify-between text-gray-700">
                          <span>Subtotal {isSplit ? `(${splitPercentage}%):` : ':'}</span>
                          <span className="font-semibold font-mono">{currencySymbol}{formatNumber(conv(requestSubtotal))}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 font-medium">
                          <span>Discount Received {data.discountPercentage ? `(${data.discountPercentage}%)` : ''}:</span>
                          <span className="font-mono">-{currencySymbol}{formatNumber(conv(discountAmount))}</span>
                        </div>
                      </div>
                    )}
                    <div className="flex justify-between p-1.5 rounded" style={{ backgroundColor: totalBg }}>
                        <span className="font-bold">{discountAmount > 0 ? `Net Total Cost ${isSplit ? `(${splitPercentage}%):` : ':'}` : `Total Cost ${isSplit ? `(${splitPercentage}%):` : ':'}`}</span>
                        <span className="font-bold font-mono">
                          {isFromStock ? 'From Stock (No Cost)' : `${currencySymbol}${formatNumber(conv(scaledTotalCost))}`}
                        </span>
                    </div>
                    {!isFromStock && !isVendorMode && (data.payments || []).length > 0 && <Separator className="my-1" />}
                    {!isFromStock && !isVendorMode && (data.payments || []).map(p => (
                        <div key={p.id} className="flex justify-between text-gray-600 text-xs">
                            <span>Payment on {format(new Date(p.date), 'MMM d, yyyy')}</span>
                            <span className="font-mono">({currencySymbol}{formatNumber(conv(p.amount * (isSplit ? splitFactor : 1)))})</span>
                        </div>
                    ))}
                    {!isFromStock && !isVendorMode && (data.payments || []).length > 0 && (
                      <>
                        <div className="flex justify-between font-semibold text-xs">
                            <span>Total Paid {isSplit ? `(${splitPercentage}%):` : ':'}</span>
                            <span className="font-mono">{currencySymbol}{formatNumber(conv(effectiveTotalPaid))}</span>
                        </div>
                        <Separator className="my-1" />
                      </>
                    )}
                    {!isFromStock && !isVendorMode && (
                      <div className="flex justify-between font-bold text-sm">
                          <span>Balance Due:</span>
                          <span className="font-mono text-base">{currencySymbol}{formatNumber(conv(balanceDue))}</span>
                      </div>
                    )}
                </div>
              </div>
              
              {!isFromStock && (
                <div className="mt-1.5 text-xs italic">
                    <p><span className="font-bold not-italic">Amount in words:</span> {numberToWords(conv(scaledTotalCost), activeCurrency)}</p>
                </div>
              )}

              {isConverted && !isFromStock && (
                <div className="mt-1.5 text-[11px] text-gray-600 italic bg-gray-50 border border-gray-200 rounded p-1.5">
                    <span className="font-semibold not-italic">Currency Exchange Note: </span>
                    Converted from {origCurrency} to {activeCurrency} at exchange rate 1 {origCurrency} = {convRate < 1 ? convRate.toFixed(4) : convRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {activeCurrency}. (Original Total: {getCurrencySymbol(origCurrency)}{formatNumber(data.totalCost)})
                </div>
              )}

              {showTermsBox && (
                <div className="mt-3 border border-black text-xs break-inside-avoid">
                  <div className="bg-gray-800 text-white px-2.5 py-1 font-bold text-[11px] uppercase tracking-wider">
                    Terms and Conditions / Specific Instructions
                  </div>
                  <div className="p-2.5 text-[11px] text-gray-800 whitespace-pre-line leading-relaxed bg-white">
                    {resolvedTerms}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex justify-end mt-2.5">
              <div className="w-1/2 p-1.5 rounded border bg-gray-50 text-right text-xs">
                <span className="font-bold">Total Items: </span>
                <span className="font-bold">{data.items.reduce((acc, it) => acc + it.quantity, 0)} units</span>
              </div>
            </div>
          )}
        </section>

        <footer className="mt-auto pt-4 text-xs text-gray-500 space-y-3">
            <div className={cn("grid gap-4", isRequestMode ? "grid-cols-3" : "grid-cols-4")}>
                 {/* 1. REQUESTED BY */}
                 <div className="text-center">
                    <div className="h-16 flex items-end justify-center pb-1">
                        {effectiveRequesterSignatureUrl ? (
                            <div className="flex items-center justify-center gap-1.5">
                                {isRequesterSigningFor && (
                                    <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                )}
                                <img
                                    src={effectiveRequesterSignatureUrl}
                                    alt="Requester Signature"
                                    className="h-14 max-h-14 max-w-[150px] object-contain"
                                />
                            </div>
                        ) : (
                            effectiveRequesterSignatory ? (
                                <div className="flex items-center justify-center gap-1.5">
                                    {isRequesterSigningFor && (
                                        <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                    )}
                                    <span className="font-serif italic font-semibold text-sm text-gray-800 tracking-wide">
                                        {isRequesterSigningFor ? effectiveRequesterSignerName : ''}
                                    </span>
                                </div>
                            ) : null
                        )}
                    </div>
                    <Separator className="bg-black h-[1px] mb-1.5"/>
                    <p className="font-semibold text-xs text-black">{effectiveRequesterSignatory || '____________________'}</p>
                    <p className="text-[11px] text-gray-600 font-medium uppercase tracking-wide">Requested By</p>
                    {effectiveRequesterSignatoryTitle && (
                        <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{effectiveRequesterSignatoryTitle}</p>
                    )}
                </div>

                {/* 2. REVIEWED BY */}
                <div className="text-center">
                    <div className="h-16 flex items-end justify-center pb-1">
                        {effectiveReviewerSignatureUrl ? (
                            <div className="flex items-center justify-center gap-1.5">
                                {isReviewerSigningFor && (
                                    <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                )}
                                <img
                                    src={effectiveReviewerSignatureUrl}
                                    alt="Reviewer Signature"
                                    className="h-14 max-h-14 max-w-[150px] object-contain"
                                />
                            </div>
                        ) : (
                            effectiveReviewerSignatory ? (
                                <div className="flex items-center justify-center gap-1.5">
                                    {isReviewerSigningFor && (
                                        <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                    )}
                                    <span className="font-serif italic font-semibold text-sm text-gray-800 tracking-wide">
                                        {isReviewerSigningFor ? effectiveReviewerSignerName : ''}
                                    </span>
                                </div>
                            ) : null
                        )}
                    </div>
                    <Separator className="bg-black h-[1px] mb-1.5"/>
                    <p className="font-semibold text-xs text-black">{effectiveReviewerSignatory || '____________________'}</p>
                    <p className="text-[11px] text-gray-600 font-medium uppercase tracking-wide">Reviewed By</p>
                    {effectiveReviewerSignatoryTitle && (
                        <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{effectiveReviewerSignatoryTitle}</p>
                    )}
                    {(reviewerDate || data.reviewedAt) && (
                        <p className="text-[9.5px] text-gray-500 font-mono mt-0.5">
                            {(() => { try { return format(new Date((reviewerDate || data.reviewedAt)!), "dd/MM/yyyy"); } catch { return ''; } })()}
                        </p>
                    )}
                </div>
                
                {/* 3. APPROVED BY */}
                <div className="text-center">
                    <div className="h-16 flex items-end justify-center pb-1">
                        {effectiveAuthorizerSignatureUrl ? (
                            <div className="flex items-center justify-center gap-1.5">
                                {isAuthorizerSigningFor && (
                                    <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                )}
                                <img
                                    src={effectiveAuthorizerSignatureUrl}
                                    alt="Authorizer Signature"
                                    className="h-14 max-h-14 max-w-[180px] object-contain"
                                />
                            </div>
                        ) : (
                            effectiveAuthorizerSignatory ? (
                                <div className="flex items-center justify-center gap-1.5">
                                    {isAuthorizerSigningFor && (
                                        <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                    )}
                                    <span className="font-serif italic font-semibold text-sm text-gray-800 tracking-wide">
                                        {isAuthorizerSigningFor ? effectiveAuthorizerSignerName : ''}
                                    </span>
                                </div>
                            ) : null
                        )}
                    </div>
                    <Separator className="bg-black h-[1px] mb-1.5"/>
                    <p className="font-semibold text-xs text-black">{effectiveAuthorizerSignatory || '____________________'}</p>
                    <p className="text-[11px] text-gray-600 font-medium uppercase tracking-wide">Approved By</p>
                    {effectiveAuthorizerSignatoryTitle && (
                        <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{effectiveAuthorizerSignatoryTitle}</p>
                    )}
                </div>

                {/* 3. RECEIVED BY */}
                {!isRequestMode && (
                  <div className="text-center">
                      <div className="h-16 flex items-end justify-center pb-1">
                          {effectiveReceivedBySignatureUrl ? (
                              <div className="flex items-center justify-center gap-1.5">
                                  {isReceivedBySigningFor && (
                                      <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                  )}
                                  <img
                                      src={effectiveReceivedBySignatureUrl}
                                      alt="Received By Signature"
                                      className="h-14 max-h-14 max-w-[180px] object-contain"
                                  />
                              </div>
                          ) : (
                              effectiveReceivedBySignatory ? (
                                  <div className="flex items-center justify-center gap-1.5">
                                      {isReceivedBySigningFor && (
                                          <span className="font-serif italic font-bold text-sm text-gray-800">For:</span>
                                      )}
                                      <span className="font-serif italic font-semibold text-sm text-gray-800 tracking-wide">
                                          {isReceivedBySigningFor ? effectiveReceivedBySignerName : ''}
                                      </span>
                                  </div>
                              ) : null
                          )}
                      </div>
                      <Separator className="bg-black h-[1px] mb-1.5"/>
                      <p className="font-semibold text-xs text-black">{effectiveReceivedBySignatory || '____________________'}</p>
                      <p className="text-[11px] text-gray-600 font-medium uppercase tracking-wide">Received By</p>
                      {effectiveReceivedBySignatoryTitle && (
                          <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">{effectiveReceivedBySignatoryTitle}</p>
                      )}
                  </div>
                )}
            </div>
          <p className="text-center text-[11px]">Thank you for your business!</p>
        </footer>
      </div>
    );
  }
);
PrintableRequest.displayName = "PrintableRequest";
