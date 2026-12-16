"use client";

import React, { useState, useMemo, useRef } from 'react';
import { Request, RequestMergeOptions, User } from '@/lib/types';
import { SUPPORTED_CURRENCIES, getCurrencySymbol } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Sparkles,
  Check,
  X,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  DollarSign,
  Building,
  Percent,
  FileSignature,
  Printer,
  Download,
  FileSpreadsheet,
  Save,
  ClipboardList,
  RotateCcw,
  Paperclip,
  Upload,
  Loader2,
} from 'lucide-react';

export interface RequestPreviewCompanionProps {
  isOpen: boolean;
  onClose: () => void;
  documentType?: 'Requisition' | 'Purchase Order' | 'Request';
  request: Request;

  // Currency
  selectedPrintCurrency: string;
  onCurrencyChange: (newCurrency: string) => void;

  // Split (%)
  splitPercentage?: number;
  onSplitPercentageChange?: (pct: number) => void;

  // Header style
  headerStyle: 'standard' | 'banner';
  hasHeaderBanner: boolean;
  onHeaderStyleChange: (style: 'standard' | 'banner') => void;

  // Request Mode & Vendor Mode
  isRequestMode: boolean;
  onIsRequestModeChange: (val: boolean) => void;
  isVendorMode?: boolean;
  onIsVendorModeChange?: (val: boolean) => void;

  // Users
  users: User[];
  loggedInUser: User | null;

  // Signatories: 1. Initiator (Header)
  initiatorName?: string;
  initiatorEmail?: string;
  onInitiatorChange?: (name: string, email: string) => void;

  // Signatories: 2. Requester
  requesterSignatory: string;
  requesterSignatoryTitle: string;
  onRequesterSignatoryChange: (name: string, title: string) => void;
  requesterSignerName: string;
  requesterSignatureUrl: string;
  onRequesterSignerChange: (name: string, signatureUrl: string) => void;

  // Signatories: 3. Reviewer
  reviewerSignatory?: string;
  reviewerSignatoryTitle?: string;
  onReviewerSignatoryChange?: (name: string, title: string, matchedUser?: User | null) => void;
  reviewerSignerName?: string;
  reviewerSignatureUrl?: string;
  onReviewerSignerChange?: (name: string, signatureUrl: string) => void;

  // Signatories: 4. Authorizer / Approver
  authorizerSignatory: string;
  authorizerSignatoryTitle: string;
  onAuthorizerSignatoryChange: (name: string, title: string, matchedUser?: User | null) => void;
  authorizerSignerName: string;
  authorizerSignatureUrl: string;
  onAuthorizerSignerChange: (name: string, signatureUrl: string) => void;

  // Signatories: 5. Received By
  receivedBySignatory: string;
  receivedBySignatoryTitle: string;
  onReceivedBySignatoryChange: (name: string, title: string, matchedUser?: User | null) => void;
  receivedBySignerName: string;
  receivedBySignatureUrl: string;
  onReceivedBySignerChange: (name: string, signatureUrl: string) => void;

  // Merge Documents & PO #
  mergeOptions?: RequestMergeOptions;
  onMergeOptionsChange?: (opts: RequestMergeOptions) => void;
  paymentDocsCount?: number;
  supplierDocsCount?: number;
  poNumber?: string;
  onPoNumberChange?: (val: string, saveToRequest: boolean) => Promise<void> | void;
  onUploadPaymentFiles?: (files: FileList) => Promise<void>;
  onUploadSupplierFiles?: (files: FileList) => Promise<void>;
  isUploadingPayment?: boolean;
  isUploadingSupplier?: boolean;

  // Export / Actions
  onSaveToHistory?: () => void;
  onDownloadPdf?: () => void;
  onDownloadExcel?: () => void;
  onPrint?: () => void;
}

type StepKey =
  | 'currency'
  | 'splitPercentage'
  | 'headerDesign'
  | 'requestMode'
  | 'signatories'
  | 'mergeDocuments'
  | 'summary';

interface CompanionStepConfig {
  key: StepKey;
  title: string;
  shortLabel: string;
  icon: React.ElementType;
}

export function RequestPreviewCompanion({
  isOpen,
  onClose,
  documentType = 'Requisition',
  request,
  selectedPrintCurrency,
  onCurrencyChange,
  splitPercentage = 100,
  onSplitPercentageChange,
  headerStyle,
  hasHeaderBanner,
  onHeaderStyleChange,
  isRequestMode,
  onIsRequestModeChange,
  isVendorMode = false,
  onIsVendorModeChange,
  users,
  loggedInUser,
  initiatorName,
  initiatorEmail,
  onInitiatorChange,
  requesterSignatory,
  requesterSignatoryTitle,
  onRequesterSignatoryChange,
  requesterSignerName,
  requesterSignatureUrl,
  onRequesterSignerChange,
  reviewerSignatory = '',
  reviewerSignatoryTitle,
  onReviewerSignatoryChange,
  reviewerSignerName = '',
  reviewerSignatureUrl = '',
  onReviewerSignerChange,
  authorizerSignatory,
  authorizerSignatoryTitle,
  onAuthorizerSignatoryChange,
  authorizerSignerName,
  authorizerSignatureUrl,
  onAuthorizerSignerChange,
  receivedBySignatory,
  receivedBySignatoryTitle,
  onReceivedBySignatoryChange,
  receivedBySignerName,
  receivedBySignatureUrl,
  onReceivedBySignerChange,
  mergeOptions,
  onMergeOptionsChange,
  paymentDocsCount = 0,
  supplierDocsCount = 0,
  poNumber = '',
  onPoNumberChange,
  onUploadPaymentFiles,
  onUploadSupplierFiles,
  isUploadingPayment = false,
  isUploadingSupplier = false,
  onSaveToHistory,
  onDownloadPdf,
  onDownloadExcel,
  onPrint,
}: RequestPreviewCompanionProps) {
  const steps: CompanionStepConfig[] = useMemo(() => {
    const list: CompanionStepConfig[] = [];

    // 1. Currency
    list.push({
      key: 'currency',
      title: 'Document Currency',
      shortLabel: 'Currency',
      icon: DollarSign,
    });

    // 2. Split Percentage
    if (onSplitPercentageChange) {
      list.push({
        key: 'splitPercentage',
        title: 'Split Rate & Total (%)',
        shortLabel: 'Split %',
        icon: Percent,
      });
    }

    // 3. Header Design (if banner configured)
    if (hasHeaderBanner) {
      list.push({
        key: 'headerDesign',
        title: 'Header Design',
        shortLabel: 'Header',
        icon: Building,
      });
    }

    // 4. Request Mode
    list.push({
      key: 'requestMode',
      title: 'Request Mode vs Standard',
      shortLabel: 'Mode',
      icon: ClipboardList,
    });

    // 5. Signatories
    list.push({
      key: 'signatories',
      title: 'Document Signatories & Sign-For',
      shortLabel: 'Signatures',
      icon: FileSignature,
    });

    // 6. Merge Supporting Documents & PO #
    if (mergeOptions && onMergeOptionsChange) {
      list.push({
        key: 'mergeDocuments',
        title: 'PO # & Merge Supporting Documents',
        shortLabel: 'Merge Docs',
        icon: Paperclip,
      });
    }

    // 7. Final Summary
    list.push({
      key: 'summary',
      title: 'Review & Finalize',
      shortLabel: 'Finish',
      icon: Sparkles,
    });

    return list;
  }, [hasHeaderBanner, onSplitPercentageChange, Boolean(mergeOptions), Boolean(onMergeOptionsChange)]);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [editingCurrency, setEditingCurrency] = useState(false);
  const [tempCurrency, setTempCurrency] = useState(selectedPrintCurrency || request.currency || 'NGN');
  const companionPaymentInputRef = useRef<HTMLInputElement>(null);
  const companionSupplierInputRef = useRef<HTMLInputElement>(null);
  const [isSavingPo, setIsSavingPo] = useState(false);

  if (!isOpen) return null;

  const currentStep = steps[currentStepIndex] || steps[0];
  const progressPercent = Math.round(((currentStepIndex + 1) / steps.length) * 100);

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  };

  const currentCurrencyObj = SUPPORTED_CURRENCIES.find(c => c.code === (selectedPrintCurrency || request.currency || 'NGN'));

  // Helpers for Sign-for status
  const isRequesterSigningFor = Boolean(
    requesterSignatory &&
    requesterSignerName &&
    requesterSignerName.trim().toLowerCase() !== requesterSignatory.trim().toLowerCase()
  );

  const isReviewerSigningFor = Boolean(
    reviewerSignatory &&
    reviewerSignerName &&
    reviewerSignerName.trim().toLowerCase() !== reviewerSignatory.trim().toLowerCase()
  );

  const isAuthorizerSigningFor = Boolean(
    authorizerSignatory &&
    authorizerSignerName &&
    authorizerSignerName.trim().toLowerCase() !== authorizerSignatory.trim().toLowerCase()
  );

  const isReceivedBySigningFor = Boolean(
    receivedBySignatory &&
    receivedBySignerName &&
    receivedBySignerName.trim().toLowerCase() !== receivedBySignatory.trim().toLowerCase()
  );

  return (
    <div className="rounded-xl border-2 border-indigo-500/40 bg-gradient-to-b from-indigo-50/70 via-background to-background dark:from-indigo-950/30 dark:via-background dark:to-background shadow-md p-4 mb-3 transition-all animate-in fade-in slide-in-from-top-2 duration-200">
      {/* Top Bar: Companion Header, Step counter, Progress, and Close */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-indigo-200/60 dark:border-indigo-900/40">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm shadow-indigo-500/20">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                Document Companion
              </h3>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-indigo-100/70 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800 font-semibold">
                {documentType}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Step-by-step verification for signatories, currency, mode & export
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <span className="text-[11px] font-bold text-indigo-900 dark:text-indigo-300">
              Step {currentStepIndex + 1} of {steps.length}
            </span>
            <span className="text-[10px] text-muted-foreground ml-1.5">({progressPercent}%)</span>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted"
            title="Exit Companion"
          >
            <X className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Exit Companion</span>
          </Button>
        </div>
      </div>

      {/* Progress Bar & Quick Step Dots */}
      <div className="pt-2 pb-3 space-y-1.5">
        <Progress value={progressPercent} className="h-1.5 bg-indigo-100 dark:bg-indigo-950/60" />
        <div className="flex items-center justify-between overflow-x-auto gap-1 py-1 px-0.5 no-scrollbar">
          {steps.map((st, idx) => {
            const isCurrent = idx === currentStepIndex;
            const isPassed = idx < currentStepIndex;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setCurrentStepIndex(idx)}
                className={`text-[10px] px-2 py-0.5 rounded-full whitespace-nowrap transition-all flex items-center gap-1 ${
                  isCurrent
                    ? 'bg-indigo-600 text-white font-bold shadow-xs'
                    : isPassed
                    ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-medium'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                }`}
              >
                {isPassed && <Check className="h-2.5 w-2.5" />}
                <span>{st.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Step Body */}
      <div className="py-2 min-h-[140px] flex flex-col justify-center">
        {/* STEP 1: CURRENCY */}
        {currentStep.key === 'currency' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <DollarSign className="h-4 w-4 text-emerald-600" />
                <span>Document Currency</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Current currency is{' '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {currentCurrencyObj?.code} ({currentCurrencyObj?.symbol}) - {currentCurrencyObj?.name}
                </span>.
              </p>
            </div>

            {!editingCurrency ? (
              <div className="p-3 rounded-lg bg-background border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium">Do you accept this currency for this {documentType}?</p>
                  <p className="text-[11px] text-muted-foreground">
                    Click <strong>Yes</strong> to keep it and move forward, or <strong>No</strong> to select a different display currency.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    onClick={() => {
                      setEditingCurrency(false);
                      handleNext();
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Yes, Accept & Next
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs text-amber-700 border-amber-300 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300"
                    onClick={() => {
                      setTempCurrency(selectedPrintCurrency || request.currency || 'NGN');
                      setEditingCurrency(true);
                    }}
                  >
                    No, Change Currency
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-background border border-indigo-300 dark:border-indigo-800 space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Select Display Currency:</Label>
                  <Select value={tempCurrency} onValueChange={setTempCurrency}>
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select currency" />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map(c => (
                        <SelectItem key={c.code} value={c.code} className="text-xs">
                          {c.code} ({c.symbol}) - {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 border-t">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setEditingCurrency(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                    onClick={() => {
                      onCurrencyChange(tempCurrency);
                      setEditingCurrency(false);
                      handleNext();
                    }}
                  >
                    Save Currency & Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: SPLIT PERCENTAGE */}
        {currentStep.key === 'splitPercentage' && onSplitPercentageChange && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-amber-600" />
                <span>Split Rate & Total (%)</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Current split is <strong className="text-foreground">{splitPercentage}%</strong>.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-background border space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {[100, 60, 50, 40].map((pct) => (
                  <Button
                    key={pct}
                    type="button"
                    size="sm"
                    variant={splitPercentage === pct ? 'default' : 'outline'}
                    className={`h-8 px-3 text-xs ${splitPercentage === pct ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''}`}
                    onClick={() => onSplitPercentageChange(pct)}
                  >
                    {pct}%
                  </Button>
                ))}

                <div className="flex items-center gap-1 ml-auto">
                  <Label htmlFor="req-companion-split-input" className="text-xs text-muted-foreground">Custom %:</Label>
                  <Input
                    id="req-companion-split-input"
                    type="number"
                    min={1}
                    max={100}
                    value={splitPercentage}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onSplitPercentageChange(isNaN(val) ? 100 : val);
                    }}
                    className="h-8 w-16 text-xs text-center font-bold bg-background"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={handleNext}
                >
                  Confirm Split & Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: HEADER DESIGN */}
        {currentStep.key === 'headerDesign' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Building className="h-4 w-4 text-emerald-600" />
                <span>Header Design</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose the visual layout for the document header.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-background border">
              <button
                type="button"
                onClick={() => {
                  onHeaderStyleChange('standard');
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  headerStyle === 'standard'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-emerald-900 dark:text-emerald-200">Option 1: Standard</span>
                  {headerStyle === 'standard' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Company logo on left, registered address & details on right.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onHeaderStyleChange('banner');
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  headerStyle === 'banner'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-emerald-900 dark:text-emerald-200">Option 2: Letterhead Banner</span>
                  {headerStyle === 'banner' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Full-width branded official letterhead banner across top.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: REQUEST MODE */}
        {currentStep.key === 'requestMode' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <ClipboardList className="h-4 w-4 text-blue-600" />
                <span>Document Presentation Mode</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose whether this document is a full internal copy, a clean Vendor Mode Purchase Order, or a price-free Request Mode inquiry.
              </p>
            </div>

            <div className={`grid grid-cols-1 ${onIsVendorModeChange ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 p-3 rounded-lg bg-background border`}>
              <button
                type="button"
                onClick={() => {
                  onIsRequestModeChange(false);
                  onIsVendorModeChange?.(false);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  !isRequestMode && !isVendorMode
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-indigo-950 dark:text-indigo-200">Standard Requisition / PO</span>
                  {!isRequestMode && !isVendorMode && <CheckCircle2 className="h-4 w-4 text-indigo-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Shows unit prices, total cost, qty stocked in, balance due, and all 3 signatures (Requested, Approved, Received).
                </p>
              </button>

              {onIsVendorModeChange && (
                <button
                  type="button"
                  onClick={() => {
                    onIsRequestModeChange(false);
                    onIsVendorModeChange(true);
                    handleNext();
                  }}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    isVendorMode && !isRequestMode
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                      : 'hover:bg-muted/50 border-muted'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-emerald-950 dark:text-emerald-200">Vendor Mode</span>
                    {isVendorMode && !isRequestMode && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Clean vendor copy: keeps pricing &amp; total cost while removing Quantity Stocked In and Balance Due.
                  </p>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onIsRequestModeChange(true);
                  onIsVendorModeChange?.(false);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  isRequestMode
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-blue-950 dark:text-blue-200">Request Mode</span>
                  {isRequestMode && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Hides prices, total costs, and Received By. Shows clean items table (S/N, Description, Qty) for quotes and requests.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: SIGNATORIES & SIGN-FOR */}
        {currentStep.key === 'signatories' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <FileSignature className="h-4 w-4 text-blue-600" />
                <span>Document Signatories & &ldquo;Sign For&rdquo; Controls</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Assign the Initiator, Requested By, Reviewed By, Approved By, and Received By signatories. You can sign directly or sign on behalf of another user (<span className="font-serif italic font-semibold">For:</span>).
              </p>
            </div>

            <div className="p-3 rounded-lg bg-background border space-y-4">
              <div className={`grid grid-cols-1 md:grid-cols-2 ${onInitiatorChange ? 'lg:grid-cols-3 xl:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
                {onInitiatorChange && (
                  <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">1. Initiator</span>
                      {loggedInUser?.name && initiatorName && initiatorName !== loggedInUser.name && (
                        <button
                          type="button"
                          onClick={() => onInitiatorChange(loggedInUser.name, loggedInUser.email || '')}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Reset to Me
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">Initiator (Header):</Label>
                      <Select
                        value={(initiatorName || loggedInUser?.name || '') || 'NONE'}
                        onValueChange={(val) => {
                          if (val === 'NONE') {
                            onInitiatorChange('', '');
                          } else {
                            const matched = users.find(u => u.name === val || u.id === val);
                            onInitiatorChange(matched ? matched.name : val, matched?.email || '');
                          }
                        }}
                      >
                        <SelectTrigger className="h-7 text-xs bg-background">
                          <SelectValue placeholder="Select Initiator" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                          {users.map(u => (
                            <SelectItem key={u.id} value={u.name} className="text-xs">
                              {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {(initiatorEmail || loggedInUser?.email) && (
                      <p className="text-[10.5px] text-muted-foreground truncate pt-1">
                        {initiatorEmail || loggedInUser?.email}
                      </p>
                    )}
                  </div>
                )}

                {/* 2. REQUESTED BY */}
                <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {onInitiatorChange ? '2. Requested By' : '1. Requested By'}
                    </span>
                    {requesterSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          onRequesterSignatoryChange('', '');
                          onRequesterSignerChange('', '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Signatory (Name on form) */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Signatory Name (On Form):</Label>
                    <Select
                      value={requesterSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onRequesterSignatoryChange('', '');
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          const name = matched ? matched.name : val;
                          const title = matched?.portfolio || matched?.department || 'Requester';
                          onRequesterSignatoryChange(name, title);
                          if (!requesterSignerName) {
                            onRequesterSignerChange(name, matched?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Requester" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Signed By / Signature Affixed */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-muted-foreground">Signed By (Signature):</Label>
                      {requesterSignerName && requesterSignatory && requesterSignerName !== requesterSignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = users.find(u => u.name === requesterSignatory);
                            onRequesterSignerChange(requesterSignatory, matched?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Self
                        </button>
                      )}
                    </div>
                    <Select
                      value={requesterSignerName || requesterSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onRequesterSignerChange('', '');
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          onRequesterSignerChange(matched ? matched.name : val, matched?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank Signature) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status Indicator & Preview */}
                  <div className="pt-1">
                    {requesterSignerName ? (
                      isRequesterSigningFor ? (
                        <div className="flex items-center gap-1.5 p-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10.5px]">
                          <span className="font-serif italic font-bold text-amber-900 dark:text-amber-200">For:</span>
                          <span className="text-amber-800 dark:text-amber-300 font-semibold truncate">
                            {requesterSignerName} signing for {requesterSignatory}
                          </span>
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Signing directly for themself</span>
                        </div>
                      )
                    ) : null}

                    {requesterSignatureUrl && (
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground">Signature Preview:</span>
                        <img src={requesterSignatureUrl} alt="Signature" className="h-8 max-w-[120px] object-contain border rounded px-1.5 py-0.5 bg-white shadow-xs" />
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. REVIEWED BY */}
                <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {onInitiatorChange ? '3. Reviewed By' : '2. Reviewed By'}
                    </span>
                    {reviewerSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          onReviewerSignatoryChange?.('', '', null);
                          onReviewerSignerChange?.('', '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Signatory (Name on form) */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Signatory Name (On Form):</Label>
                    <Select
                      value={reviewerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onReviewerSignatoryChange?.('', '', null);
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          const name = matched ? matched.name : val;
                          const title = matched?.portfolio || matched?.department || 'Reviewer';
                          onReviewerSignatoryChange?.(name, title, matched || null);
                          if (!reviewerSignerName) {
                            onReviewerSignerChange?.(name, matched?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Reviewer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Signed By / Signature Affixed */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-muted-foreground">Signed By (Signature):</Label>
                      {reviewerSignerName && reviewerSignatory && reviewerSignerName !== reviewerSignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = users.find(u => u.name === reviewerSignatory);
                            onReviewerSignerChange?.(reviewerSignatory, matched?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Self
                        </button>
                      )}
                    </div>
                    <Select
                      value={reviewerSignerName || reviewerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onReviewerSignerChange?.('', '');
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          onReviewerSignerChange?.(matched ? matched.name : val, matched?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank Signature) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status Indicator & Preview */}
                  <div className="pt-1">
                    {reviewerSignerName ? (
                      isReviewerSigningFor ? (
                        <div className="flex items-center gap-1.5 p-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10.5px]">
                          <span className="font-serif italic font-bold text-amber-900 dark:text-amber-200">For:</span>
                          <span className="text-amber-800 dark:text-amber-300 font-semibold truncate">
                            {reviewerSignerName} signing for {reviewerSignatory}
                          </span>
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Signing directly for themself</span>
                        </div>
                      )
                    ) : null}

                    {reviewerSignatureUrl && (
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground">Signature Preview:</span>
                        <img src={reviewerSignatureUrl} alt="Signature" className="h-8 max-w-[120px] object-contain border rounded px-1.5 py-0.5 bg-white shadow-xs" />
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. APPROVED BY */}
                <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {onInitiatorChange ? '4. Approved By' : '3. Approved By'}
                    </span>
                    {authorizerSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          onAuthorizerSignatoryChange('', '', null);
                          onAuthorizerSignerChange('', '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Signatory (Name on form) */}
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">Signatory Name (On Form):</Label>
                    <Select
                      value={authorizerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onAuthorizerSignatoryChange('', '', null);
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          const name = matched ? matched.name : val;
                          const title = matched?.portfolio || matched?.department || 'Authorizer / Approver';
                          onAuthorizerSignatoryChange(name, title, matched || null);
                          if (!authorizerSignerName) {
                            onAuthorizerSignerChange(name, matched?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Authorizer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Signed By / Signature Affixed */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-muted-foreground">Signed By (Signature):</Label>
                      {authorizerSignerName && authorizerSignatory && authorizerSignerName !== authorizerSignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            const matched = users.find(u => u.name === authorizerSignatory);
                            onAuthorizerSignerChange(authorizerSignatory, matched?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Self
                        </button>
                      )}
                    </div>
                    <Select
                      value={authorizerSignerName || authorizerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          onAuthorizerSignerChange('', '');
                        } else {
                          const matched = users.find(u => u.name === val || u.id === val);
                          onAuthorizerSignerChange(matched ? matched.name : val, matched?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank Signature) —</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.name} className="text-xs">
                            {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status Indicator & Preview */}
                  <div className="pt-1">
                    {authorizerSignerName ? (
                      isAuthorizerSigningFor ? (
                        <div className="flex items-center gap-1.5 p-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10.5px]">
                          <span className="font-serif italic font-bold text-amber-900 dark:text-amber-200">For:</span>
                          <span className="text-amber-800 dark:text-amber-300 font-semibold truncate">
                            {authorizerSignerName} signing for {authorizerSignatory}
                          </span>
                        </div>
                      ) : (
                        <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Signing directly for themself</span>
                        </div>
                      )
                    ) : null}

                    {authorizerSignatureUrl && (
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground">Signature Preview:</span>
                        <img src={authorizerSignatureUrl} alt="Signature" className="h-8 max-w-[120px] object-contain border rounded px-1.5 py-0.5 bg-white shadow-xs" />
                      </div>
                    )}
                  </div>
                </div>

                {/* 5. RECEIVED BY */}
                <div className={`p-2.5 rounded-lg border space-y-2 ${isRequestMode ? 'bg-muted/40 opacity-70' : 'bg-muted/20'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {onInitiatorChange ? '5. Received By' : '4. Received By'}
                    </span>
                    {!isRequestMode && receivedBySignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          onReceivedBySignatoryChange('', '', null);
                          onReceivedBySignerChange('', '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {isRequestMode ? (
                    <div className="p-3 text-center text-xs text-muted-foreground italic rounded bg-background border">
                      Received By signature is hidden in Request Mode.
                    </div>
                  ) : (
                    <>
                      {/* Signatory (Name on form) */}
                      <div className="space-y-1">
                        <Label className="text-[11px] text-muted-foreground">Signatory Name (On Form):</Label>
                        <Select
                          value={receivedBySignatory || 'NONE'}
                          onValueChange={(val) => {
                            if (val === 'NONE') {
                              onReceivedBySignatoryChange('', '', null);
                            } else {
                              const matched = users.find(u => u.name === val || u.id === val);
                              const name = matched ? matched.name : val;
                              const title = matched?.portfolio || matched?.department || 'Receiver';
                              onReceivedBySignatoryChange(name, title, matched || null);
                              if (!receivedBySignerName) {
                                onReceivedBySignerChange(name, matched?.signatureUrl || '');
                              }
                            }
                          }}
                        >
                          <SelectTrigger className="h-7 text-xs bg-background">
                            <SelectValue placeholder="Select Receiver" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                            {users.map(u => (
                              <SelectItem key={u.id} value={u.name} className="text-xs">
                                {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Signed By / Signature Affixed */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label className="text-[11px] text-muted-foreground">Signed By (Signature):</Label>
                          {receivedBySignerName && receivedBySignatory && receivedBySignerName !== receivedBySignatory && (
                            <button
                              type="button"
                              onClick={() => {
                                const matched = users.find(u => u.name === receivedBySignatory);
                                onReceivedBySignerChange(receivedBySignatory, matched?.signatureUrl || '');
                              }}
                              className="text-[10px] text-indigo-600 hover:underline"
                            >
                              Self
                            </button>
                          )}
                        </div>
                        <Select
                          value={receivedBySignerName || receivedBySignatory || 'NONE'}
                          onValueChange={(val) => {
                            if (val === 'NONE') {
                              onReceivedBySignerChange('', '');
                            } else {
                              const matched = users.find(u => u.name === val || u.id === val);
                              onReceivedBySignerChange(matched ? matched.name : val, matched?.signatureUrl || '');
                            }
                          }}
                        >
                          <SelectTrigger className="h-7 text-xs bg-background">
                            <SelectValue placeholder="Select Signer" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank Signature) —</SelectItem>
                            {users.map(u => (
                              <SelectItem key={u.id} value={u.name} className="text-xs">
                                {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Status Indicator & Preview */}
                      <div className="pt-1">
                        {receivedBySignerName ? (
                          isReceivedBySigningFor ? (
                            <div className="flex items-center gap-1.5 p-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[10.5px]">
                              <span className="font-serif italic font-bold text-amber-900 dark:text-amber-200">For:</span>
                              <span className="text-amber-800 dark:text-amber-300 font-semibold truncate">
                                {receivedBySignerName} signing for {receivedBySignatory}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Signing directly for themself</span>
                            </div>
                          )
                        ) : null}

                        {receivedBySignatureUrl && (
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground">Signature Preview:</span>
                            <img src={receivedBySignatureUrl} alt="Signature" className="h-8 max-w-[120px] object-contain border rounded px-1.5 py-0.5 bg-white shadow-xs" />
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={handleNext}
                >
                  Confirm Signatories & Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 6: PO # & MERGE SUPPORTING DOCUMENTS */}
        {currentStep.key === 'mergeDocuments' && mergeOptions && onMergeOptionsChange && (() => {
          const isNoneSelected = !mergeOptions.paymentMade && !mergeOptions.supplierReceipt;
          const isPoSavedToReq = (poNumber || '').trim() === (request.purchaseOrderNumber || '').trim();
          const activeOrder = [
            documentType,
            ...(mergeOptions.paymentMade ? [`Payment Made${paymentDocsCount > 0 ? ` (${paymentDocsCount})` : ''}`] : []),
            ...(mergeOptions.supplierReceipt ? [`Supplier Receipt / Invoice${supplierDocsCount > 0 ? ` (${supplierDocsCount})` : ''}`] : []),
          ];

          return (
            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4 text-indigo-600" />
                  <span>PO #, Document Uploads &amp; Merge</span>
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Enter PO number, upload supplier payment proof or supplier receipt/invoice, and tick which files to append behind the {documentType}.
                </p>
              </div>

              {onPoNumberChange && (
                <div className="p-2.5 rounded-lg bg-background border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Label htmlFor="req-companion-po-input" className="text-xs font-semibold whitespace-nowrap">
                      PO #:
                    </Label>
                    <Input
                      id="req-companion-po-input"
                      value={poNumber}
                      onChange={(e) => onPoNumberChange(e.target.value, false)}
                      placeholder={request.purchaseOrderNumber || "Enter PO Number..."}
                      className="h-7 text-xs font-mono w-48 sm:w-56 bg-background"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSavingPo || !poNumber.trim() || isPoSavedToReq}
                    className="h-7 text-xs gap-1.5 border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                    onClick={async () => {
                      setIsSavingPo(true);
                      try {
                        await onPoNumberChange(poNumber, true);
                      } finally {
                        setIsSavingPo(false);
                      }
                    }}
                  >
                    {isSavingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-sky-600" />}
                    <span>{isPoSavedToReq && poNumber.trim() ? 'Saved on Record' : 'Save PO #'}</span>
                  </Button>
                </div>
              )}

              <div className="p-3 rounded-lg bg-background border space-y-2.5">
                {onUploadPaymentFiles && (
                  <input
                    ref={companionPaymentInputRef}
                    type="file"
                    multiple
                    accept=".pdf,image/*,.doc,.docx"
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        await onUploadPaymentFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                )}
                {onUploadSupplierFiles && (
                  <input
                    ref={companionSupplierInputRef}
                    type="file"
                    multiple
                    accept=".pdf,image/*,.doc,.docx"
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        await onUploadSupplierFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                )}

                <div
                  onClick={() => onMergeOptionsChange({ paymentMade: false, supplierReceipt: false })}
                  className={`flex items-center justify-between p-2 rounded-md border cursor-pointer transition-colors ${
                    isNoneSelected ? 'bg-indigo-50/70 border-indigo-300 dark:bg-indigo-950/30 dark:border-indigo-700' : 'hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="req-companion-merge-none"
                      checked={isNoneSelected}
                      onCheckedChange={() => onMergeOptionsChange({ paymentMade: false, supplierReceipt: false })}
                    />
                    <Label htmlFor="req-companion-merge-none" className="text-xs font-semibold cursor-pointer">
                      None ({documentType} Only)
                    </Label>
                  </div>
                  <span className="text-[11px] text-muted-foreground">Default single document</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div
                    onClick={() => onMergeOptionsChange({ ...mergeOptions, paymentMade: !mergeOptions.paymentMade })}
                    className={`flex flex-col justify-between gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      mergeOptions.paymentMade ? 'bg-emerald-50/70 border-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-700' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id="req-companion-merge-payment"
                          checked={mergeOptions.paymentMade}
                          onCheckedChange={(checked) =>
                            onMergeOptionsChange({ ...mergeOptions, paymentMade: Boolean(checked) })
                          }
                        />
                        <Label htmlFor="req-companion-merge-payment" className="text-xs font-medium cursor-pointer truncate">
                          1. Payment Made to Supplier
                        </Label>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${paymentDocsCount > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'text-muted-foreground'}`}>
                        {paymentDocsCount}
                      </Badge>
                    </div>
                    {onUploadPaymentFiles && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isUploadingPayment}
                        className="h-6 text-[11px] gap-1 w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          companionPaymentInputRef.current?.click();
                        }}
                      >
                        {isUploadingPayment ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-emerald-600" />}
                        <span>{isUploadingPayment ? 'Uploading...' : 'Upload Payment Proof'}</span>
                      </Button>
                    )}
                  </div>

                  <div
                    onClick={() => onMergeOptionsChange({ ...mergeOptions, supplierReceipt: !mergeOptions.supplierReceipt })}
                    className={`flex flex-col justify-between gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      mergeOptions.supplierReceipt ? 'bg-sky-50/70 border-sky-400 dark:bg-sky-950/30 dark:border-sky-700' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id="req-companion-merge-supplier"
                          checked={mergeOptions.supplierReceipt}
                          onCheckedChange={(checked) =>
                            onMergeOptionsChange({ ...mergeOptions, supplierReceipt: Boolean(checked) })
                          }
                        />
                        <Label htmlFor="req-companion-merge-supplier" className="text-xs font-medium cursor-pointer truncate">
                          2. Receipt / Invoice from Supplier
                        </Label>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${supplierDocsCount > 0 ? 'bg-sky-50 text-sky-700 border-sky-300' : 'text-muted-foreground'}`}>
                        {supplierDocsCount}
                      </Badge>
                    </div>
                    {onUploadSupplierFiles && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isUploadingSupplier}
                        className="h-6 text-[11px] gap-1 w-full border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          companionSupplierInputRef.current?.click();
                        }}
                      >
                        {isUploadingSupplier ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-sky-600" />}
                        <span>{isUploadingSupplier ? 'Uploading...' : 'Upload Supplier Receipt'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t text-[11px] text-muted-foreground">
                  Page Merge Order: <strong className="text-foreground">{activeOrder.join(' → ')}</strong>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={handleNext}
                >
                  Confirm Attachments &amp; Next
                </Button>
              </div>
            </div>
          );
        })()}

        {/* STEP 7: REVIEW & FINALIZE */}
        {currentStep.key === 'summary' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <span>Review & Finalize {documentType}</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                All parameters verified. You can now download as PDF or Excel, print, or save to Generated History.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-background border space-y-3 text-xs">
              <div className={`grid grid-cols-2 ${mergeOptions ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2 text-muted-foreground`}>
                <div className="p-2 rounded bg-muted/30">
                  <span className="font-bold text-foreground block">Currency:</span>
                  <span>{selectedPrintCurrency}</span>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="font-bold text-foreground block">Split:</span>
                  <span>{splitPercentage}%</span>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="font-bold text-foreground block">Mode:</span>
                  <span>{isRequestMode ? 'Request Mode' : isVendorMode ? 'Vendor Mode' : 'Standard'}</span>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="font-bold text-foreground block">Header:</span>
                  <span>{headerStyle === 'banner' ? 'Banner' : 'Standard'}</span>
                </div>
                {mergeOptions && (
                  <div className="p-2 rounded bg-muted/30">
                    <span className="font-bold text-foreground block">Merge Packet:</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-semibold truncate block">
                      {mergeOptions.paymentMade || mergeOptions.supplierReceipt
                        ? [
                            documentType,
                            ...(mergeOptions.paymentMade ? ['Payment'] : []),
                            ...(mergeOptions.supplierReceipt ? ['Supplier Receipt'] : []),
                          ].join(' + ')
                        : `${documentType} Only`}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
                <div className="flex flex-wrap gap-2">
                  {onSaveToHistory && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1.5"
                      onClick={onSaveToHistory}
                    >
                      <Save className="h-3.5 w-3.5 text-blue-600" />
                      Save to History
                    </Button>
                  )}
                  {onDownloadExcel && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1.5"
                      onClick={onDownloadExcel}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                      Download Excel
                    </Button>
                  )}
                  {onPrint && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1.5"
                      onClick={onPrint}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </Button>
                  )}
                </div>

                {onDownloadPdf && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-xs"
                    onClick={onDownloadPdf}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Step Navigation Bar */}
      <div className="flex items-center justify-between pt-2 border-t border-indigo-200/60 dark:border-indigo-900/40 text-xs">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handlePrev}
          disabled={currentStepIndex === 0}
          className="h-7 text-xs gap-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Previous
        </Button>

        <span className="text-[11px] text-muted-foreground font-medium">
          Step {currentStepIndex + 1} of {steps.length}: <strong className="text-foreground">{currentStep.title}</strong>
        </span>

        {currentStepIndex < steps.length - 1 ? (
          <Button
            type="button"
            size="sm"
            onClick={handleNext}
            className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1"
          >
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={onClose}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
          >
            Done
            <Check className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
