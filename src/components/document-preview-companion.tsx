"use client";

import React, { useState, useMemo, useRef } from 'react';
import { JobOrder, JobOrderItem, User, BankAccount, Tax } from '@/lib/types';
import { SUPPORTED_CURRENCIES } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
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
  Hash, 
  UserCheck, 
  Eye, 
  EyeOff, 
  Building, 
  Percent, 
  Landmark, 
  ShieldCheck, 
  FileSignature, 
  CheckSquare, 
  Download, 
  FileSpreadsheet, 
  Printer, 
  Save, 
  Receipt,
  RotateCcw,
  Calculator,
  Paperclip,
  Upload,
  Loader2
} from 'lucide-react';

export interface DocumentPreviewCompanionProps {
  isOpen: boolean;
  onClose: () => void;
  documentType: 'List' | 'Quote' | 'Invoice' | 'Waybill' | 'Full Report' | 'Proforma Invoice';
  jobOrder: JobOrder;
  
  // Currency
  selectedPrintCurrency: string;
  onCurrencyChange: (newCurrency: string, updateJobOrder: boolean) => Promise<void> | void;
  
  // Document number & contact person
  customInvoiceNumber: string;
  onCustomInvoiceNumberChange: (newNum: string) => void;
  customContactPerson: string;
  onContactPersonChange: (newContact: string, updateJobOrder: boolean) => Promise<void> | void;
  
  // Price visibility
  hidePrices: boolean;
  onHidePricesChange: (hide: boolean) => void;
  
  // Header style
  headerStyle: 'standard' | 'banner';
  hasHeaderBanner: boolean;
  onHeaderStyleChange: (style: 'standard' | 'banner') => void;
  
  // Signatories
  users: User[];
  loggedInUser: User | null;
  initiatorName: string;
  onInitiatorChange: (name: string, email: string, portfolio: string) => void;
  authorizedSignatory: string;
  authorizedSignatoryTitle: string;
  onAuthorizedSignatoryChange: (name: string, title: string) => void;
  signerName: string;
  signerSignatureUrl: string;
  onSignerChange: (name: string, signatureUrl: string) => void;
  customerSignatory: string;
  onCustomerSignatoryChange: (val: string) => void;
  
  // Items
  items: JobOrderItem[];
  selectedItems?: JobOrderItem[];
  selectedItemIds: Set<string>;
  onToggleItem: (id: string) => void;
  onSelectAllItems: () => void;
  onDeselectAllItems: () => void;
  onItemChange?: (itemId: string, field: 'quantity' | 'price', value: number) => void;
  onItemDescriptionChange?: (itemId: string, value: string) => void;
  currencySymbol?: string;
  canViewFinancials?: boolean;
  
  // Taxes (Invoice & Proforma Invoice)
  availableTaxes?: Tax[];
  selectedTaxIds?: Set<string>;
  onToggleTax?: (taxId: string, checked: boolean) => void;
  onAddCustomTax?: (name: string, rate: number) => void;

  // Split (Invoice & Proforma only)
  splitPercentage?: number;
  onSplitPercentageChange?: (pct: number) => void;
  
  // Bank accounts (Invoice, Proforma Invoice, Full Report)
  bankAccounts?: BankAccount[];
  selectedBankIds?: Set<string>;
  onToggleBank?: (id: string, selected: boolean) => void;
  showSortCode?: boolean;
  onShowSortCodeChange?: (val: boolean) => void;
  showSwiftCode?: boolean;
  onShowSwiftCodeChange?: (val: boolean) => void;
  showCorrespondingBank?: boolean;
  onShowCorrespondingBankChange?: (val: boolean) => void;
  paymentTerms?: string;
  onPaymentTermsChange?: (terms: string) => void;
  hideInvoicePaymentStatus?: boolean;
  onHideInvoicePaymentStatusChange?: (val: boolean) => void;
  isRental?: boolean;
  hideRentalTotal?: boolean;
  onHideRentalTotalChange?: (val: boolean) => void;
  
  // Job Order direct sync on completion
  onSaveToJobOrder?: () => Promise<void> | void;

  // Merge Documents (Invoice ONLY)
  invoiceMergeOptions?: { waybill: boolean; po: boolean; request: boolean };
  onInvoiceMergeOptionsChange?: (opts: { waybill: boolean; po: boolean; request: boolean }) => void;
  signedWaybillCount?: number;
  selectedWaybillTrancheId?: string | null;
  poDocumentsCount?: number;
  requestDocumentsCount?: number;
  activePoNumber?: string;
  onPoNumberChange?: (poNumber: string, updateJobOrder: boolean) => Promise<void> | void;
  onUploadSignedWaybill?: () => void;
  onUploadPoDocuments?: (files: FileList) => Promise<void> | void;
  onUploadCustomerRequestDocuments?: (files: FileList) => Promise<void> | void;
  isUploadingPo?: boolean;
  isUploadingCustomerRequest?: boolean;

  // Export actions
  onSaveToHistory?: () => void;
  onDownloadPdf?: () => void;
  onDownloadExcel?: () => void;
  onPrint?: () => void;
}

type StepKey = 
  | 'currency'
  | 'documentNumber'
  | 'contactPerson'
  | 'priceVisibility'
  | 'headerDesign'
  | 'splitPercentage'
  | 'taxes'
  | 'bankAccounts'
  | 'clientCleanCopy'
  | 'rentalTotalVisibility'
  | 'signatories'
  | 'items'
  | 'mergeDocuments'
  | 'summary';

interface CompanionStepConfig {
  key: StepKey;
  title: string;
  shortLabel: string;
  icon: React.ElementType;
}

export function DocumentPreviewCompanion({
  isOpen,
  onClose,
  documentType,
  jobOrder,
  selectedPrintCurrency,
  onCurrencyChange,
  customInvoiceNumber,
  onCustomInvoiceNumberChange,
  customContactPerson,
  onContactPersonChange,
  hidePrices,
  onHidePricesChange,
  headerStyle,
  hasHeaderBanner,
  onHeaderStyleChange,
  users,
  loggedInUser,
  initiatorName,
  onInitiatorChange,
  authorizedSignatory,
  authorizedSignatoryTitle,
  onAuthorizedSignatoryChange,
  signerName,
  signerSignatureUrl,
  onSignerChange,
  customerSignatory,
  onCustomerSignatoryChange,
  items,
  selectedItems,
  selectedItemIds,
  onToggleItem,
  onSelectAllItems,
  onDeselectAllItems,
  onItemChange,
  onItemDescriptionChange,
  currencySymbol = '',
  canViewFinancials = true,
  availableTaxes = [],
  selectedTaxIds = new Set(),
  onToggleTax,
  onAddCustomTax,
  splitPercentage = 100,
  onSplitPercentageChange,
  bankAccounts = [],
  selectedBankIds = new Set(),
  onToggleBank,
  showSortCode = false,
  onShowSortCodeChange,
  showSwiftCode = false,
  onShowSwiftCodeChange,
  showCorrespondingBank = false,
  onShowCorrespondingBankChange,
  paymentTerms = '',
  onPaymentTermsChange,
  hideInvoicePaymentStatus = true,
  onHideInvoicePaymentStatusChange,
  isRental = false,
  hideRentalTotal = false,
  onHideRentalTotalChange,
  onSaveToJobOrder,
  invoiceMergeOptions,
  onInvoiceMergeOptionsChange,
  signedWaybillCount = 0,
  selectedWaybillTrancheId,
  poDocumentsCount = 0,
  requestDocumentsCount = 0,
  activePoNumber = '',
  onPoNumberChange,
  onUploadSignedWaybill,
  onUploadPoDocuments,
  onUploadCustomerRequestDocuments,
  isUploadingPo = false,
  isUploadingCustomerRequest = false,
  onSaveToHistory,
  onDownloadPdf,
  onDownloadExcel,
  onPrint,
}: DocumentPreviewCompanionProps) {
  // Build active steps sequence based on document type
  const steps: CompanionStepConfig[] = useMemo(() => {
    const list: CompanionStepConfig[] = [];

    // 1. Currency (all except Waybill)
    if (documentType !== 'Waybill') {
      list.push({
        key: 'currency',
        title: 'Document Currency',
        shortLabel: 'Currency',
        icon: DollarSign,
      });
    }

    // 2. Document / Reference Number (List, Quote, Invoice, Proforma Invoice, Waybill)
    if (documentType === 'List' || documentType === 'Quote' || documentType === 'Invoice' || documentType === 'Proforma Invoice' || documentType === 'Waybill') {
      list.push({
        key: 'documentNumber',
        title: `${documentType} Number`,
        shortLabel: 'Doc #',
        icon: Hash,
      });
    }

    // 3. Contact Person (List, Quote, Invoice, Proforma Invoice, Waybill)
    if (documentType === 'List' || documentType === 'Quote' || documentType === 'Invoice' || documentType === 'Proforma Invoice' || documentType === 'Waybill') {
      list.push({
        key: 'contactPerson',
        title: 'Contact Person',
        shortLabel: 'Contact',
        icon: UserCheck,
      });
    }

    // 4. Price Visibility (all except Waybill & Full Report)
    if (documentType !== 'Waybill' && documentType !== 'Full Report') {
      list.push({
        key: 'priceVisibility',
        title: 'Price Visibility',
        shortLabel: 'Prices',
        icon: hidePrices ? EyeOff : Eye,
      });
    }

    // 5. Header Design (if banner available)
    if (hasHeaderBanner) {
      list.push({
        key: 'headerDesign',
        title: 'Header Design',
        shortLabel: 'Header',
        icon: Building,
      });
    }

    // 6. Split Percentage (Invoice & Proforma Invoice ONLY; never Quote, Waybill, or Full Report)
    if ((documentType === 'Invoice' || documentType === 'Proforma Invoice') && onSplitPercentageChange) {
      list.push({
        key: 'splitPercentage',
        title: 'Split Rate & Total (%)',
        shortLabel: 'Split %',
        icon: Percent,
      });
    }

    // 7. Taxes (Invoice & Proforma Invoice)
    if ((documentType === 'Invoice' || documentType === 'Proforma Invoice') && onToggleTax && availableTaxes.length > 0) {
      list.push({
        key: 'taxes',
        title: 'Document Taxes (VAT / WHT)',
        shortLabel: 'Taxes',
        icon: Receipt,
      });
    }

    // 8. Bank Accounts (Invoice, Proforma Invoice, and Full Report)
    if ((documentType === 'Invoice' || documentType === 'Proforma Invoice' || documentType === 'Full Report') && bankAccounts.length > 0) {
      list.push({
        key: 'bankAccounts',
        title: 'Bank Accounts & Details',
        shortLabel: 'Bank',
        icon: Landmark,
      });
    }

    // 9. Client Clean Copy (Invoice only)
    if (documentType === 'Invoice' && onHideInvoicePaymentStatusChange) {
      list.push({
        key: 'clientCleanCopy',
        title: 'Client vs Internal Copy',
        shortLabel: 'Copy Type',
        icon: ShieldCheck,
      });
    }

    // 10. Rental Total & Words Visibility (Rental orders, Lists, or Quotes)
    if (((isRental || jobOrder.type === 'Rental') || documentType === 'Quote' || documentType === 'List') && onHideRentalTotalChange) {
      list.push({
        key: 'rentalTotalVisibility',
        title: (isRental || jobOrder.type === 'Rental') ? 'Rental Rate Schedule & Total' : 'Total & Words Visibility',
        shortLabel: 'Total & Words',
        icon: Calculator,
      });
    }

    // 11. Signatories (all documents)
    list.push({
      key: 'signatories',
      title: 'Document Signatories',
      shortLabel: 'Signatories',
      icon: FileSignature,
    });

    // 12. Items Selection (if items exist)
    if (items.length > 0) {
      list.push({
        key: 'items',
        title: `Items to Include in ${documentType}`,
        shortLabel: 'Items',
        icon: CheckSquare,
      });
    }

    // 13. Merge Supporting Documents (Invoice ONLY)
    if (documentType === 'Invoice' && invoiceMergeOptions && onInvoiceMergeOptionsChange) {
      list.push({
        key: 'mergeDocuments',
        title: 'Merge Supporting Documents',
        shortLabel: 'Merge Docs',
        icon: Paperclip,
      });
    }

    // 14. Final Summary Step
    list.push({
      key: 'summary',
      title: 'Review & Finalize',
      shortLabel: 'Finish',
      icon: Sparkles,
    });

    return list;
  }, [documentType, hasHeaderBanner, onSplitPercentageChange, availableTaxes.length, onToggleTax, bankAccounts.length, onHideInvoicePaymentStatusChange, items.length, hidePrices, isRental, jobOrder.type, onHideRentalTotalChange, Boolean(invoiceMergeOptions), Boolean(onInvoiceMergeOptionsChange)]);

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const companionPoInputRef = useRef<HTMLInputElement>(null);
  const companionRequestInputRef = useRef<HTMLInputElement>(null);
  const [isSavingPo, setIsSavingPo] = useState(false);

  // Per-step editing states
  const [editingCurrency, setEditingCurrency] = useState(false);
  const [tempCurrency, setTempCurrency] = useState(selectedPrintCurrency || jobOrder.currency || 'NGN');
  const [updateJobOrderCurrencyFlag, setUpdateJobOrderCurrencyFlag] = useState(true);

  const [editingDocNum, setEditingDocNum] = useState(false);
  const [tempDocNum, setTempDocNum] = useState(customInvoiceNumber);

  const [editingContact, setEditingContact] = useState(false);
  const [tempContact, setTempContact] = useState(customContactPerson || jobOrder.contactPerson || '');
  const [updateJobOrderContactFlag, setUpdateJobOrderContactFlag] = useState(true);

  // Tax editing states
  const [editingTaxes, setEditingTaxes] = useState(false);
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('');

  // Active taxes summary
  const activeTaxesList = useMemo(() => {
    return availableTaxes.filter(t => selectedTaxIds.has(t.id));
  }, [availableTaxes, selectedTaxIds]);

  const totalTaxRate = useMemo(() => {
    return activeTaxesList
      .filter(t => t.type === 'Added')
      .reduce((sum, t) => sum + (t.rate || 0), 0);
  }, [activeTaxesList]);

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

  const handleFinishAndSaveJobOrder = async () => {
    if (onSaveToJobOrder) {
      await onSaveToJobOrder();
    }
    onClose();
  };

  const currentCurrencyObj = SUPPORTED_CURRENCIES.find(c => c.code === (selectedPrintCurrency || jobOrder.currency || 'NGN'));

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
              Step-by-step verification before saving or downloading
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

      {/* Main Step Interaction Body */}
      <div className="py-2 min-h-[140px] flex flex-col justify-center">
        {/* STEP 1: CURRENCY */}
        {currentStep.key === 'currency' && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4 text-emerald-600" />
                  <span>Document Currency</span>
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  For this <strong className="text-foreground">{documentType}</strong>, the currency is currently{' '}
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {currentCurrencyObj?.code} ({currentCurrencyObj?.symbol}) - {currentCurrencyObj?.name}
                  </span>.
                </p>
              </div>
            </div>

            {!editingCurrency ? (
              <div className="p-3 rounded-lg bg-background border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium">Do you accept this currency for this {documentType}?</p>
                  <p className="text-[11px] text-muted-foreground">
                    Click <strong>Yes</strong> to keep it and move forward, or <strong>No</strong> to select a different currency.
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
                      setTempCurrency(selectedPrintCurrency || jobOrder.currency || 'NGN');
                      setEditingCurrency(true);
                    }}
                  >
                    No, Change Currency
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-background border border-amber-300 dark:border-amber-800 space-y-3 animate-in fade-in duration-150">
                <div className="space-y-1.5">
                  <Label htmlFor="companion-currency-select" className="text-xs font-semibold">
                    Select New Currency:
                  </Label>
                  <Select
                    value={tempCurrency}
                    onValueChange={(val) => setTempCurrency(val)}
                  >
                    <SelectTrigger id="companion-currency-select" className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Choose currency..." />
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

                <div className="flex items-center space-x-2 pt-1 border-t">
                  <Checkbox
                    id="companion-update-jo-currency"
                    checked={updateJobOrderCurrencyFlag}
                    onCheckedChange={(chk) => setUpdateJobOrderCurrencyFlag(Boolean(chk))}
                  />
                  <Label htmlFor="companion-update-jo-currency" className="text-xs font-medium cursor-pointer text-slate-800 dark:text-slate-200">
                    Also update currency across the entire Job Order in the database
                  </Label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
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
                    onClick={async () => {
                      await onCurrencyChange(tempCurrency, updateJobOrderCurrencyFlag);
                      setEditingCurrency(false);
                      handleNext();
                    }}
                  >
                    Apply & Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 2: DOCUMENT NUMBER */}
        {currentStep.key === 'documentNumber' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Hash className="h-4 w-4 text-indigo-600" />
                <span>{documentType} Number</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                The reference number for this document is currently{' '}
                <strong className="font-mono text-indigo-700 dark:text-indigo-300">
                  {customInvoiceNumber || `${documentType.toUpperCase()}-${jobOrder.jobOrderNumber}`}
                </strong>.
              </p>
            </div>

            {!editingDocNum ? (
              <div className="p-3 rounded-lg bg-background border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium">Do you accept this {documentType} number?</p>
                  <p className="text-[11px] text-muted-foreground">
                    Click <strong>Yes</strong> to keep it, or <strong>No</strong> to customize the number.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    onClick={() => {
                      setEditingDocNum(false);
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
                    className="h-8 text-xs text-indigo-700 border-indigo-300 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                    onClick={() => {
                      setTempDocNum(customInvoiceNumber);
                      setEditingDocNum(true);
                    }}
                  >
                    No, Edit Number
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-background border border-indigo-300 dark:border-indigo-800 space-y-3 animate-in fade-in duration-150">
                <div className="space-y-1.5">
                  <Label htmlFor="companion-doc-num-input" className="text-xs font-semibold">
                    Customize {documentType} Number:
                  </Label>
                  <Input
                    id="companion-doc-num-input"
                    value={tempDocNum}
                    onChange={(e) => setTempDocNum(e.target.value)}
                    className="h-8 font-mono text-xs bg-background"
                    placeholder={`e.g. ${documentType.toUpperCase()}-001`}
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setEditingDocNum(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                    onClick={() => {
                      onCustomInvoiceNumberChange(tempDocNum);
                      setEditingDocNum(false);
                      handleNext();
                    }}
                  >
                    Save Number & Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: CONTACT PERSON */}
        {currentStep.key === 'contactPerson' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-blue-600" />
                <span>Contact Person</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Printed under <strong>BILLED TO / DELIVER TO</strong>. Currently set to:{' '}
                <strong className="text-foreground">{customContactPerson || 'None (Blank)'}</strong>.
              </p>
            </div>

            {!editingContact ? (
              <div className="p-3 rounded-lg bg-background border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium">Do you accept this contact person?</p>
                  <p className="text-[11px] text-muted-foreground">
                    Click <strong>Yes</strong> to keep it, or <strong>No</strong> to change or add a contact person.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    onClick={() => {
                      setEditingContact(false);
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
                    className="h-8 text-xs text-blue-700 border-blue-300 hover:bg-blue-50 dark:border-blue-700 dark:text-blue-300"
                    onClick={() => {
                      setTempContact(customContactPerson);
                      setEditingContact(true);
                    }}
                  >
                    No, Edit Contact Person
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-background border border-blue-300 dark:border-blue-800 space-y-3 animate-in fade-in duration-150">
                <div className="space-y-1.5">
                  <Label htmlFor="companion-contact-input" className="text-xs font-semibold">
                    Contact Person Name:
                  </Label>
                  <Input
                    id="companion-contact-input"
                    value={tempContact}
                    onChange={(e) => setTempContact(e.target.value)}
                    placeholder="e.g. EDITI IKOH"
                    className="h-8 text-xs bg-background"
                  />
                </div>

                <div className="flex items-center space-x-2 pt-1 border-t">
                  <Checkbox
                    id="companion-update-jo-contact"
                    checked={updateJobOrderContactFlag}
                    onCheckedChange={(chk) => setUpdateJobOrderContactFlag(Boolean(chk))}
                  />
                  <Label htmlFor="companion-update-jo-contact" className="text-xs font-medium cursor-pointer text-slate-800 dark:text-slate-200">
                    Also update Contact Person on Job Order in the database
                  </Label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setEditingContact(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={async () => {
                      await onContactPersonChange(tempContact, updateJobOrderContactFlag);
                      setEditingContact(false);
                      handleNext();
                    }}
                  >
                    Save Contact & Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: PRICE VISIBILITY */}
        {currentStep.key === 'priceVisibility' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                {hidePrices ? <EyeOff className="h-4 w-4 text-amber-600" /> : <Eye className="h-4 w-4 text-emerald-600" />}
                <span>Unit and Total Prices Visibility</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Prices are currently{' '}
                <strong className={hidePrices ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                  {hidePrices ? 'HIDDEN (Quantity Only)' : 'SHOWN (Full Pricing & Totals)'}
                </strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-background border">
              <button
                type="button"
                onClick={() => {
                  onHidePricesChange(false);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  !hidePrices
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-emerald-900 dark:text-emerald-200">Show Full Prices</span>
                  {!hidePrices && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Displays item unit rates, subtotals, VAT, and grand totals.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onHidePricesChange(true);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  hidePrices
                    ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-amber-900 dark:text-amber-200">Hide Prices (Quantity Only)</span>
                  {hidePrices && <CheckCircle2 className="h-4 w-4 text-amber-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Omits rates and totals. Useful for delivery checklists and non-financial copies.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: HEADER DESIGN */}
        {currentStep.key === 'headerDesign' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Building className="h-4 w-4 text-emerald-600" />
                <span>Header Design</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose the visual banner or logo layout at the top of the page.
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
                  Crisp logo on left, company address & details on right.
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

        {/* STEP 6: SPLIT PERCENTAGE (Invoice & Proforma only) */}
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
                  <Label htmlFor="companion-split-input" className="text-xs text-muted-foreground">Custom %:</Label>
                  <Input
                    id="companion-split-input"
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

        {/* STEP 7: TAXES (VAT / WHT / Custom Taxes for Invoice & Proforma) */}
        {currentStep.key === 'taxes' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-emerald-600" />
                <span>Document Taxes (VAT / WHT)</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select applicable taxes for this <strong className="text-foreground">{documentType}</strong>.
                {activeTaxesList.length > 0 ? (
                  <span className="ml-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                    Active: {activeTaxesList.map(t => `${t.name} (${t.rate}%)`).join(', ')} (Total Added: {totalTaxRate}%)
                  </span>
                ) : (
                  <span className="ml-1 text-muted-foreground">Currently: No taxes selected (0%).</span>
                )}
              </p>
            </div>

            {!editingTaxes ? (
              <div className="p-3 rounded-lg bg-background border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-medium">Do you accept these tax settings for this {documentType}?</p>
                  <p className="text-[11px] text-muted-foreground">
                    Click <strong>Yes</strong> to keep them and move forward, or <strong>No</strong> to adjust taxes or add custom tax.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                    onClick={() => {
                      setEditingTaxes(false);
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
                    className="h-8 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                    onClick={() => setEditingTaxes(true)}
                  >
                    No, Edit Taxes
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-background border border-emerald-300 dark:border-emerald-800 space-y-3 animate-in fade-in duration-150">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Select Applicable Taxes:</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                    {availableTaxes.map(tax => {
                      const isChecked = selectedTaxIds.has(tax.id);
                      return (
                        <div
                          key={tax.id}
                          className="flex items-center space-x-2 text-xs p-2 rounded border bg-muted/20 hover:bg-muted/40 cursor-pointer"
                          onClick={() => onToggleTax?.(tax.id, !isChecked)}
                        >
                          <Checkbox
                            id={`companion-tax-${tax.id}`}
                            checked={isChecked}
                            onCheckedChange={(chk) => onToggleTax?.(tax.id, Boolean(chk))}
                            onClick={(e) => e.stopPropagation()}
                          />
                          <label htmlFor={`companion-tax-${tax.id}`} className="flex-1 cursor-pointer truncate">
                            <span className="font-semibold">{tax.name}</span>
                            <span className="text-muted-foreground ml-1">({tax.rate}%)</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Inline add custom tax */}
                {onAddCustomTax && (
                  <div className="pt-2 border-t space-y-2">
                    <Label className="text-[11px] font-semibold text-muted-foreground">Add Custom Tax:</Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        placeholder="Tax Name (e.g. WHT)"
                        value={newTaxName}
                        onChange={(e) => setNewTaxName(e.target.value)}
                        className="h-7 text-xs w-36 bg-background"
                      />
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          placeholder="Rate %"
                          value={newTaxRate}
                          onChange={(e) => setNewTaxRate(e.target.value)}
                          className="h-7 text-xs w-20 font-mono bg-background"
                          step="0.01"
                          min="0"
                        />
                        <span className="text-xs text-muted-foreground">%</span>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                        onClick={() => {
                          const rateNum = parseFloat(newTaxRate);
                          if (newTaxName.trim() && !isNaN(rateNum) && rateNum > 0) {
                            onAddCustomTax(newTaxName.trim(), rateNum);
                            setNewTaxName('');
                            setNewTaxRate('');
                          }
                        }}
                      >
                        Add Tax
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1 border-t">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setEditingTaxes(false)}
                  >
                    Done Editing
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => {
                      setEditingTaxes(false);
                      handleNext();
                    }}
                  >
                    Confirm Taxes & Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 8: BANK ACCOUNTS (Invoice, Proforma, Full Report) */}
        {currentStep.key === 'bankAccounts' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-blue-600" />
                <span>Bank Accounts & Payment Instructions</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Select which company bank accounts should be displayed on this {documentType}:
              </p>
            </div>

            <div className="p-3 rounded-lg bg-background border space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {bankAccounts.map((acc) => {
                  const isChecked = selectedBankIds.has(acc.id);
                  return (
                    <div
                      key={acc.id}
                      className="flex items-center space-x-2 text-xs p-2 rounded border bg-muted/20 hover:bg-muted/40 cursor-pointer"
                      onClick={() => onToggleBank?.(acc.id, !isChecked)}
                    >
                      <Checkbox
                        id={`companion-bank-${acc.id}`}
                        checked={isChecked}
                        onCheckedChange={(chk) => onToggleBank?.(acc.id, Boolean(chk))}
                        onClick={(e) => e.stopPropagation()}
                      />
                      <label htmlFor={`companion-bank-${acc.id}`} className="flex-1 cursor-pointer truncate">
                        <span className="font-semibold">{acc.bankName}</span>
                        <span className="text-muted-foreground ml-1 font-mono">({acc.accountNumber})</span>
                      </label>
                    </div>
                  );
                })}
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t text-xs">
                {onShowSortCodeChange && (
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="companion-toggle-sort"
                      checked={showSortCode}
                      onCheckedChange={(c) => onShowSortCodeChange(Boolean(c))}
                    />
                    <Label htmlFor="companion-toggle-sort" className="text-xs cursor-pointer">Sort Code</Label>
                  </div>
                )}
                {onShowSwiftCodeChange && (
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="companion-toggle-swift"
                      checked={showSwiftCode}
                      onCheckedChange={(c) => onShowSwiftCodeChange(Boolean(c))}
                    />
                    <Label htmlFor="companion-toggle-swift" className="text-xs cursor-pointer">Swift Code</Label>
                  </div>
                )}
                {onShowCorrespondingBankChange && (
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="companion-toggle-corr"
                      checked={showCorrespondingBank}
                      onCheckedChange={(c) => onShowCorrespondingBankChange(Boolean(c))}
                    />
                    <Label htmlFor="companion-toggle-corr" className="text-xs cursor-pointer">Corresponding Bank</Label>
                  </div>
                )}
              </div>

              {/* Terms of payment */}
              {onPaymentTermsChange && (
                <div className="space-y-1 pt-1">
                  <Label htmlFor="companion-payment-terms" className="text-xs font-medium">Terms of Payment:</Label>
                  <Input
                    id="companion-payment-terms"
                    placeholder="e.g. 50% advance upon confirmation, balance on delivery"
                    value={paymentTerms}
                    onChange={(e) => onPaymentTermsChange(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>
              )}

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={handleNext}
                >
                  Save Bank Details & Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 9: CLIENT CLEAN COPY (Invoice only) */}
        {currentStep.key === 'clientCleanCopy' && onHideInvoicePaymentStatusChange && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                <span>Client Copy vs Internal Copy</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose whether to present a clean official copy to the client or an internal company audit copy.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-background border">
              <button
                type="button"
                onClick={() => {
                  onHideInvoicePaymentStatusChange(true);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  hideInvoicePaymentStatus
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-indigo-950 dark:text-indigo-200">Client Clean Copy (Recommended)</span>
                  {hideInvoicePaymentStatus && <CheckCircle2 className="h-4 w-4 text-indigo-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Strips internal payment watermarks and balance due notes for a pristine client bill.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onHideInvoicePaymentStatusChange(false);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  !hideInvoicePaymentStatus
                    ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-amber-950 dark:text-amber-200">Internal Audit Copy</span>
                  {!hideInvoicePaymentStatus && <CheckCircle2 className="h-4 w-4 text-amber-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Includes payment status watermark (e.g. Unpaid / Partial), recorded receipts, and balance due.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP: RENTAL TOTAL & WORDS VISIBILITY */}
        {currentStep.key === 'rentalTotalVisibility' && onHideRentalTotalChange && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Calculator className="h-4 w-4 text-emerald-600" />
                <span>{(isRental || jobOrder.type === 'Rental') ? 'Rental Rate Schedule & Total Mode' : 'Total & Words Visibility'}</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                {(isRental || jobOrder.type === 'Rental')
                  ? 'For equipment rentals with separate daily rates, replacement costs, and redress charges, choose whether to present a pure rate schedule (with TOTAL: TBD) or a standard calculated lump-sum total.'
                  : 'Choose whether to hide the bottom lump-sum total section and amount in words.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-background border">
              <button
                type="button"
                onClick={() => {
                  onHideRentalTotalChange(true);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  hideRentalTotal
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-emerald-950 dark:text-emerald-200">
                    Rate Schedule / TBD Mode (Recommended)
                  </span>
                  {hideRentalTotal && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Strips the lump-sum calculation box and "Amount in words". Displays <strong>TOTAL: TBD</strong> so client only sees applicable daily rates and charges.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onHideRentalTotalChange(false);
                  handleNext();
                }}
                className={`p-3 rounded-lg border text-left transition-all ${
                  !hideRentalTotal
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                    : 'hover:bg-muted/50 border-muted'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-blue-950 dark:text-blue-200">
                    Standard Calculated Total
                  </span>
                  {!hideRentalTotal && <CheckCircle2 className="h-4 w-4 text-blue-600" />}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Calculates and displays Gross Total, Taxes, Net Total, and full Amount in words.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* STEP 11: SIGNATORIES */}
        {currentStep.key === 'signatories' && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <FileSignature className="h-4 w-4 text-blue-600" />
                <span>Document Signatories</span>
              </h4>
              <p className="text-xs text-muted-foreground mt-0.5">
                Specify the initiator, company authorized signatory, and customer signatory.
              </p>
            </div>

            <div className="p-3 rounded-lg bg-background border space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Initiator */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">1. Document Initiator:</Label>
                  <Select
                    value={initiatorName || loggedInUser?.name || ''}
                    onValueChange={(val) => {
                      const matched = users.find(u => u.name === val || u.id === val);
                      if (matched) {
                        onInitiatorChange(matched.name, matched.email || '', matched.portfolio || '');
                      } else {
                        onInitiatorChange(val, '', '');
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Initiator" />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map(u => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.portfolio ? `(${u.portfolio})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Authorized Signatory */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">2. Authorized Signatory:</Label>
                    {authorizedSignatory && (
                      <button
                        type="button"
                        onClick={() => onAuthorizedSignatoryChange('', '')}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear (Blank)
                      </button>
                    )}
                  </div>
                  <Select
                    value={authorizedSignatory || 'NONE'}
                    onValueChange={(val) => {
                      if (val === 'NONE') {
                        onAuthorizedSignatoryChange('', '');
                      } else {
                        const matched = users.find(u => u.name === val || u.id === val);
                        onAuthorizedSignatoryChange(matched ? matched.name : val, matched ? (matched.portfolio || matched.department || 'Authorized Signatory') : '');
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Signatory" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                      {users.map(u => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.portfolio ? `— ${u.portfolio}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Signed By */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">3. Signed By (Signature):</Label>
                  <Select
                    value={signerName || authorizedSignatory || 'NONE'}
                    onValueChange={(val) => {
                      if (val === 'NONE') {
                        onSignerChange('', '');
                      } else {
                        const matched = users.find(u => u.name === val || u.id === val);
                        onSignerChange(matched ? matched.name : val, matched?.signatureUrl || '');
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Signer" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE" className="text-xs text-muted-foreground">— None (Blank) —</SelectItem>
                      {users.map(u => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Customer Signatory */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">4. Customer Signatory:</Label>
                    {customerSignatory && (
                      <button
                        type="button"
                        onClick={() => onCustomerSignatoryChange('')}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear (Blank)
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(customContactPerson || jobOrder.contactPerson) && (
                      <button
                        type="button"
                        onClick={() => onCustomerSignatoryChange(customContactPerson || jobOrder.contactPerson || '')}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          customerSignatory === (customContactPerson || jobOrder.contactPerson)
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Contact: {customContactPerson || jobOrder.contactPerson}
                      </button>
                    )}
                    {jobOrder.customerName && (
                      <button
                        type="button"
                        onClick={() => onCustomerSignatoryChange(jobOrder.customerName || '')}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          customerSignatory === jobOrder.customerName
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Client: {jobOrder.customerName}
                      </button>
                    )}
                  </div>
                  <Input
                    value={customerSignatory}
                    onChange={(e) => onCustomerSignatoryChange(e.target.value)}
                    placeholder="Enter customer signatory name..."
                    className="h-8 text-xs bg-background"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Signature box above line stays blank for pen signing.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                  onClick={handleNext}
                >
                  Accept Signatories & Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 11: ITEMS SELECTION & QUANTITY / PRICE EDITING */}
        {currentStep.key === 'items' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <CheckSquare className="h-4 w-4 text-primary" />
                  <span>Select & Edit Items to Include</span>
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Currently <strong className="text-foreground">{selectedItemIds.size} of {items.length}</strong> items included in this {documentType}.
                  {onItemChange && (
                    <span> You can adjust <strong>Quantity</strong>{documentType !== 'Waybill' && canViewFinancials ? <> and <strong>Unit Price / Amount</strong></> : null} directly below.</span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={onSelectAllItems}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={onDeselectAllItems}
                >
                  Deselect All
                </Button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-background border max-h-60 overflow-y-auto space-y-2">
              {items.map((item) => {
                const isSelected = selectedItemIds.has(item.id);
                const liveItem = (selectedItems || []).find((si) => si.id === item.id) || item;
                const qty = liveItem.quantity && liveItem.quantity > 0 ? liveItem.quantity : 1;
                const unitPrice = typeof liveItem.price === 'number' ? liveItem.price : 0;
                const defaultRentalDays = jobOrder.rentalDays && jobOrder.rentalDays > 0 ? jobOrder.rentalDays : 1;
                const effectiveDays = isRental
                  ? (liveItem.rentalDays && liveItem.rentalDays > 0 ? liveItem.rentalDays : defaultRentalDays)
                  : 1;
                const lineAmount = Math.round(qty * unitPrice * effectiveDays * 100) / 100;
                const showPriceControls = Boolean(onItemChange && documentType !== 'Waybill' && canViewFinancials && !hidePrices);

                return (
                  <div
                    key={item.id}
                    onClick={() => onToggleItem(item.id)}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs p-2 rounded-md border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-muted/15 hover:bg-muted/30 border-border'
                        : 'bg-muted/30 border-dashed opacity-60'
                    }`}
                  >
                    <div className="flex items-center space-x-2 min-w-0 flex-1">
                      <Checkbox
                        id={`companion-item-${item.id}`}
                        checked={isSelected}
                        onCheckedChange={() => onToggleItem(item.id)}
                        onClick={(e) => e.stopPropagation()}
                      />
                      {isSelected && onItemDescriptionChange ? (
                        <div className="flex-1 min-w-0 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <Input
                            type="text"
                            value={liveItem.description || ''}
                            onChange={(e) => onItemDescriptionChange(item.id, e.target.value)}
                            placeholder="Item description..."
                            className="h-7 text-xs font-medium px-2 bg-background flex-1 min-w-0"
                          />
                          {isRental && effectiveDays > 1 && (
                            <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium shrink-0">
                              ({effectiveDays} days)
                            </span>
                          )}
                        </div>
                      ) : (
                        <label htmlFor={`companion-item-${item.id}`} className="flex-1 cursor-pointer truncate">
                          <span className="font-medium text-foreground">{liveItem.description}</span>
                          {!isSelected && (
                            <span className="text-muted-foreground ml-1">(Qty: {qty})</span>
                          )}
                          {isSelected && isRental && effectiveDays > 1 && (
                            <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium ml-1.5">
                              ({effectiveDays} days)
                            </span>
                          )}
                        </label>
                      )}
                    </div>

                    {isSelected && onItemChange ? (
                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0 pl-6 sm:pl-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-muted-foreground font-semibold">Qty:</span>
                          <Input
                            type="number"
                            min={1}
                            value={qty}
                            onChange={(e) => {
                              const nextQty = Math.max(1, parseInt(e.target.value, 10) || 1);
                              onItemChange(item.id, 'quantity', nextQty);
                            }}
                            className="h-7 w-16 text-xs font-mono px-1.5 text-center bg-background"
                          />
                        </div>

                        {showPriceControls && (
                          <>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-muted-foreground font-semibold">
                                {isRental ? 'Rate:' : 'Price:'}
                              </span>
                              <div className="relative flex items-center">
                                {currencySymbol && (
                                  <span className="text-[10px] text-muted-foreground mr-0.5 font-mono">{currencySymbol}</span>
                                )}
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={unitPrice}
                                  onChange={(e) => {
                                    const nextPrice = e.target.value === '' ? 0 : (parseFloat(e.target.value) || 0);
                                    onItemChange(item.id, 'price', Math.max(0, nextPrice));
                                  }}
                                  className="h-7 w-24 text-xs font-mono px-1.5 text-right bg-background"
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-muted-foreground font-semibold">Amount:</span>
                              <div className="relative flex items-center">
                                {currencySymbol && (
                                  <span className="text-[10px] text-muted-foreground mr-0.5 font-mono">{currencySymbol}</span>
                                )}
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={lineAmount}
                                  onChange={(e) => {
                                    const targetAmt = e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0);
                                    const divisor = Math.max(1, qty * effectiveDays);
                                    const derivedUnit = Math.round((targetAmt / divisor) * 100) / 100;
                                    onItemChange(item.id, 'price', derivedUnit);
                                  }}
                                  className="h-7 w-28 text-xs font-mono font-semibold px-1.5 text-right bg-background"
                                  title="Edit total line amount (automatically updates unit price)"
                                />
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    ) : isSelected ? (
                      <span className="text-muted-foreground text-[11px] shrink-0">(Qty: {qty})</span>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {documentType !== 'Waybill' && canViewFinancials && !hidePrices && selectedItemIds.size > 0 && (
              <div className="flex items-center justify-end gap-2 text-xs px-1">
                <span className="text-muted-foreground font-medium">Selected Items Subtotal:</span>
                <span className="font-mono font-bold text-foreground">
                  {currencySymbol}
                  {items
                    .filter((it) => selectedItemIds.has(it.id))
                    .reduce((sum, it) => {
                      const live = (selectedItems || []).find((si) => si.id === it.id) || it;
                      const defaultDays = jobOrder.rentalDays && jobOrder.rentalDays > 0 ? jobOrder.rentalDays : 1;
                      const days = isRental
                        ? (live.rentalDays && live.rentalDays > 0 ? live.rentalDays : defaultDays)
                        : 1;
                      return sum + (live.quantity || 1) * (live.price || 0) * days;
                    }, 0)
                    .toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="sm"
                className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                onClick={handleNext}
              >
                Confirm Items & Next
              </Button>
            </div>
          </div>
        )}

        {/* STEP 13: MERGE SUPPORTING DOCUMENTS (INVOICE ONLY) */}
        {currentStep.key === 'mergeDocuments' && documentType === 'Invoice' && invoiceMergeOptions && onInvoiceMergeOptionsChange && (() => {
          const isNoneSelected = !invoiceMergeOptions.waybill && !invoiceMergeOptions.po && !invoiceMergeOptions.request;
          const activeOrder = [
            'Invoice',
            ...(invoiceMergeOptions.waybill ? [`Signed Waybill${signedWaybillCount > 0 ? ` (${signedWaybillCount})` : ''}`] : []),
            ...(invoiceMergeOptions.po ? [`Customer PO${poDocumentsCount > 0 ? ` (${poDocumentsCount})` : ''}`] : []),
            ...(invoiceMergeOptions.request ? [`Customer Request${requestDocumentsCount > 0 ? ` (${requestDocumentsCount})` : ''}`] : []),
          ];

          const displayPoNumber = activePoNumber || jobOrder.poNumber || '';
          const isPoSavedToJob = displayPoNumber.trim() === (jobOrder.poNumber || '').trim();

          return (
            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Paperclip className="h-4 w-4 text-indigo-600" />
                  <span>PO Number, Document Uploads &amp; Merge</span>
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Enter the Customer PO number, upload missing documents directly, and tick which files to append behind the Invoice on Print, PDF &amp; Save.
                </p>
              </div>

              {onPoNumberChange && (
                <div className="p-2.5 rounded-lg bg-background border flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Label htmlFor="companion-po-number-input" className="text-xs font-semibold whitespace-nowrap">
                      Customer PO #:
                    </Label>
                    <Input
                      id="companion-po-number-input"
                      value={activePoNumber}
                      onChange={(e) => onPoNumberChange(e.target.value, false)}
                      placeholder={jobOrder.poNumber || "Enter Customer PO Number..."}
                      className="h-7 text-xs font-mono w-48 sm:w-56 bg-background"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSavingPo || !activePoNumber.trim() || isPoSavedToJob}
                    className="h-7 text-xs gap-1.5 border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                    onClick={async () => {
                      setIsSavingPo(true);
                      try {
                        await onPoNumberChange(activePoNumber, true);
                      } finally {
                        setIsSavingPo(false);
                      }
                    }}
                  >
                    {isSavingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-sky-600" />}
                    <span>{isPoSavedToJob && activePoNumber.trim() ? 'Saved on Job' : 'Save PO # to Job'}</span>
                  </Button>
                </div>
              )}

              <div className="p-3 rounded-lg bg-background border space-y-2.5">
                {onUploadPoDocuments && (
                  <input
                    ref={companionPoInputRef}
                    type="file"
                    multiple
                    accept=".pdf,image/*,.doc,.docx"
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        await onUploadPoDocuments(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                )}
                {onUploadCustomerRequestDocuments && (
                  <input
                    ref={companionRequestInputRef}
                    type="file"
                    multiple
                    accept=".pdf,image/*,.doc,.docx,.msg,.eml,.txt"
                    className="hidden"
                    onChange={async (e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        await onUploadCustomerRequestDocuments(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                )}

                <div
                  onClick={() => onInvoiceMergeOptionsChange({ waybill: false, po: false, request: false })}
                  className={`flex items-center justify-between p-2 rounded-md border cursor-pointer transition-colors ${
                    isNoneSelected ? 'bg-indigo-50/70 border-indigo-300 dark:bg-indigo-950/30 dark:border-indigo-700' : 'hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="companion-merge-none"
                      checked={isNoneSelected}
                      onCheckedChange={() => onInvoiceMergeOptionsChange({ waybill: false, po: false, request: false })}
                    />
                    <Label htmlFor="companion-merge-none" className="text-xs font-semibold cursor-pointer">
                      None (Invoice Only)
                    </Label>
                  </div>
                  <span className="text-[11px] text-muted-foreground">Default single Invoice</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div
                    onClick={() => onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, waybill: !invoiceMergeOptions.waybill })}
                    className={`flex flex-col justify-between gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      invoiceMergeOptions.waybill ? 'bg-emerald-50/70 border-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-700' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id="companion-merge-waybill"
                          checked={invoiceMergeOptions.waybill}
                          onCheckedChange={(checked) =>
                            onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, waybill: Boolean(checked) })
                          }
                        />
                        <Label htmlFor="companion-merge-waybill" className="text-xs font-medium cursor-pointer truncate">
                          1. Signed Waybill
                        </Label>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${signedWaybillCount > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'text-muted-foreground'}`}>
                        {selectedWaybillTrancheId
                          ? (signedWaybillCount > 0 ? `${signedWaybillCount} tranche` : '0 tranche')
                          : `${signedWaybillCount}`}
                      </Badge>
                    </div>
                    {onUploadSignedWaybill && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 text-[11px] gap-1 w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUploadSignedWaybill();
                        }}
                      >
                        <Upload className="h-3 w-3 text-emerald-600" />
                        <span>Upload Waybill</span>
                      </Button>
                    )}
                  </div>

                  <div
                    onClick={() => onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, po: !invoiceMergeOptions.po })}
                    className={`flex flex-col justify-between gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      invoiceMergeOptions.po ? 'bg-sky-50/70 border-sky-400 dark:bg-sky-950/30 dark:border-sky-700' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id="companion-merge-po"
                          checked={invoiceMergeOptions.po}
                          onCheckedChange={(checked) =>
                            onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, po: Boolean(checked) })
                          }
                        />
                        <Label htmlFor="companion-merge-po" className="text-xs font-medium cursor-pointer truncate">
                          2. Customer PO
                        </Label>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${poDocumentsCount > 0 ? 'bg-sky-50 text-sky-700 border-sky-300' : 'text-muted-foreground'}`}>
                        {poDocumentsCount}
                      </Badge>
                    </div>
                    {onUploadPoDocuments && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isUploadingPo}
                        className="h-6 text-[11px] gap-1 w-full border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          companionPoInputRef.current?.click();
                        }}
                      >
                        {isUploadingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-sky-600" />}
                        <span>{isUploadingPo ? 'Uploading...' : 'Upload PO'}</span>
                      </Button>
                    )}
                  </div>

                  <div
                    onClick={() => onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, request: !invoiceMergeOptions.request })}
                    className={`flex flex-col justify-between gap-2 p-2.5 rounded-md border cursor-pointer transition-colors ${
                      invoiceMergeOptions.request ? 'bg-indigo-50/70 border-indigo-400 dark:bg-indigo-950/30 dark:border-indigo-700' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Checkbox
                          id="companion-merge-request"
                          checked={invoiceMergeOptions.request}
                          onCheckedChange={(checked) =>
                            onInvoiceMergeOptionsChange({ ...invoiceMergeOptions, request: Boolean(checked) })
                          }
                        />
                        <Label htmlFor="companion-merge-request" className="text-xs font-medium cursor-pointer truncate">
                          3. Customer Request
                        </Label>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${requestDocumentsCount > 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-300' : 'text-muted-foreground'}`}>
                        {requestDocumentsCount}
                      </Badge>
                    </div>
                    {onUploadCustomerRequestDocuments && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isUploadingCustomerRequest}
                        className="h-6 text-[11px] gap-1 w-full border-indigo-300 text-indigo-800 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                        onClick={(e) => {
                          e.stopPropagation();
                          companionRequestInputRef.current?.click();
                        }}
                      >
                        {isUploadingCustomerRequest ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-indigo-600" />}
                        <span>{isUploadingCustomerRequest ? 'Uploading...' : 'Upload Request'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px] text-muted-foreground">
                  <span>
                    Page Merge Order: <strong className="text-foreground">{activeOrder.join(' → ')}</strong>
                  </span>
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

        {/* STEP 14: SUMMARY & EXPORT */}
        {currentStep.key === 'summary' && (
          <div className="space-y-3">
            <div className="text-center py-1">
              <div className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 mb-1">
                <Sparkles className="h-5 w-5" />
              </div>
              <h4 className="text-base font-bold text-foreground">
                🎉 Your {documentType} is Ready!
              </h4>
              <p className="text-xs text-muted-foreground">
                All companion steps are complete. Click below to save your changes to the Job Order, download, or print.
              </p>
            </div>

            <div className={`grid grid-cols-2 ${documentType === 'Invoice' ? 'sm:grid-cols-6' : 'sm:grid-cols-5'} gap-2 p-3 rounded-lg bg-background border text-xs`}>
              <div className="p-2 rounded bg-muted/20">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Ref No:</span>
                <span className="font-mono font-bold truncate block">{customInvoiceNumber || `${documentType.toUpperCase()}-${jobOrder.jobOrderNumber}`}</span>
              </div>
              <div className="p-2 rounded bg-muted/20">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Currency:</span>
                <span className="font-bold truncate block">{selectedPrintCurrency || jobOrder.currency || 'NGN'}</span>
              </div>
              <div className="p-2 rounded bg-muted/20">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Contact:</span>
                <span className="font-bold truncate block">{customContactPerson || 'None'}</span>
              </div>
              <div className="p-2 rounded bg-muted/20">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Items:</span>
                <span className="font-bold truncate block">{selectedItemIds.size} of {items.length}</span>
              </div>
              <div className="p-2 rounded bg-muted/20">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Total Mode:</span>
                <span className="font-bold truncate block text-emerald-600 dark:text-emerald-400">
                  {hideRentalTotal ? 'Hidden (TBD)' : 'Calculated'}
                </span>
              </div>
              {documentType === 'Invoice' && (
                <div className="p-2 rounded bg-muted/20">
                  <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Merge Packet:</span>
                  <span className="font-bold truncate block text-indigo-600 dark:text-indigo-400" title={
                    invoiceMergeOptions && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)
                      ? ['Invoice', ...(invoiceMergeOptions.waybill ? ['Waybill'] : []), ...(invoiceMergeOptions.po ? ['PO'] : []), ...(invoiceMergeOptions.request ? ['Request'] : [])].join(' → ')
                      : 'Invoice Only'
                  }>
                    {invoiceMergeOptions && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)
                      ? ['Invoice', ...(invoiceMergeOptions.waybill ? ['Waybill'] : []), ...(invoiceMergeOptions.po ? ['PO'] : []), ...(invoiceMergeOptions.request ? ['Request'] : [])].join(' + ')
                      : 'Invoice Only'}
                  </span>
                </div>
              )}
            </div>

            {/* Direct Save to Job Order Button */}
            {onSaveToJobOrder && (
              <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-xs">
                  <span className="font-semibold text-emerald-900 dark:text-emerald-200 block">Update Job Order in Database:</span>
                  <span className="text-[11px] text-muted-foreground">
                    Saves all item quantities, prices/amounts, currency, contact person, and tax changes back to Job Order #{jobOrder.jobOrderNumber}.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 shadow-xs"
                  onClick={handleFinishAndSaveJobOrder}
                >
                  <Save className="h-3.5 w-3.5" />
                  Update Job Order & Exit
                </Button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t">
              {onSaveToHistory && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={onSaveToHistory}
                >
                  <Save className="h-3.5 w-3.5 text-blue-600" />
                  Save to History
                </Button>
              )}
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
              {onDownloadExcel && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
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
                  variant="secondary"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={onPrint}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
                onClick={onClose}
              >
                Close Companion
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Step Navigation Bar */}
      <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-indigo-200/50 dark:border-indigo-900/40">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
          onClick={handlePrev}
          disabled={currentStepIndex === 0}
        >
          <ArrowLeft className="h-3 w-3" />
          <span>Back</span>
        </Button>

        <div className="flex items-center gap-1.5">
          {currentStepIndex < steps.length - 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground hover:text-indigo-600 gap-1"
              onClick={handleNext}
            >
              <span>Skip</span>
              <ArrowRight className="h-3 w-3" />
            </Button>
          )}

          {currentStepIndex < steps.length - 1 ? (
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium gap-1"
              onClick={handleNext}
            >
              <span>Next</span>
              <ArrowRight className="h-3 w-3" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1"
              onClick={handleFinishAndSaveJobOrder}
            >
              <Check className="h-3 w-3" />
              <span>Done & Update Job Order</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
