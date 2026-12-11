"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { format, differenceInDays } from "date-fns";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import { useSettings } from "@/hooks/use-settings";
import { combineUploadedFiles } from "@/lib/pdf-merge-utils";
import { useToast } from "@/hooks/use-toast";
import {
  JobOrder,
  JobOrderItem,
  RentalCharge,
  Request,
  RequestItem,
  Customer,
  Supplier,
  Payment,
  PaymentStatus,
  Tax,
  BankAccount,
  DocumentReference,
  InventoryItem,
  InventoryCategory,
  GeneratedDocumentRecord,
  getJobOrderPOs,
  getClientDeliveryWaybills,
  ClientPurchaseOrderEntry,
} from "@/lib/types";
import { syncRequestItemsWithInventory } from "@/lib/inventory-reversal-utils";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, sanitizeFirestoreData } from "@/lib/utils";
import { generateJobOrderNumber, generatePurchaseOrderNumber } from "@/lib/numbering";
import { PrintableDocument } from "@/components/printable-document";
import { PrintableRequest } from "@/components/printable-request";
import { RequestPreviewCompanion } from "@/components/request-preview-companion";
import { DocumentUploadDialog } from "@/components/document-upload-dialog";
import { RentalPeriodRatePicker } from "@/components/rental-period-rate-picker";
import { db } from "@/lib/firebase";
import { collection, addDoc, updateDoc, doc, writeBatch } from "firebase/firestore";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { SUPPORTED_CURRENCIES, getCurrencySymbol, convertCurrency, convertToBaseCurrency, getJobOrderTrueFinancials } from "@/lib/currency";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import {
  Plus,
  PlusCircle,
  Printer,
  FileDown,
  FileSpreadsheet,
  Search,
  CheckCircle,
  Clock,
  ArrowRight,
  Copy,
  ExternalLink,
  MessageCircle,
  DollarSign,
  Fuel,
  Wrench,
  Truck,
  FileText,
  FileSignature,
  RefreshCw,
  Briefcase,
  Trash2,
  Check,
  X,
  ChevronsUpDown,
  MoreHorizontal,
  Sparkles,
  UserCheck,
  HandCoins,
  CheckCircle2,
  PhoneCall,
  Layers,
  XCircle,
  Loader2,
  Eye,
  Send,
  Upload,
  UploadCloud,
  Paperclip,
  Share2,
  Archive,
  CheckCheck,
  RotateCcw,
  Edit,
  FolderOpen,
  GitMerge,
  AlertCircle,
  Store,
  Calendar,
  Percent,
  Coins,
  PackageMinus,
  Warehouse,
  Camera,
  FolderSync,
  ClipboardList,
} from "lucide-react";
import { CameraCaptureDialog } from "@/components/camera-capture-dialog";
import { MergeRequestsDialog } from "@/components/merge-requests-dialog";
import { MergeJobOrdersDialog } from "@/components/merge-job-orders-dialog";
import { RequisitionImportExportModal } from "@/components/requisition-import-export-modal";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { SheetPasteModal, SheetItemResult } from "@/components/sheet-paste-modal";
import { executeUnmergeJobOrder, executeUnmergeRequest, isUserAdmin, canUserViewFinancials } from "@/lib/merge-utils";
import { renderElementToSmartJsPdf } from "@/lib/pdf-smart-slice";
import { printHtmlElement } from "@/lib/print-utils";

const uid = () => `sq_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

export function AccountantWorkflowDesk() {
  const {
    jobOrders,
    requests,
    generalJournalLedgerEntries,
    operationsTransactions,
    customers,
    suppliers,
    users,
    inventory = [],
    inventoryCategories = [],
    expenseCategories,
    addExpenseCategory,
    paymentTypes,
    taxes,
    currency,
    exchangeRates,
    businessProfile,
    loggedInUser,
    addJobOrder,
    updateJobOrder,
    deleteJobOrder,
    addRequest,
    updateRequest,
    deleteRequest,
    addGeneralJournalLedgerEntry,
    addOperationsTransaction,
    addCustomer,
    addSupplier,
    accountantWorkflowNotificationCount,
  } = useSettings();

  const { toast } = useToast();
  const router = useRouter();
  const printContainerRef = useRef<HTMLDivElement>(null);
  const printVoucherRef = useRef<HTMLDivElement>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<string>("invoices");

  // Filters & Searches
  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<"ALL" | "AWAITING_ALERT" | "PARTIAL" | "PAID" | "RENTAL">("ALL");
  const [invoiceSourceFilter, setInvoiceSourceFilter] = useState<"ALL" | "ACCOUNTANT_DESK" | "REGISTRY_IMPORT">("ALL");
  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState("ALL");
  const [expenseSourceFilter, setExpenseSourceFilter] = useState<"ALL" | "ACCOUNTANT_DESK" | "REGISTRY_IMPORT">("ALL");
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<"ALL" | "PENDING" | "AWAITING_DISBURSAL" | "AWAITING_RECEIPT" | "PARTIAL" | "CLOSED">("ALL");
  const [alertFollowUpFilter, setAlertFollowUpFilter] = useState<"ALL" | "INVOICES" | "REQUESTS">("ALL");
  const [alertSearch, setAlertSearch] = useState("");

  // Administrator check
  const isAdmin = useMemo(() => isUserAdmin(loggedInUser), [loggedInUser]);

  // Request Merging for Administrators
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);
  const [isMergeExpenseDialogOpen, setIsMergeExpenseDialogOpen] = useState(false);

  // Job Order / Invoice Merging
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [isMergeJobOrderDialogOpen, setIsMergeJobOrderDialogOpen] = useState(false);

  const handleOpenMergeInvoices = () => {
    if (!isAdmin) {
      toast({
        title: "Administrator Access Required",
        description: "Only Administrators are authorized to merge Job Orders.",
        variant: "destructive",
      });
      return;
    }
    setIsMergeJobOrderDialogOpen(true);
  };

  const handleUnmergeJobOrder = async (job: JobOrder) => {
    if (!isAdmin) {
      toast({
        title: "Administrator Access Required",
        description: "Only Administrators are authorized to unmerge Job Orders.",
        variant: "destructive",
      });
      return;
    }
    if (!loggedInUser?.businessId) return;
    try {
      const restored = await executeUnmergeJobOrder(job, loggedInUser.businessId);
      toast({
        title: "Job Order Unmerged",
        description: `Successfully restored ${restored.length} original Job Orders.`,
      });
    } catch (err: any) {
      toast({
        title: "Unmerge Failed",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  const handleUnmergeRequest = async (req: Request) => {
    if (!isAdmin) {
      toast({
        title: "Administrator Access Required",
        description: "Only Administrators are authorized to unmerge Requests.",
        variant: "destructive",
      });
      return;
    }
    if (!loggedInUser?.businessId) return;
    try {
      const restored = await executeUnmergeRequest(req, loggedInUser.businessId);
      toast({
        title: "Request Unmerged",
        description: `Successfully restored ${restored.length} original Requests.`,
      });
    } catch (err: any) {
      toast({
        title: "Unmerge Failed",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  // Modal Open States
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isVerbalExpenseModalOpen, setIsVerbalExpenseModalOpen] = useState(false);
  const [isBossInquiryModalOpen, setIsBossInquiryModalOpen] = useState(false);
  const [isConfirmAlertModalOpen, setIsConfirmAlertModalOpen] = useState(false);
  const [isMoveToModalOpen, setIsMoveToModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isPrintVoucherModalOpen, setIsPrintVoucherModalOpen] = useState(false);
  const [selectedInvoicePrintCurrency, setSelectedInvoicePrintCurrency] = useState<string>("NGN");
  const [selectedVoucherPrintCurrency, setSelectedVoucherPrintCurrency] = useState<string>("NGN");
  const [isVoucherRequestMode, setIsVoucherRequestMode] = useState<boolean>(false);
  const [isVoucherVendorMode, setIsVoucherVendorMode] = useState<boolean>(false);
  const [isVoucherCompanionOpen, setIsVoucherCompanionOpen] = useState<boolean>(false);
  const [voucherHeaderStyle, setVoucherHeaderStyle] = useState<'standard' | 'banner'>('standard');
  const [voucherRequesterSignatory, setVoucherRequesterSignatory] = useState<string>('');
  const [voucherRequesterSignatoryTitle, setVoucherRequesterSignatoryTitle] = useState<string>('');
  const [voucherRequesterSignerName, setVoucherRequesterSignerName] = useState<string>('');
  const [voucherRequesterSignatureUrl, setVoucherRequesterSignatureUrl] = useState<string>('');
  const [voucherAuthorizerSignatory, setVoucherAuthorizerSignatory] = useState<string>('');
  const [voucherAuthorizerSignatoryTitle, setVoucherAuthorizerSignatoryTitle] = useState<string>('');
  const [voucherAuthorizerSignerName, setVoucherAuthorizerSignerName] = useState<string>('');
  const [voucherAuthorizerSignatureUrl, setVoucherAuthorizerSignatureUrl] = useState<string>('');
  const [voucherReceivedBySignatory, setVoucherReceivedBySignatory] = useState<string>('');
  const [voucherReceivedBySignatoryTitle, setVoucherReceivedBySignatoryTitle] = useState<string>('');
  const [voucherReceivedBySignerName, setVoucherReceivedBySignerName] = useState<string>('');
  const [voucherReceivedBySignatureUrl, setVoucherReceivedBySignatureUrl] = useState<string>('');
  const [invoiceSplitPercentage, setInvoiceSplitPercentage] = useState<number>(100);
  const [invoicePoIndex, setInvoicePoIndex] = useState<number>(0);
  const [invoicePoSuffix, setInvoicePoSuffix] = useState<string>('');
  const [invoiceActivePoNumber, setInvoiceActivePoNumber] = useState<string>('');
  const [invoiceWaybillTrancheId, setInvoiceWaybillTrancheId] = useState<string | null>(null);
  const [invoiceWaybillTrancheSuffix, setInvoiceWaybillTrancheSuffix] = useState<string | null>(null);
  const [invoiceActiveWaybillNumber, setInvoiceActiveWaybillNumber] = useState<string | undefined>(undefined);
  const [invoiceActiveWaybillDate, setInvoiceActiveWaybillDate] = useState<string | undefined>(undefined);
  const [invoiceAuthorizedSignatory, setInvoiceAuthorizedSignatory] = useState<string>('');
  const [invoiceAuthorizedSignatoryTitle, setInvoiceAuthorizedSignatoryTitle] = useState<string>('');
  const [invoiceSignerName, setInvoiceSignerName] = useState<string>('');
  const [invoiceSignerSignatureUrl, setInvoiceSignerSignatureUrl] = useState<string>('');
  const [invoiceIncludeCustomerContactPerson, setInvoiceIncludeCustomerContactPerson] = useState<boolean>(false);
  const [invoiceCustomerSignatory, setInvoiceCustomerSignatory] = useState<string>('');
  const [invoiceCustomContactPerson, setInvoiceCustomContactPerson] = useState<string>('');
  const [invoiceShowSortCode, setInvoiceShowSortCode] = useState(false);
  const [invoiceShowSwiftCode, setInvoiceShowSwiftCode] = useState(false);
  const [invoiceShowCorrespondingBank, setInvoiceShowCorrespondingBank] = useState(false);
  const [invoicePaymentTerms, setInvoicePaymentTerms] = useState('');
  const [invoiceHidePaymentStatus, setInvoiceHidePaymentStatus] = useState<boolean>(true);
  const [invoiceHideRentalTotal, setInvoiceHideRentalTotal] = useState<boolean>(false);
  const [invoiceInitiatorName, setInvoiceInitiatorName] = useState<string>('');
  const [invoiceInitiatorEmail, setInvoiceInitiatorEmail] = useState<string>('');
  const [invoiceInitiatorPortfolio, setInvoiceInitiatorPortfolio] = useState<string>('');
  const [voucherSplitPercentage, setVoucherSplitPercentage] = useState<number>(100);

  // Existing Job Order Selection Modal
  const [isSelectExistingJobOrderModalOpen, setIsSelectExistingJobOrderModalOpen] = useState(false);
  const [existingJobOrderSearch, setExistingJobOrderSearch] = useState("");
  const [existingJobOrderStatusFilter, setExistingJobOrderStatusFilter] = useState<"ALL" | "PENDING_IN_PROGRESS" | "COMPLETED">("ALL");
  const [isFacilitatingJobOrder, setIsFacilitatingJobOrder] = useState(false);
  const [selectedExistingJobOrderIds, setSelectedExistingJobOrderIds] = useState<string[]>([]);

  // Existing Request Selection Modal
  const [isSelectExistingRequestModalOpen, setIsSelectExistingRequestModalOpen] = useState(false);
  const [existingRequestSearch, setExistingRequestSearch] = useState("");
  const [existingRequestStatusFilter, setExistingRequestStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "COMPLETED">("ALL");
  const [isFacilitatingRequest, setIsFacilitatingRequest] = useState(false);
  const [selectedExistingRequestIds, setSelectedExistingRequestIds] = useState<string[]>([]);

  const [isBatchFacilitating, setIsBatchFacilitating] = useState(false);

  // Deletion Confirmation Dialogs
  const [invoiceToDelete, setInvoiceToDelete] = useState<JobOrder | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Request | null>(null);
  const [permanentRequestToDelete, setPermanentRequestToDelete] = useState<Request | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Popover States
  const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [jobOrderPopoverOpen, setJobOrderPopoverOpen] = useState(false);

  // Customer Quick Creation
  const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerCompanyCode, setNewCustomerCompanyCode] = useState("");
  const [newCustomerContactPerson, setNewCustomerContactPerson] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [newCustomerDefaultBankAccountIds, setNewCustomerDefaultBankAccountIds] = useState<string[]>([]);
  const [newCustomerAddress, setNewCustomerAddress] = useState("");
  const [invoiceCustomerSearch, setInvoiceCustomerSearch] = useState("");

  // Supplier Quick Creation
  const [isNewSupplierDialogOpen, setIsNewSupplierDialogOpen] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierEmail, setNewSupplierEmail] = useState("");
  const [newSupplierPhone, setNewSupplierPhone] = useState("");
  const [newSupplierAddress, setNewSupplierAddress] = useState("");
  const [expenseVendorSearch, setExpenseVendorSearch] = useState("");

  // Document Uploads for Creation Forms
  const [invoiceDocuments, setInvoiceDocuments] = useState<DocumentReference[]>([]);
  const [isUploadingInvoiceDoc, setIsUploadingInvoiceDoc] = useState(false);
  const invoiceFileInputRef = useRef<HTMLInputElement>(null);

  const [expenseDocuments, setExpenseDocuments] = useState<DocumentReference[]>([]);
  const [isUploadingExpenseDoc, setIsUploadingExpenseDoc] = useState(false);
  const expenseFileInputRef = useRef<HTMLInputElement>(null);

  // Document Upload for existing records (via DocumentUploadDialog)
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadTargetJobOrder, setUploadTargetJobOrder] = useState<JobOrder | null>(null);
  const [uploadTargetRequest, setUploadTargetRequest] = useState<Request | null>(null);

  // Verbal Expense Approval Mode ("ALREADY_APPROVED" vs "PENDING_APPROVAL")
  const [expenseApprovalMode, setExpenseApprovalMode] = useState<"ALREADY_APPROVED" | "PENDING_APPROVAL">("PENDING_APPROVAL");

  // Sharing Hub: Invoice (WhatsApp + Internal Chat + Copy)
  const [isShareInvoiceModalOpen, setIsShareInvoiceModalOpen] = useState(false);
  const [invoiceToShare, setInvoiceToShare] = useState<JobOrder | null>(null);
  const [selectedBossForInvoiceChat, setSelectedBossForInvoiceChat] = useState<string>("");
  const [isSendingInvoiceChat, setIsSendingInvoiceChat] = useState(false);

  // Sharing Hub: Verbal Expense (WhatsApp + Internal Chat + Copy)
  const [isShareExpenseModalOpen, setIsShareExpenseModalOpen] = useState(false);
  const [expenseToShare, setExpenseToShare] = useState<Request | null>(null);
  const [selectedBossForExpenseChat, setSelectedBossForExpenseChat] = useState<string>("");
  const [isSendingExpenseChat, setIsSendingExpenseChat] = useState(false);

  // Phase 1: Admin Approval Modal (Authorizing a pending request)
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [expenseToApprove, setExpenseToApprove] = useState<Request | null>(null);
  const [approvalApproverId, setApprovalApproverId] = useState<string>("");
  const [approvalDirective, setApprovalDirective] = useState<string>("");
  const [isApprovingAdmin, setIsApprovingAdmin] = useState(false);

  // Phase 2: Fund Disbursement Modal (Pricing confirmation & payment)
  const [isDisbursalModalOpen, setIsDisbursalModalOpen] = useState(false);
  const [expenseToDisburse, setExpenseToDisburse] = useState<Request | null>(null);
  const [disbursalAmount, setDisbursalAmount] = useState<number | "">("");
  const [disbursalMethod, setDisbursalMethod] = useState<string>("Bank Transfer");
  const [disbursalDate, setDisbursalDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [disbursalPostToLedger, setDisbursalPostToLedger] = useState<boolean>(true);
  const [disbursalPostToOps, setDisbursalPostToOps] = useState<boolean>(true);
  const [disbursalItems, setDisbursalItems] = useState<RequestItem[]>([]);
  const [disbursalDirectTotal, setDisbursalDirectTotal] = useState<number>(0);
  const [isDisbursing, setIsDisbursing] = useState(false);

  // Confirm Recipient of Funds / Stock Modal States
  const [requisitionToPreview, setRequisitionToPreview] = useState<Request | null>(null);
  const [isConfirmRecipientModalOpen, setIsConfirmRecipientModalOpen] = useState(false);
  const [expenseToConfirmRecipient, setExpenseToConfirmRecipient] = useState<any | null>(null);
  const [recipientUserId, setRecipientUserId] = useState<string>("");
  const [recipientDate, setRecipientDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [recipientChannel, setRecipientChannel] = useState<string>("Bank Transfer");
  const [recipientNote, setRecipientNote] = useState<string>("");
  const [recipientInvoiceFile, setRecipientInvoiceFile] = useState<File | null>(null);
  const [isRecipientCameraOpen, setIsRecipientCameraOpen] = useState(false);
  const recipientFileInputRef = useRef<HTMLInputElement>(null);
  const [isConfirmingRecipient, setIsConfirmingRecipient] = useState(false);

  // Partial / Installment Alert Confirmation Modal States
  const [confirmAlertAmount, setConfirmAlertAmount] = useState<number | "">("");
  const [confirmAlertDate, setConfirmAlertDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [confirmAlertBank, setConfirmAlertBank] = useState<string>("Main Company Account");

  // Editing Records from Accountant Workflow Desk
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  // Selection for operations
  const [selectedJobOrder, setSelectedJobOrder] = useState<JobOrder | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Request | null>(null);
  const [itemToMove, setItemToMove] = useState<{
    id: string;
    type: "INVOICE" | "EXPENSE";
    title: string;
    amount: number;
    date: string;
    raw: JobOrder | Request;
  } | null>(null);

  // =========================================================================
  // PRINT PREVIEW CONFIGURATION (Exact match to job-orders and requests page)
  // =========================================================================
  const [customInvoiceNumber, setCustomInvoiceNumber] = useState<string>("");
  const [selectedTaxIds, setSelectedTaxIds] = useState<Set<string>>(new Set());
  const [selectedBankIds, setSelectedBankIds] = useState<Set<string>>(() =>
    new Set(businessProfile?.bankAccounts?.map((b) => b.id) || [])
  );
  const [selectedItemIdsForInvoice, setSelectedItemIdsForInvoice] = useState<Set<string>>(new Set());
  const [sessionHistoryId, setSessionHistoryId] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);

  useEffect(() => {
    if (businessProfile?.bankAccounts) {
      setSelectedBankIds(new Set(businessProfile.bankAccounts.map((b) => b.id)));
    }
  }, [businessProfile?.bankAccounts]);

  const selectedBankAccounts = useMemo(() => {
    return (businessProfile?.bankAccounts || []).filter((acc) => selectedBankIds.has(acc.id));
  }, [businessProfile?.bankAccounts, selectedBankIds]);

  const selectedTaxesList = useMemo(() => {
    return (taxes || []).filter((tax) => selectedTaxIds.has(tax.id));
  }, [taxes, selectedTaxIds]);

  const selectedInvoiceItems = useMemo(() => {
    if (!selectedJobOrder?.items) return [];
    const baseItems = selectedJobOrder.items.filter((item) => selectedItemIdsForInvoice.has(item.id));
    if (!invoiceWaybillTrancheId) return baseItems;

    const activeWb = (selectedJobOrder.generatedHistory || []).find(h => h.id === invoiceWaybillTrancheId);
    if (!activeWb?.items || activeWb.items.length === 0) return baseItems;

    return baseItems.map(item => {
      const wbItem = activeWb.items!.find(w => w.id === item.id);
      if (wbItem && wbItem.quantity !== undefined && wbItem.quantity !== null && Number(wbItem.quantity) > 0) {
        return {
          ...item,
          quantity: Number(wbItem.quantity),
          price: (wbItem.price !== undefined && wbItem.price !== null && Number(wbItem.price) > 0) ? Number(wbItem.price) : item.price,
        };
      }
      return item;
    });
  }, [selectedJobOrder?.items, selectedJobOrder?.generatedHistory, selectedItemIdsForInvoice, invoiceWaybillTrancheId]);

  // =========================================================================
  // STANDARD NUMBERING GENERATION PATTERNS (From Job Orders & Requests Pages)
  // =========================================================================

  // 1. Job Order & Invoice Number Pattern: ${ourInitials}-${custInitials}-${MM}-${YY}-${SN}
  const generateNewJobNumber = useCallback(
    (targetCustomerName?: string, targetDate?: string, targetCustomerCode?: string) => {
      let resolvedCode = targetCustomerCode;
      if (!resolvedCode && targetCustomerName) {
        const matched = (customers || []).find(
          (c) => c.name?.trim().toLowerCase() === targetCustomerName.trim().toLowerCase()
        );
        resolvedCode = matched?.companyCode || undefined;
      }
      return generateJobOrderNumber({
        businessName: businessProfile?.name || (loggedInUser as any)?.businessName,
        customerName: targetCustomerName,
        customerCode: resolvedCode,
        date: targetDate,
        existingJobOrders: jobOrders,
      });
    },
    [businessProfile?.name, loggedInUser, jobOrders, customers]
  );

  // 2. Requisition / Purchase Number Pattern: PO-${currentYear}-${SN}
  const generateNewPurchaseNumber = useCallback(() => {
    return generatePurchaseOrderNumber({
      date: new Date(),
      existingRequests: requests,
    });
  }, [requests]);

  // =========================================================================
  // FORM STATES: FAST INVOICE (Matching Job Order Form in job-orders/page.tsx)
  // =========================================================================
  const [invoiceCurrency, setInvoiceCurrency] = useState<string>("NGN");
  const [invoiceType, setInvoiceType] = useState<"Order" | "Quote" | "Rental">("Order");
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [invoiceCustomerId, setInvoiceCustomerId] = useState<string>("");
  const [invoiceCustomerName, setInvoiceCustomerName] = useState<string>("");
  const [invoiceCustomerAddress, setInvoiceCustomerAddress] = useState<string>("");
  const [isInvoiceMultiCustomer, setIsInvoiceMultiCustomer] = useState<boolean>(false);
  const [invoiceContactPerson, setInvoiceContactPerson] = useState<string>("");
  const [invoicePoNumber, setInvoicePoNumber] = useState<string>("");
  const [invoicePoNumbers, setInvoicePoNumbers] = useState<ClientPurchaseOrderEntry[]>([
    { id: 'po_0', poNumber: '', suffix: 'A', percentage: null }
  ]);
  const [invoiceDescription, setInvoiceDescription] = useState<string>("");
  const [invoiceGeneralRemark, setInvoiceGeneralRemark] = useState<string>("Completed and delivered to client.");
  const [invoiceDate, setInvoiceDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [invoiceDeadline, setInvoiceDeadline] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split("T")[0];
  });
  const [invoicePaymentStatus, setInvoicePaymentStatus] = useState<PaymentStatus>("Unpaid");
  const [invoicePayments, setInvoicePayments] = useState<Payment[]>([]);
  const [invoiceIsDirectAmount, setInvoiceIsDirectAmount] = useState<boolean>(true);
  const [invoiceFinalCost, setInvoiceFinalCost] = useState<number | "">("");
  const [invoiceItems, setInvoiceItems] = useState<JobOrderItem[]>([]);
  const [isSubmittingInvoice, setIsSubmittingInvoice] = useState(false);

  // Rental Order States
  const [invoiceRentalDays, setInvoiceRentalDays] = useState<number>(1);
  const [invoiceRentalStartDate, setInvoiceRentalStartDate] = useState<string>("");
  const [invoiceRentalEndDate, setInvoiceRentalEndDate] = useState<string>("");
  const [invoiceRentalRatePerDay, setInvoiceRentalRatePerDay] = useState<number>(0);
  const [invoiceRentalCharges, setInvoiceRentalCharges] = useState<RentalCharge[]>([]);

  const calculateRentalDaysFromDates = (start?: string, end?: string): number => {
    if (!start || !end) return 1;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays >= 0 ? diffDays + 1 : 1);
  };

  const handleAddInvoiceRentalCharge = () => {
    setInvoiceRentalCharges((prev) => [
      ...prev,
      { id: uid(), name: "", amount: 0 },
    ]);
  };

  const handleInvoiceRentalChargeChange = (id: string, field: "name" | "amount", value: any) => {
    setInvoiceRentalCharges((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: value } : c))
    );
  };

  const handleRemoveInvoiceRentalCharge = (id: string) => {
    setInvoiceRentalCharges((prev) => prev.filter((c) => c.id !== id));
  };

  const handleUpdateInvoiceItemPrice = (itemId: string, newPrice: number) => {
    setInvoiceItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, price: newPrice } : it))
    );
  };

  const handleUpdateInvoiceItemRentalDays = (itemId: string, newDays: number) => {
    setInvoiceItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, rentalDays: newDays > 0 ? newDays : undefined } : it))
    );
  };

  // Generate / refresh Job Order number
  const handleRefreshJobNumber = () => {
    const nextNum = generateNewJobNumber(invoiceCustomerName, invoiceDate);
    setInvoiceNumber(nextNum);
  };

  const getInvoiceTotal = (): number => {
    const isRental = invoiceType === "Rental";
    const orderRentalDays = invoiceRentalDays && invoiceRentalDays > 0 ? invoiceRentalDays : 1;
    const calculatedEquipmentTotal = isRental
      ? (invoiceItems || []).reduce((acc, item) => {
          const days = item.rentalDays && item.rentalDays > 0 ? item.rentalDays : orderRentalDays;
          return acc + (item.price || 0) * (item.quantity || 1) * days;
        }, 0)
      : (invoiceItems || []).reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
    const rentalChargesTotal = isRental
      ? (invoiceRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
      : 0;
    return invoiceIsDirectAmount
      ? Number(invoiceFinalCost) || 0
      : isRental
      ? calculatedEquipmentTotal + rentalChargesTotal
      : (invoiceItems || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
  };

  const handleInvoicePaymentStatusChange = (newStatus: PaymentStatus) => {
    const total = getInvoiceTotal();
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";
    if (newStatus === "Fully Paid") {
      setInvoicePaymentStatus("Fully Paid");
      setInvoicePayments([
        {
          id: uid(),
          date: new Date().toISOString(),
          amount: total,
          method: defaultMethod,
        },
      ]);
    } else if (newStatus === "Partially Paid") {
      setInvoicePaymentStatus("Partially Paid");
      const existingTotal = invoicePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      if (invoicePayments.length === 0 || existingTotal === 0 || (total > 0 && existingTotal >= total)) {
        setInvoicePayments([
          {
            id: uid(),
            date: new Date().toISOString(),
            amount: 0,
            method: defaultMethod,
          },
        ]);
      }
    } else {
      setInvoicePaymentStatus("Unpaid");
      setInvoicePayments([]);
    }
  };

  // Add Payment to Invoice Form
  const handleAddInvoicePayment = () => {
    const total = getInvoiceTotal();
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";
    const newPayment: Payment = {
      id: uid(),
      amount: 0,
      date: new Date().toISOString(),
      method: defaultMethod,
    };
    const updated = [...invoicePayments, newPayment];
    setInvoicePayments(updated);
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setInvoicePaymentStatus("Fully Paid");
    } else {
      setInvoicePaymentStatus("Partially Paid");
    }
  };

  const handleUpdateInvoicePayment = (id: string, field: keyof Payment, value: any) => {
    const updated = invoicePayments.map((p) => (p.id === id ? { ...p, [field]: value } : p));
    setInvoicePayments(updated);
    const total = getInvoiceTotal();
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setInvoicePaymentStatus("Fully Paid");
    } else if (sum > 0) {
      setInvoicePaymentStatus("Partially Paid");
    } else if (updated.length > 0) {
      setInvoicePaymentStatus("Partially Paid");
    } else {
      setInvoicePaymentStatus("Unpaid");
    }
  };

  const handleRemoveInvoicePayment = (id: string) => {
    const updated = invoicePayments.filter((p) => p.id !== id);
    setInvoicePayments(updated);
    const total = getInvoiceTotal();
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setInvoicePaymentStatus("Fully Paid");
    } else if (sum > 0) {
      setInvoicePaymentStatus("Partially Paid");
    } else if (updated.length > 0) {
      setInvoicePaymentStatus("Partially Paid");
    } else {
      setInvoicePaymentStatus("Unpaid");
    }
  };

  // Fast Invoice Item Dialog States
  const [isInvoiceItemDialogOpen, setIsInvoiceItemDialogOpen] = useState(false);
  const [editingInvoiceItem, setEditingInvoiceItem] = useState<JobOrderItem | null>(null);
  const [isManualInvoiceItem, setIsManualInvoiceItem] = useState(true);
  const [invoiceInventoryPopoverOpen, setInvoiceInventoryPopoverOpen] = useState(false);
  const [invoiceInventorySearch, setInvoiceInventorySearch] = useState("");
  const [isInvoicePosOpen, setIsInvoicePosOpen] = useState(false);
  const [isInvoiceSheetModalOpen, setIsInvoiceSheetModalOpen] = useState(false);
  const [isExpenseSheetModalOpen, setIsExpenseSheetModalOpen] = useState(false);

  const handleOpenInvoiceItemDialog = (item: JobOrderItem | null) => {
    const serialNumber = ((invoiceItems?.length || 0) + 1).toString();
    const isRental = invoiceType === "Rental";
    const newItem: JobOrderItem = item
      ? { ...item }
      : {
          id: uid(),
          serialNumber,
          description: "",
          quantity: 1,
          price: 0,
          rentalDays: isRental ? (invoiceRentalDays || 1) : undefined,
          remark: isRental ? "For Rent" : "Pending",
          inventoryItemId: undefined,
        };
    setEditingInvoiceItem(newItem);
    setIsManualInvoiceItem(!newItem.inventoryItemId);
    setIsInvoiceItemDialogOpen(true);
  };

  const handleSetManualInvoiceItem = (manual: boolean) => {
    setIsManualInvoiceItem(manual);
    if (manual && editingInvoiceItem) {
      setEditingInvoiceItem((prev) =>
        prev
          ? {
              ...prev,
              description: "",
              price: 0,
              inventoryItemId: undefined,
            }
          : null
      );
    }
  };

  const handleInvoiceInventoryItemSelect = (invItem: InventoryItem) => {
    if (editingInvoiceItem) {
      const isRental = invoiceType === "Rental";
      setEditingInvoiceItem({
        ...editingInvoiceItem,
        description: invItem.name,
        price: isRental ? (invoiceRentalRatePerDay || 0) : invItem.price,
        rentalDays: isRental ? (invoiceRentalDays || undefined) : undefined,
        inventoryItemId: invItem.id,
      });
      setInvoiceInventoryPopoverOpen(false);
    }
  };

  const handleSaveInvoiceItem = () => {
    if (!editingInvoiceItem) return;
    if (!editingInvoiceItem.description?.trim()) {
      toast({
        title: "Equipment Description Required",
        description: "Please provide a description or select an inventory item.",
        variant: "destructive",
      });
      return;
    }

    let newItems = [...invoiceItems];
    const existingIndex = newItems.findIndex((i) => i.id === editingInvoiceItem.id);
    if (existingIndex > -1) {
      newItems[existingIndex] = editingInvoiceItem;
    } else {
      newItems.push(editingInvoiceItem);
    }
    setInvoiceItems(prev => [...(prev || []), ...newItems]);
    toast({ title: `Job Item ${existingIndex > -1 ? "Updated" : "Added"}` });
    setIsInvoiceItemDialogOpen(false);
    setEditingInvoiceItem(null);
  };

  const handleSaveInvoiceSheetItems = (sheetItems: SheetItemResult[]) => {
    const isRental = invoiceType === "Rental";
    const newItems: JobOrderItem[] = sheetItems.map((si, idx) => ({
      id: uid(),
      serialNumber: si.sn || String(idx + 1),
      description: si.description,
      quantity: si.quantity || 1,
      price: si.unitPrice || 0,
      rentalDays: isRental ? (invoiceRentalDays || 1) : undefined,
      remark: isRental ? "For Rent" : "Pending",
      inventoryItemId: undefined,
    }));

    setInvoiceItems(newItems);
    setIsInvoiceSheetModalOpen(false);

    toast({
      title: "Sheet Items Applied!",
      description: `Loaded ${newItems.length} line item(s) into invoice/job order.`,
    });
  };

  const handleSaveExpenseSheetItems = (sheetItems: SheetItemResult[]) => {
    const isFromStockItem = expenseRequestAssociation === "FROM_STOCK";
    const mappedItems: RequestItem[] = sheetItems.map((si, idx) => ({
      id: `expense-sheet-item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
      name: si.description,
      quantity: si.quantity || 1,
      price: si.unitPrice || 0,
      inventoryItemId: null,
    }));

    setExpenseItems(mappedItems);
    const newTotalItem = isFromStockItem ? 0 : mappedItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
    setExpenseTotalCost(newTotalItem);
    setIsExpenseSheetModalOpen(false);

    toast({
      title: "Sheet Items Applied!",
      description: `Loaded ${mappedItems.length} line item(s) into Fast Request.`,
    });
  };

  const handleDeleteInvoiceItem = (itemId: string) => {
    setInvoiceItems((prev) => prev.filter((i) => i.id !== itemId));
    toast({ title: "Item Removed", variant: "destructive" });
  };

  const handleConfirmInvoicePosPicks = (picks: SelectedInventoryPick[]) => {
    const existing = invoiceItems || [];
    const baseIndex = existing.length;
    const isRental = invoiceType === "Rental";

    const newItems: JobOrderItem[] = picks.map((p, idx) => ({
      id: uid(),
      serialNumber: String(baseIndex + idx + 1),
      description: p.name,
      quantity: p.quantity,
      price: isRental ? (invoiceRentalRatePerDay || 0) : (p.price || 0),
      rentalDays: isRental ? (invoiceRentalDays || 1) : undefined,
      remark: isRental ? "For Rent" : "Pending",
      inventoryItemId: p.inventoryItemId || null,
    }));

    setInvoiceItems([...existing, ...newItems]);
    setIsInvoicePosOpen(false);
    toast({
      title: "Items Added",
      description: isRental
        ? `Added ${newItems.length} rental item(s). Defaulted rate to ${getCurrencySymbol(invoiceCurrency || currency)}${invoiceRentalRatePerDay || 0}; you can adjust if needed.`
        : `Added ${newItems.length} item(s) from inventory catalog.`,
    });
  };

  // Open Fast Invoice Modal (Create New)
  const handleOpenInvoiceModal = () => {
    setEditingInvoiceId(null);
    const today = new Date().toISOString().split("T")[0];
    const initialNo = generateNewJobNumber("", today);
    setInvoiceType("Order");
    setInvoiceCurrency(currency || "NGN");
    setInvoiceNumber(initialNo);
    setInvoiceCustomerId("");
    setInvoiceCustomerName("");
    setInvoiceCustomerAddress("");
    setInvoiceContactPerson("");
    setInvoicePoNumber("");
    setInvoicePoNumbers([{ id: 'po_0', poNumber: '', suffix: 'A', percentage: null }]);
    setInvoiceCustomerSearch("");
    setInvoiceDescription("Completed Workshop Job / Delivered Service");
    setInvoiceGeneralRemark("Completed and delivered to client.");
    setInvoiceDate(today);
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setInvoiceDeadline(d.toISOString().split("T")[0]);
    setInvoicePaymentStatus("Unpaid");
    setInvoicePayments([]);
    setInvoiceIsDirectAmount(true);
    setInvoiceFinalCost("");
    setInvoiceItems([]);
    setInvoiceDocuments([]);
    setInvoiceRentalDays(1);
    setInvoiceRentalStartDate(today);
    setInvoiceRentalEndDate(today);
    setInvoiceRentalRatePerDay(0);
    setInvoiceRentalCharges([]);
    setIsInvoiceMultiCustomer(false);
    setIsInvoiceModalOpen(true);
  };

  // Open Fast Invoice Modal in Edit Mode
  const handleEditInvoice = (inv: JobOrder) => {
    setEditingInvoiceId(inv.id);
    setInvoiceType(inv.type || "Order");
    setInvoiceCurrency(inv.currency || currency || "NGN");
    setInvoiceNumber(inv.jobOrderNumber || "");
    setInvoiceCustomerId(inv.customerId || "");
    setInvoiceCustomerName(inv.customerName || "");
    setInvoiceCustomerAddress(inv.customerAddress || "");
    setIsInvoiceMultiCustomer(!!(inv.customerId?.includes(',') || inv.customerName?.includes(',')));
    setInvoiceContactPerson(inv.contactPerson || "");
    setInvoicePoNumber(inv.poNumber || "");
    const rawPos = getJobOrderPOs(inv);
    setInvoicePoNumbers(rawPos.length > 0 ? rawPos : [{ id: 'po_0', poNumber: '', suffix: 'A', percentage: null }]);
    setInvoiceCustomerSearch(inv.customerName || "");
    setInvoiceDescription((inv as any).description || inv.generalRemark || "Completed Workshop Job / Delivered Service");
    setInvoiceGeneralRemark(inv.generalRemark || "Completed and delivered to client.");
    setInvoiceDate(inv.date ? inv.date.split("T")[0] : new Date().toISOString().split("T")[0]);
    setInvoiceDeadline(inv.deadline ? inv.deadline.split("T")[0] : "");
    setInvoicePaymentStatus(inv.paymentStatus || "Unpaid");
    setInvoicePayments(inv.payments || []);
    const hasItems = (inv.items || []).length > 0;
    const isDirect = !hasItems || (inv.finalCost !== undefined && inv.finalCost > 0 && inv.items?.length === 0);
    setInvoiceIsDirectAmount(isDirect);
    setInvoiceFinalCost(inv.finalCost || "");
    setInvoiceItems(inv.items || []);
    setInvoiceDocuments(inv.requestDocuments || (inv as any).jobOrderDocuments || []);
    setInvoiceRentalDays(inv.rentalDays || 1);
    setInvoiceRentalStartDate(inv.rentalStartDate ? inv.rentalStartDate.split("T")[0] : "");
    setInvoiceRentalEndDate(inv.rentalEndDate ? inv.rentalEndDate.split("T")[0] : "");
    setInvoiceRentalRatePerDay(inv.rentalRatePerDay || (inv.items && inv.items[0]?.price) || 0);
    setInvoiceRentalCharges(inv.rentalCharges || []);
    setIsInvoiceModalOpen(true);
  };

  const handleSelectInvoiceCustomer = (customerId: string) => {
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;

    if (isInvoiceMultiCustomer) {
      const currentIds = (invoiceCustomerId?.split(',') || []).map((s) => s.trim()).filter(Boolean);
      const currentNames = (invoiceCustomerName?.split(',') || []).map((s) => s.trim()).filter(Boolean);

      const isAlreadySelected = currentIds.includes(customer.id) || currentNames.some((n) => n.toLowerCase() === customer.name.toLowerCase());

      const newIds = isAlreadySelected
        ? currentIds.filter((id) => id !== customer.id)
        : [...currentIds, customer.id];

      const newNames = isAlreadySelected
        ? currentNames.filter((name) => name.toLowerCase() !== customer.name.toLowerCase())
        : [...currentNames, customer.name];

      const updatedCustomerName = newNames.join(', ');
      setInvoiceCustomerId(newIds.join(','));
      setInvoiceCustomerName(updatedCustomerName);
      if (!isAlreadySelected && !invoiceCustomerAddress && customer.address) {
        setInvoiceCustomerAddress(customer.address);
      }
      if (!editingInvoiceId && updatedCustomerName) {
        setInvoiceNumber(generateNewJobNumber(updatedCustomerName, invoiceDate, customer.companyCode || undefined));
      }
    } else {
      setInvoiceCustomerId(customer.id);
      setInvoiceCustomerName(customer.name);
      setInvoiceCustomerAddress(customer.address || "");
      if (customer.contactPerson) {
        setInvoiceContactPerson(customer.contactPerson);
      }
      if (!editingInvoiceId) {
        setInvoiceNumber(generateNewJobNumber(customer.name, invoiceDate, customer.companyCode || undefined));
      }
      setCustomerPopoverOpen(false);
    }
  };

  const handleRemoveInvoiceCustomerByName = (nameToRemove: string) => {
    const currentNames = (invoiceCustomerName?.split(',') || []).map((s) => s.trim()).filter(Boolean);
    const remainingNames = currentNames.filter((n) => n.toLowerCase() !== nameToRemove.toLowerCase());

    const matchedCustomer = customers.find((c) => c.name.toLowerCase() === nameToRemove.toLowerCase());
    const currentIds = (invoiceCustomerId?.split(',') || []).map((s) => s.trim()).filter(Boolean);
    const remainingIds = matchedCustomer ? currentIds.filter((id) => id !== matchedCustomer.id) : currentIds;

    setInvoiceCustomerId(remainingIds.join(','));
    setInvoiceCustomerName(remainingNames.join(', '));
  };

  // =========================================================================
  // FORM STATES: VERBAL EXPENSE (Matching Requisition Form in requests/page.tsx)
  // =========================================================================
  const [expenseCurrency, setExpenseCurrency] = useState<string>("NGN");
  const [expensePurchaseNumber, setExpensePurchaseNumber] = useState<string>("");

  const activeInvoiceSymbol = useMemo(() => getCurrencySymbol(invoiceCurrency || currency), [invoiceCurrency, currency]);
  const activeExpenseSymbol = useMemo(() => getCurrencySymbol(expenseCurrency || currency), [expenseCurrency, currency]);

  const invoicePrintConversion = useMemo(() => {
    const origCurrency = selectedJobOrder?.currency || currency || "NGN";
    const targetCurrency = selectedInvoicePrintCurrency || origCurrency;

    if (origCurrency === targetCurrency) {
      return {
        rate: 1,
        targetCurrency,
        origCurrency,
        isConverted: false,
      };
    }

    // 1. If this Job Order previously had a Quotation with a locked conversion rate for this target currency:
    const historyQuotes = (selectedJobOrder?.generatedHistory || [])
      .slice()
      .reverse()
      .filter((h) => h.type === "Quote");
    const matchingQuote = historyQuotes.find(
      (q) => (q.displayCurrency || selectedJobOrder?.currency) === targetCurrency && q.conversionRate
    );
    if (matchingQuote?.conversionRate) {
      return {
        rate: matchingQuote.conversionRate,
        targetCurrency,
        origCurrency,
        isConverted: true,
        isLockedFromQuote: true,
      };
    }

    // 2. If converting to the business base currency and the job order has an agreed snapshot rate:
    if (targetCurrency === currency && selectedJobOrder?.exchangeRate && selectedJobOrder.exchangeRate > 0) {
      return {
        rate: selectedJobOrder.exchangeRate,
        targetCurrency,
        origCurrency,
        isConverted: true,
      };
    }

    const conv = convertCurrency(1, origCurrency, targetCurrency, exchangeRates, currency);
    return {
      rate: conv.rate,
      targetCurrency,
      origCurrency,
      isConverted: origCurrency !== targetCurrency,
    };
  }, [selectedJobOrder?.currency, selectedJobOrder?.exchangeRate, selectedJobOrder?.generatedHistory, currency, selectedInvoicePrintCurrency, exchangeRates]);

  const voucherPrintConversion = useMemo(() => {
    const origCurrency = selectedExpense?.currency || currency || "NGN";
    const targetCurrency = selectedVoucherPrintCurrency || origCurrency;

    if (origCurrency === targetCurrency) {
      return {
        rate: 1,
        targetCurrency,
        origCurrency,
        isConverted: false,
      };
    }

    // If converting to base currency and the requisition/expense has a snapshot exchange rate:
    if (targetCurrency === currency && selectedExpense?.exchangeRate && selectedExpense.exchangeRate > 0) {
      return {
        rate: selectedExpense.exchangeRate,
        targetCurrency,
        origCurrency,
        isConverted: true,
      };
    }

    const conv = convertCurrency(1, origCurrency, targetCurrency, exchangeRates, currency);
    return {
      rate: conv.rate,
      targetCurrency,
      origCurrency,
      isConverted: origCurrency !== targetCurrency,
    };
  }, [selectedExpense?.currency, selectedExpense?.exchangeRate, currency, selectedVoucherPrintCurrency, exchangeRates]);
  const [expenseRequestAssociation, setExpenseRequestAssociation] = useState<string>("GENERAL_EXPENSE");
  const [expenseJobOrderId, setExpenseJobOrderId] = useState<string>("");
  const [expenseVendorId, setExpenseVendorId] = useState<string>("");
  const [expenseVendorName, setExpenseVendorName] = useState<string>("");
  const [expenseVendorAddress, setExpenseVendorAddress] = useState<string>("");
  const [expenseApprovedById, setExpenseApprovedById] = useState<string>("");
  const [expenseAssignToId, setExpenseAssignToId] = useState<string>("");
  const [expenseRequestingForId, setExpenseRequestingForId] = useState<string>("");
  const [expenseCategoryId, setExpenseCategoryId] = useState<string>("");
  const [expenseDescription, setExpenseDescription] = useState<string>("");
  const [expenseDate, setExpenseDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [expensePaymentMethod, setExpensePaymentMethod] = useState<string>("Bank Transfer");
  const [expenseIsDirectAmount, setExpenseIsDirectAmount] = useState<boolean>(true);
  const [expenseTotalCost, setExpenseTotalCost] = useState<number | "">("");
  const [expenseItems, setExpenseItems] = useState<RequestItem[]>([]);
  const [expensePaymentStatus, setExpensePaymentStatus] = useState<PaymentStatus>("Unpaid");
  const [expensePayments, setExpensePayments] = useState<Payment[]>([]);
  const [expensePostToLedger, setExpensePostToLedger] = useState<boolean>(true);
  const [expensePostToOpsAccount, setExpensePostToOpsAccount] = useState<boolean>(true);
  const [isSubmittingExpense, setIsSubmittingExpense] = useState(false);
  const [isInventoryPosOpen, setIsInventoryPosOpen] = useState(false);

  // Generate / refresh Purchase number
  const handleRefreshPurchaseNumber = () => {
    setExpensePurchaseNumber(generateNewPurchaseNumber());
  };

  // Verbal Expense Item Dialog States
  const [isExpenseItemDialogOpen, setIsExpenseItemDialogOpen] = useState(false);
  const [editingExpenseItem, setEditingExpenseItem] = useState<RequestItem | null>(null);
  const [isManualExpenseItem, setIsManualExpenseItem] = useState(true);
  const [expenseInventoryPopoverOpen, setExpenseInventoryPopoverOpen] = useState(false);
  const [expenseInventorySearch, setExpenseInventorySearch] = useState("");
  const [expenseItemTotalPrice, setExpenseItemTotalPrice] = useState<number>(0);

  const handleOpenExpenseItemDialog = (item: RequestItem | null) => {
    const newItem: RequestItem = item
      ? { ...item }
      : {
          id: uid(),
          name: "",
          quantity: 1,
          price: 0,
          inventoryItemId: null,
        };
    setEditingExpenseItem(newItem);
    setExpenseItemTotalPrice((newItem.price || 0) * (newItem.quantity || 1));
    setIsManualExpenseItem(!newItem.inventoryItemId);
    setIsExpenseItemDialogOpen(true);
  };

  const handleSetManualExpenseItem = (manual: boolean) => {
    setIsManualExpenseItem(manual);
    if (manual && editingExpenseItem) {
      setEditingExpenseItem((prev) =>
        prev
          ? {
              ...prev,
              name: "",
              price: 0,
              inventoryItemId: null,
            }
          : null
      );
      setExpenseItemTotalPrice(0);
    }
  };

  const handleExpenseInventoryItemSelect = (itemId: string) => {
    const inv = (inventory || []).find((i) => i.id === itemId);
    if (inv && editingExpenseItem) {
      const updated = {
        ...editingExpenseItem,
        name: inv.name,
        price: inv.price,
        inventoryItemId: inv.id,
      };
      setEditingExpenseItem(updated);
      setExpenseItemTotalPrice(inv.price * (updated.quantity || 1));
      setExpenseInventoryPopoverOpen(false);
    }
  };

  const handleExpenseUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPrice = parseFloat(e.target.value) || 0;
    if (editingExpenseItem) {
      setEditingExpenseItem((prev) => (prev ? { ...prev, price: newPrice } : null));
      setExpenseItemTotalPrice(newPrice * (editingExpenseItem.quantity || 1));
    }
  };

  const handleExpenseQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQty = parseInt(e.target.value, 10) || 0;
    if (editingExpenseItem) {
      setEditingExpenseItem((prev) => (prev ? { ...prev, quantity: newQty } : null));
      setExpenseItemTotalPrice(newQty * (editingExpenseItem.price || 0));
    }
  };

  const handleExpenseTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTotal = parseFloat(e.target.value) || 0;
    setExpenseItemTotalPrice(newTotal);
    if (editingExpenseItem?.quantity && editingExpenseItem.quantity > 0) {
      const newPrice = newTotal / editingExpenseItem.quantity;
      setEditingExpenseItem((prev) => (prev ? { ...prev, price: parseFloat(newPrice.toFixed(2)) } : null));
    }
  };

  const handleSaveExpenseItem = () => {
    if (!editingExpenseItem) return;
    if (!editingExpenseItem.name?.trim()) {
      toast({
        title: "Item Name Required",
        description: "Please provide a name or select an item from inventory.",
        variant: "destructive",
      });
      return;
    }

    let updatedItems = [...expenseItems];
    const existingIndex = updatedItems.findIndex((i) => i.id === editingExpenseItem.id);
    if (existingIndex > -1) {
      updatedItems[existingIndex] = editingExpenseItem;
    } else {
      updatedItems.push(editingExpenseItem);
    }
    setExpenseItems(updatedItems);
    const isFromStockItem = expenseRequestAssociation === "FROM_STOCK";
    const newTotalItem = isFromStockItem ? 0 : updatedItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
    setExpenseTotalCost(newTotalItem);
    setIsExpenseItemDialogOpen(false);
    setEditingExpenseItem(null);
  };

  const handleDeleteExpenseItem = (itemId: string) => {
    setExpenseItems((prev) => {
      const updated = prev.filter((i) => i.id !== itemId);
      const isFromStockItem = expenseRequestAssociation === "FROM_STOCK";
      const newTotalItem = isFromStockItem ? 0 : updated.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
      setExpenseTotalCost(newTotalItem);
      return updated;
    });
    toast({ title: "Item Removed", variant: "destructive" });
  };

  const handleConfirmPosPicks = (picks: SelectedInventoryPick[]) => {
    const isFromStock = expenseRequestAssociation === "FROM_STOCK";
    const existing = expenseItems || [];
    const newItems: RequestItem[] = picks.map((p) => ({
      id: uid(),
      name: p.name,
      quantity: p.quantity,
      price: isFromStock ? 0 : (p.price || 0),
      inventoryItemId: p.inventoryItemId,
    }));

    const merged = [...existing];
    newItems.forEach((newItem) => {
      const idx = merged.findIndex(
        (m) => m.inventoryItemId && m.inventoryItemId === newItem.inventoryItemId
      );
      if (idx > -1) {
        merged[idx] = {
          ...merged[idx],
          quantity: (merged[idx].quantity || 1) + newItem.quantity,
          price: isFromStock ? 0 : (newItem.price || merged[idx].price || 0),
        };
      } else {
        merged.push(newItem);
      }
    });

    setExpenseItems(merged);
    const newTotal = isFromStock ? 0 : merged.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
    setExpenseTotalCost(newTotal);
    setIsInventoryPosOpen(false);
    toast({
      title: isFromStock ? "Items Picked from Stock" : "Restock Items Selected",
      description: `Added ${picks.length} inventory item(s) to request.`,
    });
  };

  // Payment History Handlers for Requisition Form
  const getExpenseTotal = (): number => {
    return expenseIsDirectAmount
      ? Number(expenseTotalCost) || 0
      : (expenseItems || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
  };

  const handleExpensePaymentStatusChange = (newStatus: PaymentStatus) => {
    const total = getExpenseTotal();
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";
    if (newStatus === "Fully Paid") {
      setExpensePaymentStatus("Fully Paid");
      setExpensePayments([
        {
          id: uid(),
          date: new Date().toISOString(),
          amount: total,
          method: defaultMethod,
        },
      ]);
    } else if (newStatus === "Partially Paid") {
      setExpensePaymentStatus("Partially Paid");
      const existingTotal = expensePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      if (expensePayments.length === 0 || existingTotal === 0 || (total > 0 && existingTotal >= total)) {
        setExpensePayments([
          {
            id: uid(),
            date: new Date().toISOString(),
            amount: 0,
            method: defaultMethod,
          },
        ]);
      }
    } else {
      setExpensePaymentStatus("Unpaid");
      setExpensePayments([]);
    }
  };

  const handleAddExpensePayment = () => {
    const total = getExpenseTotal();
    const defaultMethod = paymentTypes[0]?.name || "Bank Transfer";
    const newPayment: Payment = {
      id: uid(),
      amount: 0,
      date: new Date().toISOString(),
      method: defaultMethod,
    };
    const updated = [...expensePayments, newPayment];
    setExpensePayments(updated);
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setExpensePaymentStatus("Fully Paid");
    } else {
      setExpensePaymentStatus("Partially Paid");
    }
  };

  const handleUpdateExpensePayment = (id: string, field: keyof Payment, val: any) => {
    const updated = expensePayments.map((p) => (p.id === id ? { ...p, [field]: val } : p));
    setExpensePayments(updated);
    const total = getExpenseTotal();
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setExpensePaymentStatus("Fully Paid");
    } else if (sum > 0) {
      setExpensePaymentStatus("Partially Paid");
    } else if (updated.length > 0) {
      setExpensePaymentStatus("Partially Paid");
    } else {
      setExpensePaymentStatus("Unpaid");
    }
  };

  const handleRemoveExpensePayment = (id: string) => {
    const updated = expensePayments.filter((p) => p.id !== id);
    setExpensePayments(updated);
    const total = getExpenseTotal();
    const sum = updated.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    if (total > 0 && sum >= total) {
      setExpensePaymentStatus("Fully Paid");
    } else if (sum > 0) {
      setExpensePaymentStatus("Partially Paid");
    } else if (updated.length > 0) {
      setExpensePaymentStatus("Partially Paid");
    } else {
      setExpensePaymentStatus("Unpaid");
    }
  };

  // Open Verbal Expense Modal (Create New)
  const handleOpenVerbalExpenseModal = () => {
    setEditingExpenseId(null);
    setExpenseCurrency(currency || "NGN");
    setExpensePurchaseNumber(generateNewPurchaseNumber());
    setExpenseRequestAssociation("GENERAL_EXPENSE");
    setExpenseJobOrderId("");
    setExpenseVendorId("");
    setExpenseVendorName("");
    setExpenseVendorAddress("");
    setExpenseVendorSearch("");
    const managerUser = users.find(
      (u) =>
        u.department?.toLowerCase().includes("manage") ||
        u.department?.toLowerCase().includes("admin") ||
        u.name.toLowerCase().includes("boss")
    );
    setExpenseApprovedById("");
    setExpenseAssignToId("");
    setExpenseRequestingForId(loggedInUser?.id || "");
    setExpenseCategoryId("");
    setExpenseDescription("");
    setExpenseDate(new Date().toISOString().split("T")[0]);
    setExpensePaymentMethod("Bank Transfer");
    setExpenseIsDirectAmount(true);
    setExpenseTotalCost("");
    setExpenseItems([]);
    setExpensePostToLedger(true);
    setExpensePostToOpsAccount(true);
    setExpenseApprovalMode("PENDING_APPROVAL");
    setExpensePaymentStatus("Unpaid");
    setExpensePayments([]);
    setExpenseDocuments([]);
    setIsVerbalExpenseModalOpen(true);
  };

  // Open Fast Request Modal in Edit Mode
  const handleEditExpense = (exp: Request) => {
    setEditingExpenseId(exp.id);
    setExpenseCurrency(exp.currency || currency || "NGN");
    setExpensePurchaseNumber(exp.purchaseOrderNumber || "");

    const isNonCurrentAsset =
      exp.requestAssociation === "NON_CURRENT_ASSET" ||
      exp.expenditureType === "CAPEX" ||
      exp.expenseCategoryId === "MANUAL_ASSET" ||
      exp.expenseCategoryName?.toLowerCase().includes("non-current asset");
    const reqAssoc = isNonCurrentAsset
      ? "NON_CURRENT_ASSET"
      : exp.requestAssociation ||
        (exp.jobOrderId === "FROM_STOCK" || exp.isStockRequisition
          ? "FROM_STOCK"
          : exp.jobOrderId === "FOR_STOCK" || exp.isPurchaseForStock
          ? "FOR_STOCK"
          : "GENERAL_EXPENSE");
    const realJobId =
      reqAssoc !== "NON_CURRENT_ASSET" &&
      reqAssoc !== "FOR_STOCK" &&
      exp.jobOrderId &&
      exp.jobOrderId !== "FROM_STOCK" &&
      exp.jobOrderId !== "FOR_STOCK" &&
      exp.jobOrderId !== "NON_CURRENT_ASSET" &&
      exp.jobOrderId !== "GENERAL_EXPENSE"
        ? exp.jobOrderId
        : "";

    setExpenseRequestAssociation(reqAssoc);
    setExpenseJobOrderId(realJobId);
    setExpenseVendorId(exp.vendorId || "");
    setExpenseVendorName(exp.vendorName || "");
    setExpenseVendorAddress(exp.vendorAddress || "");
    setExpenseVendorSearch(exp.vendorName || "");
    setExpenseApprovedById(exp.approvedById || "");
    setExpenseAssignToId(exp.assignedToIds?.[0] || "");
    setExpenseRequestingForId(exp.requestedById || "");
    setExpenseCategoryId(exp.expenseCategoryId || "");
    setExpenseDescription(
      exp.description
        ?.replace(/\[PENDING VERBAL APPROVAL\]/gi, "")
        ?.replace(/\[FAST REQUEST FULFILLED\]/gi, "")
        ?.trim() || ""
    );
    setExpenseDate(exp.date ? exp.date.split("T")[0] : new Date().toISOString().split("T")[0]);
    setExpensePaymentMethod(exp.payments?.[0]?.method || "Bank Transfer");
    const hasItems = (exp.items || []).length > 0 && !(exp.items?.length === 1 && exp.items[0]?.name === exp.description);
    setExpenseIsDirectAmount(!hasItems);
    setExpenseTotalCost(exp.totalCost || "");
    setExpenseItems(exp.items || []);
    setExpensePostToLedger(false);
    setExpensePostToOpsAccount(false);
    setExpenseApprovalMode(exp.status === "Pending" ? "PENDING_APPROVAL" : "ALREADY_APPROVED");
    setExpensePaymentStatus(exp.paymentStatus || "Fully Paid");
    setExpensePayments(exp.payments || []);
    setExpenseDocuments(exp.requestDocuments || []);
    setIsVerbalExpenseModalOpen(true);
  };

  // Manager Users for approvals and internal chat messaging
  const managerUsers = useMemo(() => {
    const managers = (users || []).filter(
      (u) =>
        u.department?.toLowerCase().includes("owner") ||
        u.department?.toLowerCase().includes("admin") ||
        u.department?.toLowerCase().includes("manage") ||
        u.name.toLowerCase().includes("boss")
    );
    return managers.length > 0 ? managers : (users || []);
  }, [users]);

  // Customer quick creation handler
  const handleSaveNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) {
      toast({ title: "Name Required", description: "Customer name cannot be empty.", variant: "destructive" });
      return;
    }
    try {
      const custId = `cust_${Date.now()}`;
      const cleanedCode = newCustomerCompanyCode.trim().toUpperCase() || null;
      await addCustomer({
        name: newCustomerName.trim(),
        email: newCustomerEmail.trim() || null,
        phone: newCustomerPhone.trim() || null,
        address: newCustomerAddress.trim() || null,
        contactPerson: newCustomerContactPerson.trim() || null,
        companyCode: cleanedCode,
        defaultBankAccountId: newCustomerDefaultBankAccountIds[0] || null,
        defaultBankAccountIds: newCustomerDefaultBankAccountIds.length > 0 ? newCustomerDefaultBankAccountIds : null,
      });
      setInvoiceCustomerId(custId);
      setInvoiceCustomerName(newCustomerName.trim());
      setInvoiceCustomerAddress(newCustomerAddress.trim());
      if (newCustomerContactPerson.trim()) {
        setInvoiceContactPerson(newCustomerContactPerson.trim());
      }
      const updatedJobNum = generateNewJobNumber(newCustomerName.trim(), invoiceDate, cleanedCode || undefined);
      setInvoiceNumber(updatedJobNum);
      setIsNewCustomerDialogOpen(false);
      setCustomerPopoverOpen(false);
      setNewCustomerName("");
      setNewCustomerCompanyCode("");
      setNewCustomerContactPerson("");
      setNewCustomerEmail("");
      setNewCustomerPhone("");
      setNewCustomerDefaultBankAccountIds([]);
      setNewCustomerAddress("");
      toast({ title: "Customer Created", description: `"${newCustomerName}" was added and selected.` });
    } catch (err: any) {
      toast({ title: "Failed to Create Customer", description: err.message, variant: "destructive" });
    }
  };

  // Supplier quick creation handler
  const handleSaveNewSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplierName.trim()) {
      toast({ title: "Name Required", description: "Supplier name cannot be empty.", variant: "destructive" });
      return;
    }
    try {
      const suppId = `supp_${Date.now()}`;
      await addSupplier({
        name: newSupplierName.trim(),
        email: newSupplierEmail.trim() || null,
        phone: newSupplierPhone.trim() || null,
        address: newSupplierAddress.trim() || null,
      });
      setExpenseVendorId(suppId);
      setExpenseVendorName(newSupplierName.trim());
      setExpenseVendorAddress(newSupplierAddress.trim());
      setIsNewSupplierDialogOpen(false);
      setVendorPopoverOpen(false);
      setNewSupplierName("");
      setNewSupplierEmail("");
      setNewSupplierPhone("");
      setNewSupplierAddress("");
      toast({ title: "Supplier Created", description: `"${newSupplierName}" was added and selected.` });
    } catch (err: any) {
      toast({ title: "Failed to Create Supplier", description: err.message, variant: "destructive" });
    }
  };

  // File uploads for Fast Invoice creation form
  const handleInvoiceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !loggedInUser?.businessId) return;
    setIsUploadingInvoiceDoc(true);
    try {
      const uploaded: DocumentReference[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const folder = "job_order_documents";
        await uploadFile(loggedInUser.businessId, folder, file, () => {});
        uploaded.push({ path: `${folder}/${file.name}`, isPrivate: false });
      }
      setInvoiceDocuments((prev) => [...prev, ...uploaded]);
      toast({ title: "Document(s) Attached", description: `${files.length} file(s) attached to this invoice.` });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingInvoiceDoc(false);
      if (e.target) e.target.value = "";
    }
  };

  // File uploads for Verbal Expense creation form
  const handleExpenseFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !loggedInUser?.businessId) return;
    setIsUploadingExpenseDoc(true);
    try {
      const uploaded: DocumentReference[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const folder = "request_documents";
        await uploadFile(loggedInUser.businessId, folder, file, () => {});
        uploaded.push({ path: `${folder}/${file.name}`, isPrivate: false });
      }
      setExpenseDocuments((prev) => [...prev, ...uploaded]);
      toast({ title: "Receipt(s) Attached", description: `${files.length} receipt/voucher file(s) attached.` });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingExpenseDoc(false);
      if (e.target) e.target.value = "";
    }
  };

  // Document upload modal for existing records
  const handleOpenUploadJobDoc = (inv: JobOrder) => {
    setUploadTargetJobOrder(inv);
    setUploadTargetRequest(null);
    setIsUploadDialogOpen(true);
  };

  const handleOpenUploadExpenseDoc = (exp: Request) => {
    setUploadTargetRequest(exp);
    setUploadTargetJobOrder(null);
    setIsUploadDialogOpen(true);
  };

  const handleUploadComplete = async (uploadedPaths: DocumentReference[]) => {
    if (uploadTargetJobOrder) {
      const updatedDocs = [...(uploadTargetJobOrder.requestDocuments || []), ...uploadedPaths];
      await updateJobOrder(uploadTargetJobOrder.id, { requestDocuments: updatedDocs });
      toast({ title: "Upload Successful", description: "Documents attached to Invoice & Job Order." });
      setUploadTargetJobOrder(null);
    } else if (uploadTargetRequest) {
      const updatedDocs = [...(uploadTargetRequest.requestDocuments || []), ...uploadedPaths];
      await updateRequest(uploadTargetRequest.id, { requestDocuments: updatedDocs });
      toast({ title: "Upload Successful", description: "Documents attached to Requisition Voucher." });
      setUploadTargetRequest(null);
    }
    setIsUploadDialogOpen(false);
  };

  // Internal Chat Messaging (Writes to Firestore collection 'chatMessages')
  const handleSendInternalChatMessage = async (receiverId: string, content: string) => {
    if (!loggedInUser || !receiverId || !content.trim()) return;
    try {
      await addDoc(collection(db, "chatMessages"), {
        senderId: loggedInUser.id,
        receiverId: receiverId,
        content: content,
        timestamp: new Date().toISOString(),
        isRead: false,
        businessId: loggedInUser.businessId,
        attachments: [],
      });
      const recipient = users.find((u) => u.id === receiverId)?.name || "Manager";
      toast({
        title: "Sent via Internal Chat!",
        description: `Delivered directly to ${recipient}'s inbox in this application.`,
      });
    } catch (err: any) {
      console.error("Internal chat error:", err);
      toast({
        title: "Chat Send Failed",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  // Open Sharing Hub for Invoices
  const handleOpenShareInvoice = (inv: JobOrder) => {
    setInvoiceToShare(inv);
    setSelectedJobOrder(inv);
    setSelectedBossForInvoiceChat(managerUsers[0]?.id || "");
    setIsShareInvoiceModalOpen(true);
  };

  // Open Sharing Hub for Verbal Expenses
  const handleOpenShareExpense = (exp: Request) => {
    setExpenseToShare(exp);
    setSelectedExpense(exp);
    setSelectedBossForExpenseChat(managerUsers[0]?.id || "");
    setIsShareExpenseModalOpen(true);
  };

  // Open Confirm Recipient Modal
  const handleOpenConfirmRecipient = (exp: any) => {
    setExpenseToConfirmRecipient(exp);
    let defaultRecipientId = exp.requestedById || "";
    if (!defaultRecipientId && exp.requesterName) {
      const found = users.find((u) => u.name?.toLowerCase() === exp.requesterName?.toLowerCase());
      if (found) defaultRecipientId = found.id;
    }
    setRecipientUserId(defaultRecipientId || (users[0]?.id || ""));
    setRecipientDate(new Date().toISOString().split("T")[0]);
    setRecipientChannel(exp.payments?.[0]?.method || (exp.requestAssociation === "FROM_STOCK" ? "Physical Store Issuance" : "Bank Transfer"));
    setRecipientNote("");
    setRecipientInvoiceFile(null);
    setIsConfirmRecipientModalOpen(true);
  };

  // Execute Save Confirm Recipient (Phase 3)
  const handleSaveConfirmRecipient = async () => {
    if (!expenseToConfirmRecipient || !recipientUserId) {
      toast({ title: "Recipient Required", description: "Please select who received the funds.", variant: "destructive" });
      return;
    }

    const isForStock =
      expenseToConfirmRecipient.requestAssociation === "FOR_STOCK" ||
      expenseToConfirmRecipient.jobOrderId === "FOR_STOCK" ||
      Boolean(expenseToConfirmRecipient.isPurchaseForStock);

    setIsConfirmingRecipient(true);
    try {
      const recipientUser = users.find((u) => u.id === recipientUserId);
      const recipientName = recipientUser ? recipientUser.name : "Staff Member";

      // Handle upload of receipt / invoice if selected
      let invoicePathToSave = expenseToConfirmRecipient.invoicePath;
      let updatedDocs = expenseToConfirmRecipient.requestDocuments || [];

      if (recipientInvoiceFile && loggedInUser?.businessId) {
        try {
          const folder = `receipts/${expenseToConfirmRecipient.id}`;
          await uploadFile(loggedInUser.businessId, folder, recipientInvoiceFile, () => {});
          const filePath = `${folder}/${recipientInvoiceFile.name}`;
          invoicePathToSave = filePath;
          updatedDocs = [...updatedDocs, { path: filePath, isPrivate: false }];
        } catch (uploadErr) {
          console.warn("Could not upload receipt file:", uploadErr);
        }
      }

      if (isForStock) {
        // For Stock: Buyer confirms funds received & restocking goods purchased
        // Retains status: "Approved" with isPurchased: true so it enters Stock In & Stock Out under Approved Awaiting Intake!
        await updateRequest(expenseToConfirmRecipient.id, sanitizeFirestoreData({
          receivedById: recipientUserId,
          receivedByName: recipientName,
          receivedDate: new Date(recipientDate).toISOString(),
          receiptNote: recipientNote || undefined,
          invoicePath: invoicePathToSave || undefined,
          requestDocuments: updatedDocs,
          isPurchased: true,
          isReceived: true,
        }));

        toast({
          title: "Funds & Purchase Confirmed!",
          description: `${recipientName} confirmed receiving funds and purchasing restocking goods. Transferred to Stock In & Stock Out for Warehouse Intake.`,
        });
      } else {
        // General Expense: Recipient confirms funds received -> 100% Completed & Closed out!
        await updateRequest(expenseToConfirmRecipient.id, sanitizeFirestoreData({
          receivedById: recipientUserId,
          receivedByName: recipientName,
          receivedDate: new Date(recipientDate).toISOString(),
          receiptNote: recipientNote || undefined,
          invoicePath: invoicePathToSave || undefined,
          requestDocuments: updatedDocs,
          isReceived: true,
          isTreated: true,
          treatedAt: new Date().toISOString(),
          status: "Completed",
        }));

        toast({
          title: "Funds Receipt Confirmed & Completed!",
          description: `Funds confirmed received by ${recipientName}. Request fulfilled and 48-Hour vanish countdown started.`,
        });
      }

      setIsConfirmRecipientModalOpen(false);
      setExpenseToConfirmRecipient(null);
      setRecipientInvoiceFile(null);
    } catch (error: any) {
      console.error("Error confirming recipient:", error);
      toast({
        title: "Error Confirming Receipt",
        description: error.message || "Could not confirm recipient.",
        variant: "destructive",
      });
    } finally {
      setIsConfirmingRecipient(false);
    }
  };

  // Mark Expense as 100% Completed & Closed out (Phase 4 final completion)
  const handleMarkExpenseCompleted = async (exp: any) => {
    try {
      await updateRequest(exp.id, sanitizeFirestoreData({
        status: "Completed",
        isTreated: true,
        treatedAt: new Date().toISOString(),
        isReceived: true,
        isDeskItem: true,
      }));
      toast({
        title: "Request Completed",
        description: `Request #${exp.purchaseOrderNumber || exp.id.slice(0, 7)} has been marked as Completed and closed.`,
      });
    } catch (err: any) {
      console.error("Error completing expense:", err);
      toast({
        title: "Error Completing Request",
        description: err.message || "Failed to mark request as completed.",
        variant: "destructive",
      });
    }
  };

  // Open Confirm Bank Alert Modal
  const handleOpenConfirmAlert = (inv: JobOrder) => {
    setSelectedJobOrder(inv);
    const total =
      inv.finalCost && inv.finalCost > 0
        ? inv.finalCost
        : (inv.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
    const alreadyPaid = (inv.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const balanceRemaining = Math.max(0, total - alreadyPaid);

    setConfirmAlertAmount(balanceRemaining > 0 ? balanceRemaining : total);
    setConfirmAlertDate(new Date().toISOString().split("T")[0]);
    setConfirmAlertBank("Main Company Account");
    setIsConfirmAlertModalOpen(true);
  };

  // Handle selecting an existing job order from registry
  const handleSelectExistingJobOrder = async (job: JobOrder) => {
    try {
      setIsFacilitatingJobOrder(true);
      // Mark as Completed and bring to desk (isDeskItem: true, isTreated: false so it appears under awaiting bank alert)
      await updateJobOrder(job.id, {
        status: "Completed",
        isTreated: false,
        isDeskItem: true,
        deskOrigin: "REGISTRY_IMPORT",
      });

      const updatedJob: JobOrder = {
        ...job,
        status: "Completed",
        isTreated: false,
        isDeskItem: true,
        deskOrigin: "REGISTRY_IMPORT",
      };

      setSelectedJobOrder(updatedJob);
      setIsSelectExistingJobOrderModalOpen(false);
      // Immediately open the Boss Alert Follow Up (Bank Alert Confirmation) Prompt modal
      setIsBossInquiryModalOpen(true);

      toast({
        title: "Job Order Completed & Brought to Desk",
        description: `Job Order #${job.jobOrderNumber || job.id.substring(0, 8)} marked Completed and brought to desk. Credit alert verification message is ready to send to your boss.`,
      });
    } catch (error: any) {
      console.error("Error facilitating existing job order:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to facilitate existing job order.",
        variant: "destructive",
      });
    } finally {
      setIsFacilitatingJobOrder(false);
    }
  };

  // Handle selecting an existing request from registry
  const handleSelectExistingRequest = async (req: Request) => {
    try {
      setIsFacilitatingRequest(true);
      const isCompleted = req.status === "Completed";
      // Bring to desk (isDeskItem: true, isTreated: false) and reset completion markers if previously completed
      const updateData: Partial<Request> = {
        status: isCompleted ? "Approved" : req.status || "Approved",
        isTreated: false,
        isDeskItem: true,
        deskOrigin: "REGISTRY_IMPORT",
        ...(isCompleted ? {
          isReceived: false,
          receivedByName: undefined,
          receivedById: undefined,
          receivedDate: undefined,
          receiptNote: undefined,
          treatedAt: undefined,
        } : {}),
      };

      await updateRequest(req.id, sanitizeFirestoreData(updateData));

      const updatedReq: Request = {
        ...req,
        ...updateData,
      } as Request;

      setIsSelectExistingRequestModalOpen(false);
      // Immediately open the Share / Boss Approval dialog
      handleOpenShareExpense(updatedReq);

      toast({
        title: isCompleted ? "Request Re-opened on Desk" : "Request Brought to Desk",
        description: `Request #${req.purchaseOrderNumber || req.id.substring(0, 8)} is now active on your desk (${updateData.status}).`,
      });
    } catch (error: any) {
      console.error("Error facilitating existing request:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to facilitate existing request.",
        variant: "destructive",
      });
    } finally {
      setIsFacilitatingRequest(false);
    }
  };

  // Batch bring multiple selected job orders to Accountant Desk
  const handleBatchBringJobOrdersToDesk = async () => {
    if (selectedExistingJobOrderIds.length === 0) return;
    setIsBatchFacilitating(true);
    try {
      const batch = writeBatch(db);
      for (const id of selectedExistingJobOrderIds) {
        batch.update(doc(db, "jobOrders", id), sanitizeFirestoreData({
          status: "Completed",
          isTreated: false,
          isDeskItem: true,
          deskOrigin: "REGISTRY_IMPORT",
        }));
      }
      await batch.commit();

      toast({
        title: "Job Orders Brought to Desk",
        description: `${selectedExistingJobOrderIds.length} Job Order(s) marked Completed and brought to your desk successfully.`,
      });
      setSelectedExistingJobOrderIds([]);
      setIsSelectExistingJobOrderModalOpen(false);
    } catch (error: any) {
      console.error("Batch Job Orders error:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to bring selected job orders to desk.",
        variant: "destructive",
      });
    } finally {
      setIsBatchFacilitating(false);
    }
  };

  // Batch bring multiple selected requests to Accountant Desk
  const handleBatchBringRequestsToDesk = async () => {
    if (selectedExistingRequestIds.length === 0) return;
    setIsBatchFacilitating(true);
    try {
      const batch = writeBatch(db);
      for (const id of selectedExistingRequestIds) {
        const reqObj = (requests || []).find(r => r.id === id);
        const isCompleted = reqObj?.status === "Completed";
        batch.update(doc(db, "requests", id), sanitizeFirestoreData({
          status: isCompleted ? "Approved" : reqObj?.status || "Approved",
          isTreated: false,
          isDeskItem: true,
          deskOrigin: "REGISTRY_IMPORT",
          ...(isCompleted ? {
            isReceived: false,
            receivedByName: undefined,
            receivedById: undefined,
            receivedDate: undefined,
            receiptNote: undefined,
            treatedAt: undefined,
          } : {}),
        }));
      }
      await batch.commit();

      toast({
        title: "Requests Brought to Desk",
        description: `${selectedExistingRequestIds.length} Request(s) brought to your desk successfully.`,
      });
      setSelectedExistingRequestIds([]);
      setIsSelectExistingRequestModalOpen(false);
    } catch (error: any) {
      console.error("Batch Requests error:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to bring selected requests to desk.",
        variant: "destructive",
      });
    } finally {
      setIsBatchFacilitating(false);
    }
  };

  // =========================================================================
  // PHASE 1: ADMIN APPROVAL HANDLERS (Authorizing Request)
  // =========================================================================
  const handleOpenAdminApproval = (exp: Request) => {
    setExpenseToApprove(exp);
    const defaultManager = managerUsers[0]?.id || (users[0]?.id || "");
    setApprovalApproverId(exp.approvedById || defaultManager);
    setApprovalDirective("");
    setIsApprovalModalOpen(true);
  };

  const handleGrantAdminApproval = async () => {
    if (!expenseToApprove || !approvalApproverId) {
      toast({ title: "Approver Required", description: "Please select which admin/manager gave approval.", variant: "destructive" });
      return;
    }

    const isFromStock =
      expenseToApprove.requestAssociation === "FROM_STOCK" ||
      expenseToApprove.jobOrderId === "FROM_STOCK" ||
      Boolean(expenseToApprove.isStockRequisition);

    setIsApprovingAdmin(true);
    try {
      const approver = users.find((u) => u.id === approvalApproverId);
      const approverName = approver ? approver.name : "Manager / Boss";

      const updatedApprovals = [
        ...(expenseToApprove.approvals || []),
        {
          userId: approvalApproverId,
          userName: isFromStock
            ? `${approverName} (Stock Request Approval)`
            : `${approverName} (Admin Approval${approvalDirective.trim() ? `: ${approvalDirective.trim()}` : ""})`,
          date: new Date().toISOString(),
        },
      ];

      // Update request to Approved
      await updateRequest(expenseToApprove.id, sanitizeFirestoreData({
        status: "Approved",
        approvedById: approvalApproverId,
        approvals: updatedApprovals,
        isDeskItem: true,
        description: isFromStock
          ? (expenseToApprove.description?.replace("[PENDING VERBAL APPROVAL]", "[STOCK REQUEST APPROVED]") || "") +
            ` (Approved by: ${approverName})`
          : (expenseToApprove.description?.replace("[PENDING VERBAL APPROVAL]", "[APPROVED - AWAITING DISBURSAL]") || "") +
            ` (Approved by: ${approverName}${approvalDirective.trim() ? ` - Note: ${approvalDirective.trim()}` : ""})`,
      }));

      toast({
        title: isFromStock ? "Store Request Approved!" : "Request Approved by Admin!",
        description: isFromStock
          ? `Approved by ${approverName}. The item is now ready for physical release under Approved Awaiting Release in Stock In & Stock Out.`
          : `Approved by ${approverName}. Sourcing of prices and fund disbursement can now proceed.`,
      });

      setIsApprovalModalOpen(false);
      setExpenseToApprove(null);
    } catch (err: any) {
      console.error("Admin approval error:", err);
      toast({ title: "Approval Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsApprovingAdmin(false);
    }
  };

  // Backwards compatibility alias
  const handleOpenVerbalApproval = handleOpenAdminApproval;

  // =========================================================================
  // PHASE 2: FUND DISBURSAL HANDLERS (Confirmed Pricing & Payment)
  // =========================================================================
  const handleOpenDisbursal = (exp: Request) => {
    setExpenseToDisburse(exp);
    setDisbursalMethod(exp.payments?.[0]?.method || "Bank Transfer");
    setDisbursalDate(new Date().toISOString().split("T")[0]);
    setDisbursalPostToOps(true);

    const itemsCopy = (exp.items && exp.items.length > 0)
      ? exp.items.map((it) => ({ ...it, quantity: it.quantity || 1, price: it.price || 0 }))
      : [
          {
            id: uid(),
            name: exp.description?.replace(/\[.*?\]/g, "").trim() || "Requisition Item",
            quantity: 1,
            price: exp.totalCost || 0,
          },
        ];
    setDisbursalItems(itemsCopy);

    const calcTotal = itemsCopy.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
    const effectiveTotal = calcTotal > 0 ? calcTotal : (exp.totalCost || 0);
    setDisbursalDirectTotal(effectiveTotal);

    const alreadyPaid = (exp.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const balanceRemaining = Math.max(0, effectiveTotal - alreadyPaid);

    setDisbursalAmount(balanceRemaining > 0 ? balanceRemaining : (effectiveTotal > 0 ? effectiveTotal : ""));
    setIsDisbursalModalOpen(true);
  };

  const handleGrantDisbursal = async () => {
    if (!expenseToDisburse) return;

    // Calculate updated total cost from updated items or direct total
    let updatedTotalCost = disbursalDirectTotal;
    if (disbursalItems.length > 0) {
      const itemSum = disbursalItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
      if (itemSum > 0) {
        updatedTotalCost = itemSum;
      }
    }

    const alreadyPaid = (expenseToDisburse.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const enteredAmount = Number(disbursalAmount) || 0;

    if (updatedTotalCost <= 0) {
      updatedTotalCost = alreadyPaid > 0 ? alreadyPaid : enteredAmount;
    }

    // Check if management capped the budget to what was already disbursed,
    // and user adjusted the market pricing/quantity down to match that disbursed amount
    const isPriceAdjustedToDisbursed = alreadyPaid > 0 && updatedTotalCost <= alreadyPaid;

    if (!isPriceAdjustedToDisbursed && (!enteredAmount || enteredAmount <= 0)) {
      toast({ title: "Amount Required", description: "Please enter a valid disbursement amount greater than 0.", variant: "destructive" });
      return;
    }

    setIsDisbursing(true);
    try {
      const appCurr = expenseToDisburse.currency || (expenseToDisburse.jobOrderId ? jobOrders.find((j) => j.id === expenseToDisburse.jobOrderId)?.currency : undefined) || currency || "NGN";
      const appSym = getCurrencySymbol(appCurr);

      const isForStock =
        expenseToDisburse.requestAssociation === "FOR_STOCK" ||
        expenseToDisburse.jobOrderId === "FOR_STOCK" ||
        Boolean(expenseToDisburse.isPurchaseForStock);

      let updatedPayments = expenseToDisburse.payments || [];
      let isFullySettled = false;
      let newPaymentStatus: PaymentStatus = "Partially Paid";

      if (isPriceAdjustedToDisbursed) {
        // Management capped budget to what was already disbursed.
        // User adjusted pricing down so total cost equals already disbursed amount.
        isFullySettled = true;
        newPaymentStatus = "Fully Paid";
        updatedTotalCost = alreadyPaid; // Exactly align total cost with what was paid
      } else {
        const newTotalPaid = alreadyPaid + enteredAmount;
        isFullySettled = newTotalPaid >= updatedTotalCost;
        newPaymentStatus = isFullySettled ? "Fully Paid" : "Partially Paid";

        const newPayment: Payment = {
          id: uid(),
          amount: enteredAmount,
          date: new Date(disbursalDate).toISOString(),
          method: disbursalMethod,
        };
        updatedPayments = [...updatedPayments, newPayment];
      }

      // Save update to Request
      await updateRequest(expenseToDisburse.id, sanitizeFirestoreData({
        totalCost: updatedTotalCost,
        items: disbursalItems.length > 0 ? disbursalItems : expenseToDisburse.items,
        paymentStatus: newPaymentStatus,
        payments: updatedPayments,
        isDisbursed: isFullySettled,
        isPartiallyPaid: !isFullySettled,
        operationsAccountStatus: (!isPriceAdjustedToDisbursed && disbursalPostToOps) ? 'Added' : (expenseToDisburse.operationsAccountStatus || undefined),
        description: isPriceAdjustedToDisbursed
          ? (expenseToDisburse.description?.replace(/\[PARTIALLY DISBURSED\]|\[APPROVED - AWAITING DISBURSAL\]/g, "[FUNDS DISBURSED - PRICE ADJUSTED]") || "") +
            ` (Pricing capped to disbursed amount of ${appSym}${alreadyPaid.toLocaleString()})`
          : (expenseToDisburse.description?.replace("[APPROVED - AWAITING DISBURSAL]", isFullySettled ? "[FUNDS DISBURSED]" : "[PARTIALLY DISBURSED]") || "") +
            ` (Disbursed ${appSym}${enteredAmount.toLocaleString()} via ${disbursalMethod})`,
      }));

      toast({
        title: isPriceAdjustedToDisbursed
          ? "Pricing Adjusted & Marked Fully Disbursed!"
          : isFullySettled
          ? "Funds Disbursed in Full!"
          : "Part Payment Disbursed!",
        description: isPriceAdjustedToDisbursed
          ? `Order total capped at ${appSym}${alreadyPaid.toLocaleString()}. Now ready for Phase 3 confirmation.`
          : isForStock
          ? `Disbursed ${appSym}${enteredAmount.toLocaleString()}. Next: Buyer confirms funds received & goods purchased in Phase 3.`
          : `Disbursed ${appSym}${enteredAmount.toLocaleString()}. Next: Recipient confirms receiving funds in Phase 3.`,
      });

      setIsDisbursalModalOpen(false);
      setExpenseToDisburse(null);
    } catch (err: any) {
      console.error("Disbursal error:", err);
      toast({ title: "Disbursal Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsDisbursing(false);
    }
  };

  // Manual Toggle / Close Out for Invoices & Job Orders
  const handleToggleTreatedJobOrder = async (inv: JobOrder) => {
    const isCurrentlyTreated = (inv as any).isTreated === true || inv.paymentStatus === "Fully Paid";
    const newTreated = !isCurrentlyTreated;
    try {
      await updateJobOrder(inv.id, {
        isTreated: newTreated,
        treatedAt: newTreated ? new Date().toISOString() : undefined,
        ...(newTreated && inv.paymentStatus !== "Fully Paid" ? { paymentStatus: "Fully Paid" } : {}),
      });
      toast({
        title: newTreated ? "Invoice Closed Out" : "Invoice Restored to Desk",
        description: newTreated
          ? `Invoice #${inv.jobOrderNumber || inv.id} closed out. It will vanish permanently from this desk after 48 hours (retained forever in Job Orders).`
          : `Invoice #${inv.jobOrderNumber || inv.id} restored to active desk queue.`,
      });
    } catch (err: any) {
      toast({ title: "Update Failed", description: err.message, variant: "destructive" });
    }
  };

  // Manual Toggle / Close Out for Verbal Expenses & Requests
  const handleToggleTreatedRequest = async (exp: Request) => {
    const isCurrentlyTreated = (exp as any).isTreated === true || exp.status === "Completed";
    const newTreated = !isCurrentlyTreated;
    try {
      await updateRequest(exp.id, {
        isTreated: newTreated,
        treatedAt: newTreated ? new Date().toISOString() : undefined,
        ...(newTreated && exp.status === "Pending" ? { status: "Approved" } : {}),
      });
      toast({
        title: newTreated ? "Expense Closed Out" : "Expense Restored to Desk",
        description: newTreated
          ? `Expense #${exp.purchaseOrderNumber || exp.id} closed out. It will vanish permanently from this desk after 48 hours (retained forever in Requisitions).`
          : `Expense #${exp.purchaseOrderNumber || exp.id} restored to active desk queue.`,
      });
    } catch (err: any) {
      toast({ title: "Update Failed", description: err.message, variant: "destructive" });
    }
  };

  // =========================================================================
  // SUBMISSIONS
  // =========================================================================

  // Save Fast Invoice & Job Order
  const handleSaveInvoice = async () => {
    if (!invoiceCustomerName.trim()) {
      toast({
        title: "Customer Required",
        description: "Please specify or select the customer for this invoice.",
        variant: "destructive",
      });
      return;
    }

    const isRental = invoiceType === "Rental";
    const defaultDays = (invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : 1;
    const baseEquipmentSubtotal = invoiceItems.reduce(
      (acc, it) => {
        const itemDays = (it.rentalDays && it.rentalDays > 0) ? it.rentalDays : defaultDays;
        return acc + (it.price || 0) * (it.quantity || 1) * (isRental ? itemDays : 1);
      },
      0
    );
    const equipmentSubtotal = (invoiceItems.length === 0 && isRental && invoiceRentalRatePerDay > 0)
      ? invoiceRentalRatePerDay * defaultDays
      : baseEquipmentSubtotal;
    const rentalChargesTotal = isRental
      ? (invoiceRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
      : 0;

    const calculatedTotal = invoiceIsDirectAmount
      ? Number(invoiceFinalCost) || 0
      : isRental
      ? equipmentSubtotal + rentalChargesTotal
      : invoiceItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

    if (calculatedTotal <= 0) {
      toast({
        title: "Amount Required",
        description: "Please enter a valid amount or add items with prices.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmittingInvoice(true);
    try {
      let targetCustId = invoiceCustomerId;
      if (!targetCustId) {
        const found = (customers || []).find(
          (c) => (c?.name || "").toLowerCase() === invoiceCustomerName.trim().toLowerCase()
        );
        if (found) {
          targetCustId = found.id;
        } else {
          targetCustId = `cust_${Date.now()}`;
          await addCustomer({
            name: invoiceCustomerName.trim(),
            address: invoiceCustomerAddress.trim() || null,
            phone: null,
            email: null,
          });
        }
      }

      const formattedItems: JobOrderItem[] = invoiceIsDirectAmount
        ? [
            {
              id: uid(),
              serialNumber: "1",
              description: invoiceDescription || "Completed Service / Delivered Job",
              quantity: 1,
              remark: "Delivered",
              price: calculatedTotal,
              rentalDays: isRental ? ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : undefined) : undefined,
              isCompleted: true,
              waybilled: true,
            },
          ]
        : invoiceItems.length > 0
        ? invoiceItems.map((it, idx) => ({
            ...it,
            serialNumber: String(idx + 1),
            rentalDays: isRental ? ((it.rentalDays && it.rentalDays > 0) ? it.rentalDays : ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : undefined)) : undefined,
            isCompleted: true,
            waybilled: true,
          }))
        : isRental && invoiceRentalRatePerDay > 0
        ? [
            {
              id: uid(),
              serialNumber: "1",
              description: invoiceDescription || "Rental Equipment",
              quantity: 1,
              remark: "For Rent",
              price: invoiceRentalRatePerDay,
              rentalDays: (invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : undefined,
              isCompleted: true,
              waybilled: true,
            },
          ]
        : [];

      let finalJobNumber = invoiceNumber;
      if (!finalJobNumber || finalJobNumber.includes("-CUST-")) {
        finalJobNumber = generateNewJobNumber(invoiceCustomerName, invoiceDate);
      }

      const cleanItems = formattedItems.map(it => {
        const clean: Record<string, any> = { ...it };
        clean.rentalDays = isRental ? ((it.rentalDays && it.rentalDays > 0) ? it.rentalDays : null) : null;
        for (const [k, v] of Object.entries(clean)) {
          if (v === undefined) clean[k] = null;
        }
        return clean as JobOrderItem;
      });

      const totalPaid = invoicePayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      let finalInvoicePaymentStatus: PaymentStatus = invoicePaymentStatus || "Unpaid";
      let finalInvoicePayments = [...invoicePayments];
      if (finalInvoicePaymentStatus === "Fully Paid") {
        if (finalInvoicePayments.length === 0 || (finalInvoicePayments.length === 1 && finalInvoicePayments[0].amount !== calculatedTotal)) {
          finalInvoicePayments = [{
            id: finalInvoicePayments[0]?.id || uid(),
            date: finalInvoicePayments[0]?.date || new Date().toISOString(),
            amount: calculatedTotal,
            method: finalInvoicePayments[0]?.method || (paymentTypes[0]?.name || "Bank Transfer"),
          }];
        }
      } else if (finalInvoicePaymentStatus === "Unpaid") {
        finalInvoicePayments = [];
      } else if (calculatedTotal > 0 && totalPaid >= calculatedTotal) {
        finalInvoicePaymentStatus = "Fully Paid";
      } else if (totalPaid > 0) {
        finalInvoicePaymentStatus = "Partially Paid";
      }

      const cleanPoNumbers = (invoicePoNumbers || [])
        .filter((p) => p && p.poNumber && p.poNumber.trim())
        .map((p, idx) => ({
          id: p.id || `po_${Date.now()}_${idx}`,
          poNumber: p.poNumber.trim(),
          suffix: p.suffix || String.fromCharCode(65 + idx),
          percentage: p.percentage && p.percentage > 0 ? Number(p.percentage) : null,
        }));
      const primaryPoNumber = (cleanPoNumbers.length > 0 ? cleanPoNumbers[0].poNumber : invoicePoNumber).trim() || undefined;

      if (editingInvoiceId) {
        await updateJobOrder(editingInvoiceId, {
          jobOrderNumber: finalJobNumber,
          customerId: targetCustId,
          customerName: invoiceCustomerName.trim(),
          customerAddress: invoiceCustomerAddress.trim() || null,
          contactPerson: invoiceContactPerson.trim() || undefined,
          poNumber: primaryPoNumber,
          poNumbers: cleanPoNumbers,
          generalRemark: invoiceGeneralRemark || invoiceDescription,
          date: new Date(invoiceDate).toISOString(),
          deadline: new Date(invoiceDeadline).toISOString(),
          type: invoiceType,
          currency: invoiceCurrency,
          exchangeRate: (exchangeRates as any)?.[invoiceCurrency] || 1,
          paymentStatus: finalInvoicePaymentStatus,
          payments: finalInvoicePayments,
          items: cleanItems,
          finalCost: calculatedTotal,
          requestDocuments: invoiceDocuments,
          rentalDays: isRental ? ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : null) : null,
          rentalStartDate: isRental && invoiceRentalStartDate ? new Date(invoiceRentalStartDate).toISOString() : null,
          rentalEndDate: isRental && invoiceRentalEndDate ? new Date(invoiceRentalEndDate).toISOString() : null,
          rentalRatePerDay: isRental ? (invoiceRentalRatePerDay || 0) : null,
          rentalCharges: isRental ? (invoiceRentalCharges || []) : [],
        });

        toast({
          title: "Invoice Updated Successfully!",
          description: `Successfully updated ${finalJobNumber} for ${invoiceCustomerName} (${getCurrencySymbol(invoiceCurrency || currency)} ${calculatedTotal.toLocaleString()}).`,
        });
      } else {
        const jobOrderData: Omit<JobOrder, "id" | "businessId"> = {
          jobOrderNumber: finalJobNumber,
          customerId: targetCustId,
          customerName: invoiceCustomerName.trim(),
          customerAddress: invoiceCustomerAddress.trim() || null,
          contactPerson: invoiceContactPerson.trim() || undefined,
          poNumber: primaryPoNumber,
          poNumbers: cleanPoNumbers,
          generalRemark: invoiceGeneralRemark || invoiceDescription,
          date: new Date(invoiceDate).toISOString(),
          deadline: new Date(invoiceDeadline).toISOString(),
          type: invoiceType,
          currency: invoiceCurrency,
          exchangeRate: (exchangeRates as any)?.[invoiceCurrency] || 1,
          status: invoiceType === "Rental" ? "Rented Out" : "Completed",
          paymentStatus: finalInvoicePaymentStatus,
          payments: finalInvoicePayments,
          items: cleanItems,
          finalCost: calculatedTotal,
          requestDocuments: invoiceDocuments,
          rentalDays: isRental ? ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : null) : null,
          rentalStartDate: isRental && invoiceRentalStartDate ? new Date(invoiceRentalStartDate).toISOString() : null,
          rentalEndDate: isRental && invoiceRentalEndDate ? new Date(invoiceRentalEndDate).toISOString() : null,
          rentalRatePerDay: isRental ? (invoiceRentalRatePerDay || 0) : null,
          rentalCharges: isRental ? (invoiceRentalCharges || []) : [],
          isTreated: false,
          isDeskItem: true,
          deskOrigin: "ACCOUNTANT_DESK",
        };

        await addJobOrder(jobOrderData);

        toast({
          title: "Invoice & Job Order Created!",
          description: `Successfully saved ${finalJobNumber} for ${invoiceCustomerName} (${getCurrencySymbol(invoiceCurrency || currency)} ${calculatedTotal.toLocaleString()}).`,
        });
      }

      setEditingInvoiceId(null);
      setIsInvoiceModalOpen(false);
    } catch (err: any) {
      console.error("Save invoice error:", err);
      toast({
        title: "Failed to Save",
        description: err.message || "An error occurred while creating the invoice.",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingInvoice(false);
    }
  };

  // Save Verbal Expense / Requisition
  const handleSaveVerbalExpense = async () => {
    const isNonCurrentAsset = expenseRequestAssociation === "NON_CURRENT_ASSET";
    const isFromStock = !isNonCurrentAsset && expenseRequestAssociation === "FROM_STOCK";
    const isForStock = !isNonCurrentAsset && expenseRequestAssociation === "FOR_STOCK";
    const totalAmount = isFromStock
      ? 0
      : expenseIsDirectAmount
      ? Number(expenseTotalCost) || 0
      : expenseItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

    if (isFromStock) {
      if (!expenseIsDirectAmount && (!expenseItems || expenseItems.length === 0)) {
        toast({
          title: "Items Required",
          description: "Please pick items from stock using the POS catalog or provide a description for the item.",
          variant: "destructive",
        });
        return;
      }
    } else if (expenseApprovalMode === "ALREADY_APPROVED" && totalAmount <= 0) {
      toast({
        title: "Amount Required",
        description: "Please enter the amount paid for this verbal expense.",
        variant: "destructive",
      });
      return;
    }

    const finalApproverId = (expenseApprovedById && expenseApprovedById !== "NONE") ? expenseApprovedById : undefined;
    const finalAssignToId = (expenseAssignToId && expenseAssignToId !== "NONE") ? expenseAssignToId : undefined;
    const finalRequestedById = (expenseRequestingForId && expenseRequestingForId !== "NONE") ? expenseRequestingForId : "";
    const approver = finalApproverId ? users.find((u) => u.id === finalApproverId) : null;
    const approverName = approver ? approver.name : "Manager / Boss";

    const selectedCategory = expenseCategoryId ? expenseCategories.find((c) => c.id === expenseCategoryId) : null;
    const categoryName = selectedCategory ? selectedCategory.name : undefined;

    setIsSubmittingExpense(true);
    try {
      let targetVendorId = expenseVendorId;
      if (!isFromStock && !targetVendorId && expenseVendorName.trim()) {
        const found = (suppliers || []).find(
          (s) => (s?.name || "").toLowerCase() === expenseVendorName.trim().toLowerCase()
        );
        if (found) {
          targetVendorId = found.id;
        } else {
          targetVendorId = `supp_${Date.now()}`;
          await addSupplier({
            name: expenseVendorName.trim(),
            address: expenseVendorAddress.trim() || null,
            phone: null,
            email: null,
          });
        }
      }

      const finalPoNumber = expensePurchaseNumber || generateNewPurchaseNumber();

      let formattedItems: RequestItem[];
      if (expenseIsDirectAmount) {
        const normName = (expenseDescription || "").trim().toLowerCase();
        const matched = inventory.find(
          (inv) => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
        );
        let directInvItemId = matched?.id || null;

        if (!directInvItemId && normName && (isFromStock || isForStock) && loggedInUser?.businessId) {
          try {
            const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
            const targetCatId = uncategorizedCat?.id || 'uncategorized';
            const newInvRef = await addDoc(collection(db, "inventory"), {
              name: expenseDescription.trim(),
              quantity: 0,
              price: matched?.price || (totalAmount || 0),
              inventoryCategoryId: targetCatId,
              businessId: loggedInUser.businessId,
              createdAt: new Date().toISOString(),
              isNonCurrentAsset: false,
              imageUrl: null,
              invoicePath: null,
            });
            directInvItemId = newInvRef.id;
          } catch (err) {
            console.error("Error auto-registering direct item into inventory:", err);
          }
        }

        formattedItems = [
          {
            id: uid(),
            name: expenseDescription || `${categoryName || "Requisition Item"} (Direct)`,
            quantity: 1,
            price: isFromStock ? (matched?.price || 0) : totalAmount,
            inventoryItemId: directInvItemId,
          },
        ];
      } else if (isFromStock) {
        formattedItems = expenseItems.map((item) => ({ ...item, price: 0 }));
      } else {
        formattedItems = expenseItems;
      }

      if ((isFromStock || isForStock) && !expenseIsDirectAmount && loggedInUser?.businessId) {
        const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
        const targetCatId = uncategorizedCat?.id || 'uncategorized';
        for (let i = 0; i < formattedItems.length; i++) {
          const it = formattedItems[i];
          if (!it.inventoryItemId) {
            const normName = (it.name || "").trim().toLowerCase();
            const matched = inventory.find(
              (inv) => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
            );
            if (matched) {
              formattedItems[i] = { ...it, inventoryItemId: matched.id };
            } else if (normName) {
              try {
                const newInvRef = await addDoc(collection(db, "inventory"), {
                  name: it.name.trim(),
                  quantity: 0,
                  price: it.price || 0,
                  inventoryCategoryId: targetCatId,
                  businessId: loggedInUser.businessId,
                  createdAt: new Date().toISOString(),
                  isNonCurrentAsset: false,
                  imageUrl: null,
                  invoicePath: null,
                });
                formattedItems[i] = { ...it, inventoryItemId: newInvRef.id };
              } catch (err) {
                console.error("Error auto-registering item into inventory:", err);
              }
            }
          }
        }
      }

      const isAlreadyApproved = expenseApprovalMode === "ALREADY_APPROVED";

      let calculatedPaymentStatus: PaymentStatus = expensePaymentStatus || "Unpaid";
      let finalPayments: Payment[] = isFromStock ? [] : [...expensePayments];
      const totalPaid = finalPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

      if (isFromStock) {
        finalPayments = [];
        calculatedPaymentStatus = "Unpaid";
      } else if (calculatedPaymentStatus === "Fully Paid") {
        if (finalPayments.length === 0 || (finalPayments.length === 1 && finalPayments[0].amount !== totalAmount)) {
          finalPayments = [{
            id: finalPayments[0]?.id || uid(),
            date: finalPayments[0]?.date || new Date().toISOString(),
            amount: totalAmount,
            method: finalPayments[0]?.method || (paymentTypes[0]?.name || "Bank Transfer"),
          }];
        }
      } else if (calculatedPaymentStatus === "Unpaid") {
        finalPayments = [];
      } else if (totalAmount > 0 && totalPaid >= totalAmount) {
        calculatedPaymentStatus = "Fully Paid";
      } else if (totalPaid > 0) {
        calculatedPaymentStatus = "Partially Paid";
      }

      // Resolve or auto-create Non-Current Asset Expense Category for CAPEX
      let assetExpCatId = expenseCategoryId;
      let assetExpCatName = categoryName;
      if (isNonCurrentAsset) {
        let assetCat = expenseCategories.find((c) => c.type === "Non-Current Asset (for Balance Sheet)");
        if (!assetCat && addExpenseCategory) {
          try {
            const newCatRef = await addExpenseCategory({
              name: "Non-Current Assets",
              type: "Non-Current Asset (for Balance Sheet)",
            });
            assetCat = {
              id: newCatRef.id,
              name: "Non-Current Assets",
              type: "Non-Current Asset (for Balance Sheet)",
              businessId: loggedInUser?.businessId || "",
            };
          } catch {}
        }
        assetExpCatId = assetCat?.id || "NON_CURRENT_ASSET_DEFAULT";
        assetExpCatName = assetCat?.name || "Non-Current Assets";
      }

      const requestData: Record<string, any> = {
        purchaseOrderNumber: finalPoNumber,
        requestAssociation: expenseRequestAssociation,
        jobOrderId:
          isNonCurrentAsset || isForStock
            ? isNonCurrentAsset
              ? "NON_CURRENT_ASSET"
              : "FOR_STOCK"
            : expenseJobOrderId || expenseRequestAssociation,
        createdBy: loggedInUser?.id || "accountant",
        requestedById: finalRequestedById,
        assignedToIds: finalAssignToId ? [finalAssignToId] : [],
        vendorName: isFromStock ? "—" : (expenseVendorName.trim() || "Various"),
        vendorAddress: isFromStock ? null : (expenseVendorAddress.trim() || null),
        date: new Date(expenseDate).toISOString(),
        currency: expenseCurrency,
        exchangeRate: (exchangeRates as any)?.[expenseCurrency] || 1,
        status: isAlreadyApproved ? "Approved" : "Pending",
        paymentStatus: isFromStock ? "—" : calculatedPaymentStatus,
        payments: finalPayments,
        items: formattedItems,
        totalCost: isFromStock ? 0 : totalAmount,
        description: isAlreadyApproved
          ? `[FAST REQUEST FULFILLED] ${expenseDescription} (Approved by: ${approverName} via verbal request)`
          : `[PENDING VERBAL APPROVAL] ${expenseDescription}`,
        expenseCategoryName: isNonCurrentAsset ? assetExpCatName : categoryName,
        requestDocuments: expenseDocuments,
        isTreated: false,
        isDeskItem: true,
        deskOrigin: "ACCOUNTANT_DESK",
        isStockRequisition: isFromStock,
        isPurchaseForStock: isForStock,
        isMovedToInventory: isNonCurrentAsset ? true : false,
        operationsAccountStatus: (!isFromStock && isAlreadyApproved && expensePostToOpsAccount) ? 'Added' : undefined,
        ...(isNonCurrentAsset
          ? {
              expenditureType: "CAPEX" as const,
              expenseCategoryId: assetExpCatId,
              expenseCategoryName: assetExpCatName,
            }
          : {}),
      };

      if (isAlreadyApproved && finalApproverId) {
        requestData.approvedById = finalApproverId;
        requestData.approvals = [
          {
            userId: finalApproverId,
            userName: isFromStock ? `${approverName} (Stock Request Approval)` : `${approverName} (Verbal Request)`,
            date: new Date().toISOString(),
          },
        ];
      } else {
        requestData.approvals = [];
        if (editingExpenseId) {
          requestData.approvedById = null;
        }
      }

      if (!isFromStock && targetVendorId) {
        requestData.vendorId = targetVendorId;
      }
      if (!isNonCurrentAsset && expenseCategoryId) {
        requestData.expenseCategoryId = expenseCategoryId;
        if (categoryName) {
          requestData.expenseCategoryName = categoryName;
        }
      }

      // Synchronize request items with Out of Stock inventory table for Store requests
      if ((isForStock || isFromStock) && loggedInUser?.businessId) {
        try {
          const originalReq = editingExpenseId ? requests.find((r) => r.id === editingExpenseId) : null;
          const syncResult = await syncRequestItemsWithInventory({
            originalReq: originalReq,
            updatedItems: formattedItems,
            requestAssociation: requestData.requestAssociation,
            businessId: loggedInUser.businessId,
            inventoryCatalog: inventory,
            defaultCategoryId: inventoryCategories[0]?.id || "uncategorized",
          });
          requestData.items = syncResult.updatedItems;
          if (syncResult.removedInventoryIds.length > 0) {
            setInventory((prev) => prev.filter((inv) => !syncResult.removedInventoryIds.includes(inv.id)));
          }
        } catch (syncErr) {
          console.warn("Could not sync items with inventory:", syncErr);
        }
      }

      // Filter out any undefined fields so Firestore never rejects the document
      const cleanData: Record<string, any> = {};
      for (const [k, v] of Object.entries(requestData)) {
        if (v !== undefined) cleanData[k] = v;
      }

      if (editingExpenseId) {
        await updateRequest(editingExpenseId, cleanData as any);
        toast({
          title: "Fast Request Updated Successfully!",
          description: isFromStock
            ? `Saved changes to #${finalPoNumber} (From Stock).`
            : `Saved changes to #${finalPoNumber} (${getCurrencySymbol(expenseCurrency || currency)} ${totalAmount.toLocaleString()}).`,
        });
      } else {
        await addRequest(cleanData as any);

        // If Non-Current Asset (CAPEX), also sync items to the Fixed Assets & Equipment tab of Inventory
        if (isNonCurrentAsset && loggedInUser?.businessId) {
          let nonCurrentInvCat = inventoryCategories.find(
            (c) =>
              c.name.trim().toLowerCase() === "non-current assets" ||
              c.name.trim().toLowerCase() === "fixed assets"
          );
          let invCatId = nonCurrentInvCat?.id;
          if (!invCatId) {
            const newCatRef = await addDoc(collection(db, "inventory_categories"), {
              name: "Non-Current Assets",
              businessId: loggedInUser.businessId,
            });
            invCatId = newCatRef.id;
          }
          for (const it of formattedItems) {
            const qtyToAdd = Math.max(1, it.quantity || 1);
            const existingInv = inventory.find(
              (inv) =>
                inv.name.trim().toLowerCase() === it.name.trim().toLowerCase() &&
                (inv.inventoryCategoryId === invCatId || Boolean(inv.isNonCurrentAsset))
            );
            if (existingInv) {
              await updateDoc(doc(db, "inventory", existingInv.id), {
                quantity: (existingInv.quantity || 0) + qtyToAdd,
                price: it.price || existingInv.price,
                isNonCurrentAsset: true,
                inventoryCategoryId: invCatId,
              });
            } else {
              await addDoc(collection(db, "inventory"), {
                name: it.name,
                quantity: qtyToAdd,
                price: it.price || 0,
                inventoryCategoryId: invCatId,
                businessId: loggedInUser.businessId,
                createdAt: new Date().toISOString(),
                isNonCurrentAsset: true,
                imageUrl: null,
                invoicePath: null,
              });
            }
          }
        }

        if (!isFromStock && !isNonCurrentAsset && !isForStock && !expenseJobOrderId && isAlreadyApproved && expensePostToLedger) {
          await addGeneralJournalLedgerEntry({
            purchaseOrderNumber: finalPoNumber,
            requestedById: loggedInUser?.id || "accountant",
            date: new Date(expenseDate).toISOString(),
            status: "Completed",
            paymentStatus: "Fully Paid",
            currency: expenseCurrency,
            exchangeRate: (exchangeRates as any)?.[expenseCurrency] || 1,
            payments: finalPayments,
            items: formattedItems,
            totalCost: totalAmount,
            description: `Verbal Expense: ${expenseDescription || categoryName} (Approved by: ${approverName})`,
            expenseCategoryName: categoryName,
            manualEntryCategory: "operating",
          });
        }

        toast({
          title: isAlreadyApproved ? "Fast Request Documented & Fulfilled!" : "Fast Request Created (Pending Admin Approval)",
          description: isFromStock
            ? `Saved as #${finalPoNumber} (From Stock).`
            : isAlreadyApproved
            ? `Saved as #${finalPoNumber} approved by ${approverName} (Fulfilled & Documented).`
            : `Saved as #${finalPoNumber}. You can now inform the admin for approval.`,
        });
      }

      setEditingExpenseId(null);
      setIsVerbalExpenseModalOpen(false);
    } catch (err: any) {
      console.error("Save expense error:", err);
      toast({
        title: "Failed to Save",
        description: err.message || "An error occurred while logging the expense.",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingExpense(false);
    }
  };

  // =========================================================================
  // DESK REMOVAL / DISMISS LOGIC (Soft-Remove from Desk, Preserving Registry)
  // =========================================================================
  const handleConfirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    setIsDeleting(true);
    try {
      // Soft-remove from Accountant Desk: marks isDeskItem as false so it vanishes from desk,
      // but remains safe and preserved in the Job Orders registry for re-importing anytime.
      await updateJobOrder(invoiceToDelete.id, { isDeskItem: false });
      toast({
        title: "Invoice Removed from Desk",
        description: `Invoice #${invoiceToDelete.jobOrderNumber || invoiceToDelete.id} was removed from your desk. It remains preserved in your Job Orders registry and can be re-imported anytime.`,
      });
      setInvoiceToDelete(null);
    } catch (err: any) {
      toast({
        title: "Remove Failed",
        description: err.message || "Could not remove invoice from desk.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmDeleteExpense = async () => {
    if (!expenseToDelete) return;
    setIsDeleting(true);
    try {
      // Soft-remove from Accountant Desk: marks isDeskItem as false so it vanishes from desk,
      // strips desk-specific tags from description, and keeps the requisition safe in the registry.
      const cleanedDescription = (expenseToDelete.description || "")
        .replace(/\[PENDING VERBAL APPROVAL\]/g, "")
        .replace(/\[FAST REQUEST FULFILLED\]/g, "")
        .replace(/\[FAST REQUEST PARTIALLY FULFILLED\]/g, "")
        .trim();

      await updateRequest(expenseToDelete.id, {
        isDeskItem: false,
        description: cleanedDescription,
      });
      if (expenseToDelete.purchaseOrderNumber && expenseToDelete.purchaseOrderNumber !== expenseToDelete.id) {
        try {
          await updateRequest(expenseToDelete.purchaseOrderNumber, {
            isDeskItem: false,
            description: cleanedDescription,
          });
        } catch (_) {}
      }
      toast({
        title: "Request Removed from Desk",
        description: `Request #${expenseToDelete.purchaseOrderNumber || expenseToDelete.id} was removed from your desk. It remains preserved in your Requisitions registry and can be re-imported anytime.`,
      });
      setExpenseToDelete(null);
    } catch (err: any) {
      toast({
        title: "Remove Failed",
        description: err.message || "Could not remove request from desk.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Permanent Delete specifically from the Existing Request registry modal
  const handleConfirmPermanentDeleteRequest = async () => {
    if (!permanentRequestToDelete) return;
    setIsDeleting(true);
    try {
      await deleteRequest(permanentRequestToDelete.id);
      if (
        permanentRequestToDelete.purchaseOrderNumber &&
        permanentRequestToDelete.purchaseOrderNumber !== permanentRequestToDelete.id
      ) {
        try {
          await deleteRequest(permanentRequestToDelete.purchaseOrderNumber);
        } catch (_) {}
      }
      toast({
        title: "Request Permanently Deleted",
        description: `Request #${permanentRequestToDelete.purchaseOrderNumber || permanentRequestToDelete.id} was permanently removed from the system.`,
      });
      setPermanentRequestToDelete(null);
    } catch (err: any) {
      toast({
        title: "Delete Failed",
        description: err.message || "Could not delete request from database.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // =========================================================================
  // PRINT & EXPORT HANDLERS (Exact match to job-orders and requests page)
  // =========================================================================
  const handleOpenPrintInvoice = (job: JobOrder) => {
    setSelectedJobOrder(job);
    setSelectedInvoicePrintCurrency(job.currency || currency || "NGN");
    
    // Detect and initialize PO selection & Invoice Suffix
    const pos = getJobOrderPOs(job);
    const baseNumber = job.jobOrderNumber || job.id;
    if (pos.length > 0) {
      setInvoicePoIndex(0);
      const firstSuffix = pos[0].suffix || 'A';
      setInvoicePoSuffix(firstSuffix);
      setInvoiceActivePoNumber(pos[0].poNumber);
      if (pos[0].percentage && pos[0].percentage > 0) {
        setInvoiceSplitPercentage(pos[0].percentage);
      } else {
        setInvoiceSplitPercentage(100);
      }
      setCustomInvoiceNumber(baseNumber.endsWith(`-${firstSuffix}`) ? baseNumber : `${baseNumber}-${firstSuffix}`);
    } else {
      setInvoicePoIndex(0);
      setInvoicePoSuffix('');
      setInvoiceActivePoNumber('');
      setInvoiceSplitPercentage(100);
      setCustomInvoiceNumber(baseNumber);
    }

    setInvoiceWaybillTrancheId(null);
    setInvoiceWaybillTrancheSuffix(null);
    setInvoiceActiveWaybillNumber(undefined);
    setInvoiceActiveWaybillDate(undefined);

    // Initialize Signatories
    setInvoiceAuthorizedSignatory(loggedInUser?.name || '');
    setInvoiceAuthorizedSignatoryTitle(loggedInUser?.department || '');
    const contactName = job.contactPerson || '';
    if (contactName) {
      setInvoiceIncludeCustomerContactPerson(true);
      setInvoiceCustomerSignatory(contactName);
    } else {
      setInvoiceIncludeCustomerContactPerson(false);
      setInvoiceCustomerSignatory('');
    }

    // Auto-select client default bank accounts if configured, or select all by default
    const matchedCust = (customers || []).find((c) =>
      (job.customerId && (c.id === job.customerId || job.customerId.split(',').map((s) => s.trim()).includes(c.id))) ||
      (job.customerName && c.name?.trim().toLowerCase() === job.customerName?.trim().toLowerCase())
    );

    const custBankIds = (Array.isArray(matchedCust?.defaultBankAccountIds) && matchedCust.defaultBankAccountIds.length > 0)
      ? matchedCust.defaultBankAccountIds
      : (matchedCust?.defaultBankAccountId ? [matchedCust.defaultBankAccountId] : []);
    const validBankIds = custBankIds.filter((id) => (businessProfile?.bankAccounts || []).some((b) => b.id === id));

    if (validBankIds.length > 0) {
      setSelectedBankIds(new Set(validBankIds));
    } else if (businessProfile?.bankAccounts) {
      setSelectedBankIds(new Set(businessProfile.bankAccounts.map((b) => b.id)));
    }
    if (job.items) {
      setSelectedItemIdsForInvoice(new Set(job.items.map((item) => item.id)));
    }
    const itemsSubtotal = (job.items || []).reduce((acc, item) => {
      const days = job.type === 'Rental' ? (item.rentalDays || job.rentalDays || 1) : 1;
      return acc + (item.price || 0) * (item.quantity || 1) * days;
    }, 0) + (job.type === 'Rental' && job.rentalCharges ? job.rentalCharges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0) : 0);
    const netBeforeTax = Math.max(0, itemsSubtotal - (job.discount || 0));
    const effectiveRate =
      job.vatPercentage !== undefined && job.vatPercentage !== null && job.vatPercentage > 0
        ? job.vatPercentage
        : job.vat && job.vat > 0 && netBeforeTax > 0
        ? parseFloat(((job.vat / netBeforeTax) * 100).toFixed(2))
        : 0;
    const initialTaxIds = new Set<string>();
    if (effectiveRate && effectiveRate > 0 && taxes && taxes.length > 0) {
      const matched = taxes.filter((t) => Math.abs(t.rate - effectiveRate) < 0.01);
      if (matched.length > 0) {
        initialTaxIds.add(matched[0].id);
      } else {
        initialTaxIds.add(taxes[0].id);
      }
    }
    if (Array.isArray(job.otherTaxes)) {
      job.otherTaxes.forEach((ot) => {
        const matched = (taxes || []).find((t) => t.id === ot.id || t.name.toLowerCase() === ot.name.toLowerCase());
        if (matched) initialTaxIds.add(matched.id);
      });
    }
    setSelectedTaxIds(initialTaxIds);
    setSessionHistoryId(null);
    setInvoiceShowSortCode(false);
    setInvoiceShowSwiftCode(false);
    setInvoiceShowCorrespondingBank(false);
    setInvoicePaymentTerms('');
    setInvoiceHidePaymentStatus(true);
    const defName = loggedInUser?.name || '';
    const defEmail = loggedInUser?.email || '';
    const defPortfolio = loggedInUser?.portfolio || '';
    setInvoiceInitiatorName(defName);
    setInvoiceInitiatorEmail(defEmail);
    setInvoiceInitiatorPortfolio(defPortfolio);
    setInvoiceAuthorizedSignatory(defName);
    setInvoiceAuthorizedSignatoryTitle(loggedInUser?.portfolio || loggedInUser?.department || '');
    setInvoiceSignerName(defName);
    setInvoiceSignerSignatureUrl(loggedInUser?.signatureUrl || '');
    setInvoiceCustomContactPerson(selectedJobOrder?.contactPerson || '');
    setIsPrintModalOpen(true);
  };

  const syncDeskInvoiceVatWithSelectedTaxes = async (nextTaxIds: Set<string>) => {
    if (!selectedJobOrder) return;
    const activeTaxes = (taxes || []).filter((t) => nextTaxIds.has(t.id));
    const combinedRate = activeTaxes.reduce((acc, t) => acc + (Number(t.rate) || 0), 0);
    const itemsSubtotal = (selectedJobOrder.items || []).reduce((acc, item) => {
      const days = selectedJobOrder.type === 'Rental' ? (item.rentalDays || selectedJobOrder.rentalDays || 1) : 1;
      return acc + (item.price || 0) * (item.quantity || 1) * days;
    }, 0) + (selectedJobOrder.type === 'Rental' && selectedJobOrder.rentalCharges ? selectedJobOrder.rentalCharges.reduce((acc, c) => acc + (Number(c.amount) || 0), 0) : 0);
    const baseSub = itemsSubtotal > 0 ? itemsSubtotal : Math.max(0, (selectedJobOrder.finalCost || 0) - (selectedJobOrder.vat || 0) + (selectedJobOrder.discount || 0));
    const discountVal = selectedJobOrder.discount || 0;
    const netSub = Math.max(0, baseSub - discountVal);
    const newVatAmount = parseFloat(((netSub * combinedRate) / 100).toFixed(2));
    const newFinalCost = parseFloat((netSub + newVatAmount).toFixed(2));

    setSelectedJobOrder((prev) =>
      prev && prev.id === selectedJobOrder.id
        ? { ...prev, vatPercentage: combinedRate, vat: newVatAmount, finalCost: newFinalCost }
        : prev
    );

    try {
      const jobOrderRef = doc(db, 'job_orders', selectedJobOrder.id);
      await updateDoc(jobOrderRef, {
        vatPercentage: combinedRate,
        vat: newVatAmount,
        finalCost: newFinalCost,
      });
    } catch (err) {
      console.error('Error syncing VAT from Accountant Desk Print Preview:', err);
    }
  };

  const saveInvoiceToGeneratedHistory = async (action: 'PDF' | 'Excel' | 'Printed') => {
    if (!selectedJobOrder || !loggedInUser?.businessId) return;
    const nowIso = new Date().toISOString();
    const recordId = sessionHistoryId || `gen-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const sanitizedItems = selectedInvoiceItems.map((item) => {
      const cleanItem: any = { ...item };
      Object.keys(cleanItem).forEach((k) => {
        if (cleanItem[k] === undefined) delete cleanItem[k];
      });
      return cleanItem as JobOrderItem;
    });

    const jobSnapshot: any = {
      id: selectedJobOrder.id,
      jobOrderNumber: selectedJobOrder.jobOrderNumber,
      type: selectedJobOrder.type,
      status: selectedJobOrder.status,
      date: selectedJobOrder.date,
      customerName: selectedJobOrder.customerName || null,
      customerAddress: selectedJobOrder.customerAddress || null,
      customerId: selectedJobOrder.customerId || null,
      contactPerson: invoiceCustomContactPerson || selectedJobOrder.contactPerson || null,
      rentalDays: selectedJobOrder.rentalDays ?? null,
      rentalStartDate: selectedJobOrder.rentalStartDate || null,
      rentalEndDate: selectedJobOrder.rentalEndDate || null,
      rentalCharges: selectedJobOrder.rentalCharges ? JSON.parse(JSON.stringify(selectedJobOrder.rentalCharges)) : [],
      discount: selectedJobOrder.discount ?? 0,
      discountPercentage: selectedJobOrder.discountPercentage ?? 0,
      vat: selectedJobOrder.vat ?? 0,
      vatPercentage: selectedJobOrder.vatPercentage ?? 0,
      finalCost: selectedJobOrder.finalCost ?? 0,
      currency: selectedJobOrder.currency || currency || 'NGN',
      exchangeRate: selectedJobOrder.exchangeRate ?? 1,
      poNumber: invoiceActivePoNumber || selectedJobOrder.poNumber || null,
      headerStyle: (businessProfile?.headerStyle || 'standard') as 'standard' | 'banner',
      items: sanitizedItems,
    };

    const newRecord: GeneratedDocumentRecord = {
      id: recordId,
      type: 'Invoice',
      date: nowIso,
      generatedById: loggedInUser.id || 'unknown',
      generatedByName: loggedInUser.name || 'Accountant',
      documentNumber: customInvoiceNumber || selectedJobOrder.jobOrderNumber,
      items: sanitizedItems,
      totalItemsInJob: selectedJobOrder.items?.length || 0,
      selectedTaxes: selectedTaxesList as any,
      selectedBankAccounts: selectedBankAccounts as any,
      action,
      splitPercentage: (invoiceSplitPercentage && invoiceSplitPercentage > 0 && invoiceSplitPercentage !== 100) ? invoiceSplitPercentage : null,
      poNumber: invoiceActivePoNumber || selectedJobOrder.poNumber || null,
      poSuffix: invoicePoSuffix || null,
      waybillId: invoiceWaybillTrancheId || null,
      waybillNumber: invoiceActiveWaybillNumber || null,
      waybillTrancheSuffix: invoiceWaybillTrancheSuffix || null,
      authorizedSignatory: invoiceAuthorizedSignatory || null,
      authorizedSignatoryTitle: invoiceAuthorizedSignatoryTitle || null,
      signerName: invoiceSignerName || null,
      signerSignatureUrl: invoiceSignerSignatureUrl || null,
      customerSignatory: invoiceCustomerSignatory || null,
      headerStyle: (businessProfile?.headerStyle || 'standard') as 'standard' | 'banner',
      displayCurrency: selectedInvoicePrintCurrency,
      conversionRate: invoicePrintConversion.rate,
      rateDate: selectedJobOrder.rateDate || nowIso,
      isRateLocked: true,
      jobOrderSnapshot: jobSnapshot,
      rentalDays: selectedJobOrder.rentalDays ?? null,
      rentalStartDate: selectedJobOrder.rentalStartDate || null,
      rentalEndDate: selectedJobOrder.rentalEndDate || null,
      rentalCharges: selectedJobOrder.rentalCharges ? JSON.parse(JSON.stringify(selectedJobOrder.rentalCharges)) : [],
      discount: selectedJobOrder.discount ?? 0,
      discountPercentage: selectedJobOrder.discountPercentage ?? 0,
      vat: selectedJobOrder.vat ?? 0,
      vatPercentage: selectedJobOrder.vatPercentage ?? 0,
      finalCost: selectedJobOrder.finalCost ?? 0,
      showSortCode: Boolean(invoiceShowSortCode),
      showSwiftCode: Boolean(invoiceShowSwiftCode),
      showCorrespondingBank: Boolean(invoiceShowCorrespondingBank),
      paymentTerms: invoicePaymentTerms.trim().length > 0 ? invoicePaymentTerms.trim() : null,
      hideInvoicePaymentStatus: Boolean(invoiceHidePaymentStatus),
      hideRentalTotal: Boolean(invoiceHideRentalTotal),
      initiatorName: invoiceInitiatorName || loggedInUser?.name || null,
      initiatorEmail: invoiceInitiatorEmail || loggedInUser?.email || null,
      initiatorPortfolio: invoiceInitiatorPortfolio || null,
    };

    try {
      const existingHistory = selectedJobOrder.generatedHistory || [];
      const existingIdx = existingHistory.findIndex((h) => h.id === recordId);
      let updatedHistory: GeneratedDocumentRecord[];
      if (existingIdx >= 0) {
        updatedHistory = [...existingHistory];
        updatedHistory[existingIdx] = {
          ...updatedHistory[existingIdx],
          ...newRecord,
        };
      } else {
        updatedHistory = [newRecord, ...existingHistory];
      }

      const jobOrderRef = doc(db, 'job_orders', selectedJobOrder.id);
      await updateDoc(jobOrderRef, sanitizeFirestoreData({ generatedHistory: updatedHistory }));
      setSessionHistoryId(recordId);
      setSelectedJobOrder((prev) => (prev && prev.id === selectedJobOrder.id ? { ...prev, generatedHistory: updatedHistory } : prev));
    } catch (error) {
      console.error('Error saving invoice to generatedHistory:', error);
    }
  };

  const handleOpenPrintVoucher = (exp: Request) => {
    setSelectedExpense(exp);
    setSelectedVoucherPrintCurrency(exp.currency || currency || "NGN");
    setVoucherSplitPercentage(100);
    setIsVoucherRequestMode(false);
    setIsVoucherVendorMode(false);
    setIsVoucherCompanionOpen(false);
    setVoucherHeaderStyle(businessProfile?.headerStyle || (businessProfile?.headerBannerUrl ? 'banner' : 'standard'));

    // Requester
    const reqUser = users.find(u => u.id === exp.requestedById) || (exp.createdBy ? users.find(u => u.id === exp.createdBy) : null);
    const reqName = reqUser ? reqUser.name : '';
    setVoucherRequesterSignatory(reqName);
    setVoucherRequesterSignatoryTitle(reqUser?.portfolio || reqUser?.department || 'Requester');
    setVoucherRequesterSignerName(reqName);
    setVoucherRequesterSignatureUrl(reqUser?.signatureUrl || '');

    // Authorizer
    const verbalApproval = (exp.approvals || []).find(a => (a?.userName || '').includes('Verbal Consent'));
    const approverUser = exp.approvedById ? users.find(u => u.id === exp.approvedById) : null;
    const authName = verbalApproval
      ? verbalApproval.userName
      : approverUser
      ? approverUser.name
      : (exp.approvals && exp.approvals.length > 0)
      ? exp.approvals[exp.approvals.length - 1]?.userName || ''
      : '';
    const matchedAuthUser = users.find(u => u.name === authName || u.id === exp.approvedById);
    setVoucherAuthorizerSignatory(authName);
    setVoucherAuthorizerSignatoryTitle(matchedAuthUser?.portfolio || matchedAuthUser?.department || (authName ? 'Authorizer / Approver' : ''));
    setVoucherAuthorizerSignerName(authName);
    setVoucherAuthorizerSignatureUrl(matchedAuthUser?.signatureUrl || '');

    // Received By
    const recUser = exp.receivedById ? users.find(u => u.id === exp.receivedById) : null;
    const recName = exp.receivedByName || recUser?.name || '';
    const matchedRecUser = users.find(u => u.name === recName || u.id === exp.receivedById);
    setVoucherReceivedBySignatory(recName);
    setVoucherReceivedBySignatoryTitle(matchedRecUser?.portfolio || matchedRecUser?.department || (recName ? 'Received By' : ''));
    setVoucherReceivedBySignerName(recName);
    setVoucherReceivedBySignatureUrl(matchedRecUser?.signatureUrl || '');

    setIsPrintVoucherModalOpen(true);
  };

  // Print Window Helper with all styles preserved
  const handlePrintElement = (element: HTMLElement | null, title: string) => {
    if (!element) return;
    printHtmlElement(element, title);
  };

  // Browser Print for Invoice
  const handlePrintInvoice = () => {
    saveInvoiceToGeneratedHistory('Printed');
    handlePrintElement(printContainerRef.current, `Invoice-${customInvoiceNumber || selectedJobOrder?.jobOrderNumber || "Document"}`);
  };

  // Browser Print for Requisition / Voucher
  const handlePrintVoucher = () => {
    handlePrintElement(printVoucherRef.current, `Requisition-${selectedExpense?.purchaseOrderNumber || selectedExpense?.id || "Document"}`);
  };

  // Multi-page A4 PDF Generation matching job-orders/page.tsx
  const handleDownloadInvoicePdf = async () => {
    if (!printContainerRef.current || !selectedJobOrder) return;
    setIsGeneratingPdf(true);
    try {
      const content = printContainerRef.current;
      const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });

      await saveInvoiceToGeneratedHistory('PDF');
      pdf.save(`Invoice-${customInvoiceNumber || selectedJobOrder.jobOrderNumber}.pdf`);
      toast({ title: "PDF Downloaded & Saved to History", description: "Official Invoice PDF downloaded and recorded in Generated History." });
    } catch (err: any) {
      console.error("Invoice PDF error:", err);
      toast({ title: "PDF Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Multi-page A4 PDF Generation matching requests/page.tsx
  const handleDownloadVoucherPdf = async () => {
    if (!printVoucherRef.current || !selectedExpense) return;
    setIsGeneratingPdf(true);
    try {
      const content = printVoucherRef.current;
      const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });

      pdf.save(`Requisition-${selectedExpense.purchaseOrderNumber || selectedExpense.id}.pdf`);
      toast({ title: "PDF Downloaded", description: "Official Voucher PDF downloaded successfully." });
    } catch (err: any) {
      console.error("Voucher PDF error:", err);
      toast({ title: "PDF Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Excel Download for Requisition / Voucher matching requests/page.tsx
  const handleGenerateVoucherExcel = () => {
    if (!printVoucherRef.current || !selectedExpense) return;
    setIsGeneratingExcel(true);
    try {
      const content = printVoucherRef.current.innerHTML;
      const excelHeader = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Requisition</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
          <style>
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid black; padding: 5px; }
            .no-border { border: none; }
          </style>
        </head>
        <body>${content}</body>
        </html>
      `;
      const blob = new Blob([excelHeader], { type: "application/vnd.ms-excel" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Requisition-${selectedExpense.purchaseOrderNumber || selectedExpense.id}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({ title: "Excel Downloaded", description: "Your voucher has been exported to Excel." });
    } catch (e: any) {
      console.error("Excel generation error", e);
      toast({ title: "Excel Export Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsGeneratingExcel(false);
    }
  };

  // Excel Download for Invoice matching job-orders/page.tsx
  const handleGenerateInvoiceExcel = () => {
    if (!printContainerRef.current || !selectedJobOrder) return;
    setIsGeneratingExcel(true);
    try {
      const content = printContainerRef.current.innerHTML;
      const excelHeader = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Invoice</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
          <style>
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid black; padding: 5px; }
            .no-border { border: none; }
          </style>
        </head>
        <body>${content}</body>
        </html>
      `;
      const blob = new Blob([excelHeader], { type: "application/vnd.ms-excel" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Invoice-${customInvoiceNumber || selectedJobOrder.jobOrderNumber}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      saveInvoiceToGeneratedHistory('Excel');
      toast({ title: "Excel Downloaded & Saved to History", description: "Your invoice has been exported to Excel and saved in Generated History." });
    } catch (e: any) {
      console.error("Excel generation error", e);
      toast({ title: "Excel Export Failed", description: e.message, variant: "destructive" });
    } finally {
      setIsGeneratingExcel(false);
    }
  };

  // =========================================================================
  // DERIVED LISTS & DATA
  // =========================================================================
  const allInvoices = useMemo(() => {
    return (jobOrders || [])
      .filter((jo) => Boolean(jo.isDeskItem) === true)
      .map((jo) => {
        const joCurrency = jo.currency || currency;
        const total =
          jo.finalCost && jo.finalCost > 0
            ? jo.finalCost
            : (jo.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
        const amountPaid = (jo.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        const balanceDue = Math.max(0, total - amountPaid);
        const isPaid = jo.paymentStatus === "Fully Paid" || (amountPaid >= total && total > 0);
        const isPartiallyPaid = !isPaid && amountPaid > 0;
        // CRUCIAL: An invoice is only treated and can only vanish if it is FULLY PAID with 0 balance due!
        const isTreated = (jo.isTreated === true || isPaid) && balanceDue <= 0;
        const daysSinceJob = differenceInDays(new Date(), new Date(jo.date || new Date()));

        // Converted Base Amounts:
        const baseTotalConv = convertToBaseCurrency(total, joCurrency, currency, exchangeRates, jo.exchangeRate);
        const baseTotal = baseTotalConv.baseAmount;
        const baseAmountPaid = (jo.payments || []).reduce((acc, p) => {
          const conv = convertToBaseCurrency(Number(p.amount) || 0, p.currency || joCurrency, currency, exchangeRates, p.exchangeRate || jo.exchangeRate);
          return acc + conv.baseAmount;
        }, 0);
        const baseBalanceDue = Math.max(0, baseTotal - baseAmountPaid);

        // 48-Hour Auto-Vanish Calculation
        const closedTime = jo.treatedAt
          ? new Date(jo.treatedAt).getTime()
          : (isTreated && jo.date ? new Date(jo.date).getTime() : 0);
        const hoursSinceClosed = isTreated && closedTime > 0 ? (Date.now() - closedTime) / (1000 * 60 * 60) : 0;
        const isVanished = isTreated && hoursSinceClosed > 48;
        const hoursRemaining = isTreated ? Math.max(0, Math.ceil(48 - hoursSinceClosed)) : null;

        return {
          ...jo,
          computedTotal: total,
          amountPaid,
          balanceDue,
          baseTotal,
          baseAmountPaid,
          baseBalanceDue,
          isPaid,
          isPartiallyPaid,
          isTreated,
          daysSinceJob,
          hoursSinceClosed,
          hoursRemaining,
          isVanished,
        };
      })
      .filter((inv) => !inv.isVanished); // Vanishes permanently from Accountant Desk after 48h ONLY if fully paid
  }, [jobOrders, currency, exchangeRates]);

  const filteredInvoices = useMemo(() => {
    return allInvoices.filter((inv) => {
      if (invoiceStatusFilter === "AWAITING_ALERT" && (inv.isTreated || inv.isPaid || inv.isPartiallyPaid)) return false;
      if (invoiceStatusFilter === "PARTIAL" && !inv.isPartiallyPaid) return false;
      if (invoiceStatusFilter === "PAID" && !inv.isTreated && !inv.isPaid) return false;
      if (invoiceStatusFilter === "RENTAL" && inv.type !== "Rental") return false;

      const isImported = inv.deskOrigin === "REGISTRY_IMPORT";
      if (invoiceSourceFilter === "ACCOUNTANT_DESK" && isImported) return false;
      if (invoiceSourceFilter === "REGISTRY_IMPORT" && !isImported) return false;

      if (invoiceSearch.trim()) {
        const query = invoiceSearch.toLowerCase();
        const customerMatch = (inv.customerName || "").toLowerCase().includes(query);
        const jobNoMatch = (inv.jobOrderNumber || "").toLowerCase().includes(query);
        const descMatch = (inv.items || []).some((i) => (i?.description || "").toLowerCase().includes(query));
        return customerMatch || jobNoMatch || descMatch;
      }
      return true;
    });
  }, [allInvoices, invoiceStatusFilter, invoiceSourceFilter, invoiceSearch]);

  const allVerbalExpenses = useMemo(() => {
    return (requests || [])
      .filter((r) => {
        // If explicitly removed or dismissed from desk, exclude it
        if (r.isDeskItem === false) return false;
        const isDeskRecord =
          Boolean(r.isDeskItem) === true ||
          (r?.description || "").includes("[PENDING VERBAL APPROVAL]") ||
          (r?.description || "").includes("[FAST REQUEST FULFILLED]");
        return isDeskRecord;
      })
      .map((r) => {
        const effectiveCurrency = r.currency || (r.jobOrderId ? jobOrders.find((j) => j.id === r.jobOrderId)?.currency : undefined) || currency || 'NGN';
        const effectiveRate = r.exchangeRate || (r.jobOrderId ? jobOrders.find((j) => j.id === r.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[effectiveCurrency]) || 1;
        const total =
          r.totalCost || (r.items || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
        const amountPaid = (r.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        const balanceDue = Math.max(0, total - amountPaid);
        const isFromStockReq =
          r.requestAssociation === "FROM_STOCK" ||
          r.jobOrderId === "FROM_STOCK" ||
          Boolean(r.isStockRequisition);
        const isFullyPaid = isFromStockReq || r.paymentStatus === "Fully Paid" || (amountPaid >= total && total > 0);
        const isPartiallyPaid = !isFullyPaid && !isFromStockReq && amountPaid > 0;
        const isCompletedStatus = (r.status as any) === "Completed";
        const isFullyApproved = r.status === "Approved" || isCompletedStatus;
        // A request is treated/closed only when status is "Completed", OR when explicitly isTreated is true AND confirmed received.
        // If isTreated is explicitly false, or status is "Approved" (re-opened/re-edited), it remains active in the desk phases.
        const isConfirmedReceived = Boolean(r.receivedByName || r.isReceived || isCompletedStatus);
        const isTreated = r.isTreated === false ? false : (
          isCompletedStatus ||
          (Boolean(r.isTreated) && isConfirmedReceived) ||
          (isFromStockReq
            ? (isCompletedStatus && isConfirmedReceived)
            : (isCompletedStatus && isFullyPaid && balanceDue <= 0 && isConfirmedReceived))
        );

        // Converted Base Amounts:
        const baseTotalConv = isFromStockReq
          ? { baseAmount: 0 }
          : convertToBaseCurrency(total, effectiveCurrency, currency, exchangeRates, effectiveRate);
        const baseTotal = baseTotalConv.baseAmount;
        const baseAmountPaid = isFromStockReq
          ? 0
          : (r.payments || []).reduce((acc, p) => {
              const pCurr = p.currency || effectiveCurrency;
              const pRate = p.exchangeRate || effectiveRate;
              const conv = convertToBaseCurrency(Number(p.amount) || 0, pCurr, currency, exchangeRates, pRate);
              return acc + conv.baseAmount;
            }, 0);
        const baseBalanceDue = isFromStockReq ? 0 : Math.max(0, baseTotal - baseAmountPaid);

        // 48-Hour Auto-Vanish Calculation
        const closedTime = r.treatedAt
          ? new Date(r.treatedAt).getTime()
          : (isTreated && r.date ? new Date(r.date).getTime() : 0);
        const hoursSinceClosed = isTreated && closedTime > 0 ? (Date.now() - closedTime) / (1000 * 60 * 60) : 0;
        const isVanished = isTreated && hoursSinceClosed > 48;
        const hoursRemaining = isTreated ? Math.max(0, Math.ceil(48 - hoursSinceClosed)) : null;

        const requesterUser = r.requestedById ? users.find((u) => u.id === r.requestedById) : null;
        const creatorUser = r.createdBy ? users.find((u) => u.id === r.createdBy) : null;
        const requesterName = requesterUser?.name || (r as any).requesterName || (r as any).requestFor || (r.requestedById && r.requestedById !== "NONE" ? r.requestedById : "") || "Nobody";
        const createdByName = creatorUser?.name || (r as any).createdByName || (r.createdBy && r.createdBy !== "NONE" ? r.createdBy : "") || "";

        return {
          ...r,
          requesterName,
          requestFor: requesterName,
          createdByName,
          currency: effectiveCurrency,
          exchangeRate: effectiveRate,
          computedTotal: total,
          amountPaid,
          balanceDue,
          baseTotal,
          baseAmountPaid,
          baseBalanceDue,
          isFullyPaid,
          isPartiallyPaid,
          isTreated,
          hoursSinceClosed,
          hoursRemaining,
          isVanished,
        };
      })
      .filter((exp) => !exp.isVanished); // Vanishes permanently from Accountant Desk after 48h ONLY if fully paid
  }, [requests, jobOrders, currency, exchangeRates, users]);

  const filteredExpenses = useMemo(() => {
    return allVerbalExpenses.filter((exp) => {
      const isFromStockReq =
        exp.requestAssociation === "FROM_STOCK" ||
        exp.jobOrderId === "FROM_STOCK" ||
        Boolean(exp.isStockRequisition);
      const hasPayments = (exp.payments && exp.payments.length > 0) || exp.isDisbursed;

      if (expenseStatusFilter === "PENDING" && (exp.isTreated || (exp.status !== "Pending" && exp.status !== "For Review"))) return false;
      if (expenseStatusFilter === "AWAITING_DISBURSAL" && (exp.isTreated || exp.status !== "Approved" || isFromStockReq || hasPayments)) return false;
      if (expenseStatusFilter === "AWAITING_RECEIPT" && (exp.isTreated || exp.status !== "Approved" || isFromStockReq || !hasPayments || exp.receivedByName || exp.isReceived)) return false;
      if (expenseStatusFilter === "PARTIAL" && !exp.isPartiallyPaid) return false;
      if (expenseStatusFilter === "CLOSED" && !exp.isTreated) return false;

      const isImported =
        exp.deskOrigin === "REGISTRY_IMPORT" ||
        (!exp.deskOrigin &&
          !exp.description?.includes("[PENDING VERBAL APPROVAL]") &&
          !exp.description?.includes("[FAST REQUEST FULFILLED]") &&
          !(exp.approvals || []).some((a) => (a?.userName || "").toLowerCase().includes("verbal")));

      if (expenseSourceFilter === "ACCOUNTANT_DESK" && isImported) return false;
      if (expenseSourceFilter === "REGISTRY_IMPORT" && !isImported) return false;

      if (expenseSearch.trim()) {
        const query = expenseSearch.toLowerCase();
        const descMatch = (exp.description || "").toLowerCase().includes(query);
        const vendorMatch = (exp.vendorName || "").toLowerCase().includes(query);
        const reqMatch = (exp.requesterName || "").toLowerCase().includes(query) || (exp.createdByName || "").toLowerCase().includes(query);
        const poMatch = (exp.purchaseOrderNumber || "").toLowerCase().includes(query);
        return descMatch || vendorMatch || reqMatch || poMatch;
      }
      return true;
    });
  }, [allVerbalExpenses, expenseStatusFilter, expenseSourceFilter, expenseSearch]);

  const pendingApprovalRequests = useMemo(() => {
    return allVerbalExpenses
      .filter((r) => (r.status === "Pending" || r.status === "For Review") && !r.isTreated)
      .map((r) => {
        const daysPending = differenceInDays(new Date(), new Date(r.date || new Date()));
        const requester = users.find((u) => u.id === r.requestedById)?.name || "Staff";
        return {
          ...r,
          daysPending,
          requesterName: requester,
        };
      });
  }, [allVerbalExpenses, users]);

  const filteredPendingRequests = useMemo(() => {
    return pendingApprovalRequests.filter((req) => {
      if (!alertSearch.trim()) return true;
      const q = alertSearch.toLowerCase();
      const poMatch = (req.purchaseOrderNumber || "").toLowerCase().includes(q);
      const vendorMatch = (req.vendorName || "").toLowerCase().includes(q);
      const descMatch = (req.description || "").toLowerCase().includes(q);
      const userMatch = (req.requesterName || "").toLowerCase().includes(q);
      return poMatch || vendorMatch || descMatch || userMatch;
    });
  }, [pendingApprovalRequests, alertSearch]);

  const filteredPendingInvoices = useMemo(() => {
    return allInvoices
      .filter((i) => !i.isPaid && !i.isTreated)
      .filter((inv) => {
        if (!alertSearch.trim()) return true;
        const q = alertSearch.toLowerCase();
        const jobNoMatch = (inv.jobOrderNumber || "").toLowerCase().includes(q);
        const customerMatch = (inv.customerName || "").toLowerCase().includes(q);
        const descMatch = (inv.items || []).some((i) => (i?.description || "").toLowerCase().includes(q));
        return jobNoMatch || customerMatch || descMatch;
      });
  }, [allInvoices, alertSearch]);

  // Selectable Existing Job Orders for Import Modal
  const selectableJobOrders = useMemo(() => {
    return (jobOrders || []).filter((job) => {
      if (existingJobOrderStatusFilter === "PENDING_IN_PROGRESS" && job.status === "Completed") return false;
      if (existingJobOrderStatusFilter === "COMPLETED" && job.status !== "Completed") return false;

      if (existingJobOrderSearch.trim()) {
        const q = existingJobOrderSearch.toLowerCase();
        const numMatch = (job.jobOrderNumber || "").toLowerCase().includes(q);
        const custMatch = (job.customerName || "").toLowerCase().includes(q);
        const remarkMatch = (job.generalRemark || "").toLowerCase().includes(q);
        const itemMatch = (job.items || []).some((it) => (it?.description || "").toLowerCase().includes(q));
        return numMatch || custMatch || remarkMatch || itemMatch;
      }
      return true;
    });
  }, [jobOrders, existingJobOrderStatusFilter, existingJobOrderSearch]);

  // Selectable Existing Requests for Import Modal
  const selectableRequests = useMemo(() => {
    return (requests || []).filter((req) => {
      if (existingRequestStatusFilter === "PENDING" && req.status !== "Pending") return false;
      if (existingRequestStatusFilter === "APPROVED" && req.status !== "Approved") return false;
      if (existingRequestStatusFilter === "COMPLETED" && req.status !== "Completed") return false;

      if (existingRequestSearch.trim()) {
        const q = existingRequestSearch.toLowerCase();
        const poMatch = (req.purchaseOrderNumber || "").toLowerCase().includes(q);
        const vendorMatch = (req.vendorName || "").toLowerCase().includes(q);
        const descMatch = (req.description || "").toLowerCase().includes(q);
        const requesterName = users.find((u) => u.id === req.requestedById)?.name || "";
        const requesterMatch = requesterName.toLowerCase().includes(q);
        const itemMatch = (req.items || []).some((it) => ((it as any).description || it?.name || "").toLowerCase().includes(q));
        return poMatch || vendorMatch || descMatch || requesterMatch || itemMatch;
      }
      return true;
    });
  }, [requests, users, existingRequestStatusFilter, existingRequestSearch]);

  const stats = useMemo(() => {
    const activeInvoices = allInvoices.filter((i) => !i.isTreated && !i.isPaid);
    const recentConfirmedInvoices = allInvoices.filter((i) => i.isTreated || i.isPaid);

    const activeExpenses = allVerbalExpenses.filter((e) => !e.isTreated);
    const recentClosedExpenses = allVerbalExpenses.filter((e) => e.isTreated);

    const pendingInvoices = allInvoices.filter((i) => !i.isPaid && !i.isTreated);
    const pendingInvoicesCount = pendingInvoices.length;
    const pendingInvoicesValue = pendingInvoices.reduce((acc, i) => acc + (i.baseBalanceDue !== undefined ? i.baseBalanceDue : (i.baseTotal || 0)), 0);

    const pendingRequests = allVerbalExpenses
      .filter((r) => (r.status === "Pending" || r.status === "For Review") && !r.isTreated);
    const pendingRequestsCount = pendingRequests.length;
    const pendingRequestsValue = pendingRequests.reduce((acc, r) => acc + (r.baseTotal || 0), 0);

    const totalAlertsFollowUpCount = pendingInvoicesCount + pendingRequestsCount;
    const totalAlertsFollowUpValue = pendingInvoicesValue + pendingRequestsValue;

    const paidInvoices = allInvoices.filter((i) => i.isPaid);
    const paidRevenue = paidInvoices.reduce((acc, i) => acc + (i.baseTotal || 0), 0);

    const totalVerbalExpensesValue = activeExpenses.reduce((acc, e) => acc + (e.baseTotal || 0), 0);

    // Confirmed Paid Expenses calculation
    const paidExpenses = allVerbalExpenses.filter(
      (e) => e.isTreated || e.isFullyPaid || ((e.amountPaid && e.amountPaid > 0) || (e.baseAmountPaid && e.baseAmountPaid > 0))
    );
    const paidExpensesCount = paidExpenses.length;
    const paidExpensesValue = allVerbalExpenses.reduce((acc, e) => {
      if ((e.baseAmountPaid || 0) > 0) return acc + (e.baseAmountPaid || 0);
      if (e.isTreated || e.isFullyPaid || (e.status === "Approved" && e.paymentStatus === "Fully Paid")) {
        return acc + (e.baseTotal || 0);
      }
      return acc;
    }, 0);

    return {
      totalInvoicesCount: allInvoices.length,
      activeInvoicesCount: activeInvoices.length,
      recentConfirmedInvoicesCount: recentConfirmedInvoices.length,
      treatedInvoicesCount: recentConfirmedInvoices.length,
      activeExpensesCount: activeExpenses.length,
      recentClosedExpensesCount: recentClosedExpenses.length,
      treatedExpensesCount: recentClosedExpenses.length,
      totalInvoicesValue: allInvoices.reduce((acc, i) => acc + (i.baseTotal || 0), 0),
      activeInvoicesValue: activeInvoices.reduce((acc, i) => acc + (i.baseTotal || 0), 0),
      pendingAlertsCount: totalAlertsFollowUpCount,
      pendingInvoicesCount,
      pendingInvoicesValue,
      pendingRequestsCount,
      pendingRequestsValue,
      totalAlertsFollowUpCount,
      totalAlertsFollowUpValue,
      paidRevenue,
      paidExpensesValue,
      paidExpensesCount,
      totalVerbalExpensesValue,
      netDiscrepancy: paidRevenue - totalVerbalExpensesValue,
    };
  }, [allInvoices, allVerbalExpenses]);

  // Boss Bank Alert Inquiry / Payment Reconciliation Message
  const bossInquiryMessage = useMemo(() => {
    if (!selectedJobOrder) return "";
    const total =
      selectedJobOrder.finalCost && selectedJobOrder.finalCost > 0
        ? selectedJobOrder.finalCost
        : (selectedJobOrder.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
    const dateFormatted = selectedJobOrder.date
      ? format(new Date(selectedJobOrder.date), "dd MMM yyyy")
      : "recent";
    const amountPaid = (selectedJobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const balanceDue = Math.max(0, total - amountPaid);
    const isPaid = selectedJobOrder.paymentStatus === "Fully Paid" || (selectedJobOrder as any).isTreated === true || (amountPaid >= total && total > 0);
    const isPartial = !isPaid && amountPaid > 0;
    const joCurr = selectedJobOrder.currency || currency;
    const joSym = getCurrencySymbol(joCurr);

    if (isPaid) {
      return `Good day Admin / Boss. This is to inform you that payment for Invoice #${selectedJobOrder.jobOrderNumber || selectedJobOrder.id} from ${selectedJobOrder.customerName} in the sum of ${joSym} ${total.toLocaleString()} has been confirmed received and the invoice has now been successfully reconciled with our accounting records. Thank you!`;
    }

    if (isPartial) {
      return `Good day Boss. Following up on Invoice #${selectedJobOrder.jobOrderNumber || selectedJobOrder.id} for ${selectedJobOrder.customerName}: Total Billed: ${joSym} ${total.toLocaleString()}, Part Payment Received: ${joSym} ${amountPaid.toLocaleString()}, Outstanding Balance: ${joSym} ${balanceDue.toLocaleString()}. Please kindly verify when you receive the bank credit alert for the balance so I can balance the accounts. Thank you!`;
    }

    return `Good day Boss. Please kindly verify if you received the bank credit alert for Invoice #${selectedJobOrder.jobOrderNumber || selectedJobOrder.id} from ${selectedJobOrder.customerName} in the sum of ${joSym} ${total.toLocaleString()}. The job was delivered on ${dateFormatted}. Please confirm so I can issue their receipt and balance the accounts. Thank you!`;
  }, [selectedJobOrder, currency]);

  // Fast Invoice Share Prompt (WhatsApp / Internal Chat / Copy)
  const invoiceShareMessage = useMemo(() => {
    const inv = invoiceToShare || selectedJobOrder;
    if (!inv) return "";
    const total =
      inv.finalCost && inv.finalCost > 0
        ? inv.finalCost
        : (inv.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
    const dateFormatted = inv.date
      ? format(new Date(inv.date), "dd MMM yyyy")
      : "today";
    const amountPaid = (inv.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const balanceDue = Math.max(0, total - amountPaid);
    const isPaid = inv.paymentStatus === "Fully Paid" || (inv as any).isTreated === true || (amountPaid >= total && total > 0);
    const isPartial = !isPaid && amountPaid > 0;
    const invCurr = inv.currency || currency || "NGN";
    const invRate = inv.exchangeRate || (exchangeRates && exchangeRates[invCurr]) || 1;
    const isForeign = invCurr !== currency;
    const invSym = getCurrencySymbol(invCurr);
    const baseSym = getCurrencySymbol(currency);
    const formatAmount = (amt: number) => {
      const formatted = `${invSym} ${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      if (!isForeign) return formatted;
      const conv = convertToBaseCurrency(amt, invCurr, currency, exchangeRates, invRate);
      return `${formatted} (≈ ${baseSym} ${conv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
    };

    if (isPaid) {
      return (
        `*INVOICE PAYMENT RECONCILIATION NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `This is to inform you that payment for Invoice *#${inv.jobOrderNumber || inv.id}* from *${inv.customerName}* in the sum of *${formatAmount(total)}* has been confirmed received.\n\n` +
        `The invoice has now been successfully reconciled with our accounting records and closed out.\n\n` +
        `Thank you!`
      );
    } else if (isPartial) {
      return (
        `*INVOICE PART PAYMENT NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `Invoice *#${inv.jobOrderNumber || inv.id}* for *${inv.customerName}* has received a part payment installment:\n` +
        `*Total Billed:* ${formatAmount(total)}\n` +
        `*Amount Paid to Date:* ${formatAmount(amountPaid)}\n` +
        `*Remaining Balance Due:* ${formatAmount(balanceDue)}\n` +
        `*Scope / Description:* ${(inv as any).description || inv.generalRemark || (inv.items && inv.items[0]?.description) || "Delivered Workshop Job"}\n` +
        `*Date:* ${dateFormatted}\n\n` +
        `Kindly verify when you receive the bank credit alert for the outstanding balance so I can reconcile the payment in our records.\n\n` +
        `Thank you!`
      );
    } else {
      return (
        `*INVOICE & JOB ORDER NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `Invoice *#${inv.jobOrderNumber || inv.id}* has been issued for *${inv.customerName}*.\n` +
        `*Amount:* ${formatAmount(total)}\n` +
        `*Description:* ${(inv as any).description || inv.generalRemark || (inv.items && inv.items[0]?.description) || "Delivered Workshop Job"}\n` +
        `*Date:* ${dateFormatted}\n\n` +
        `Kindly verify when you receive the bank credit alert so I can reconcile the payment in our records.\n\n` +
        `Thank you!`
      );
    }
  }, [invoiceToShare, selectedJobOrder, currency, exchangeRates]);

  // Fast Request / Verbal Request Share Prompt (WhatsApp / Internal Chat / Copy)
  const expenseShareMessage = useMemo(() => {
    const exp = expenseToShare || selectedExpense;
    if (!exp) return "";
    const total =
      exp.totalCost && exp.totalCost > 0
        ? exp.totalCost
        : (exp.items || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
    const amountPaid = (exp.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const balanceDue = Math.max(0, total - amountPaid);
    const isFullyPaid = exp.paymentStatus === "Fully Paid" || (amountPaid >= total && total > 0);
    const isPartial = !isFullyPaid && amountPaid > 0;
    const isPending = (exp.status === "Pending" || exp.status === "For Review") && !isPartial && !exp.isTreated;
    const poNum = exp.purchaseOrderNumber || exp.id.substring(0, 8);
    const dateFormatted = exp.date
      ? format(new Date(exp.date), "dd MMM yyyy")
      : "today";
    const cleanDesc = exp.description
      ?.replace(/\[PENDING VERBAL APPROVAL\]/gi, "")
      ?.replace(/\[VERBAL DISBURSAL\]/gi, "")
      ?.replace(/\[PENDING FAST REQUEST\]/gi, "")
      ?.replace(/\[FAST REQUEST FULFILLED\]/gi, "")
      ?.replace(/\[FAST REQUEST PARTIALLY FULFILLED\]/gi, "")
      ?.trim();

    const expCurr = exp.currency || (exp.jobOrderId ? jobOrders.find((j) => j.id === exp.jobOrderId)?.currency : undefined) || currency || "NGN";
    const expRate = exp.exchangeRate || (exp.jobOrderId ? jobOrders.find((j) => j.id === exp.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[expCurr]) || 1;
    const isForeign = expCurr !== currency;
    const expSym = getCurrencySymbol(expCurr);
    const baseSym = getCurrencySymbol(currency);
    const formatAmount = (amt: number) => {
      const formatted = `${expSym} ${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      if (!isForeign) return formatted;
      const conv = convertToBaseCurrency(amt, expCurr, currency, exchangeRates, expRate);
      return `${formatted} (≈ ${baseSym} ${conv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`;
    };

    // Determine who is requesting for (the actual requester)
    const requesterUser = users.find((u) => u.id === exp.requestedById);
    const requesterName = requesterUser?.name || (exp as any).requesterName || "Staff";

    // Determine the person that requested on behalf of the person (the creator / submitter)
    const creatorUser = exp.createdBy ? users.find((u) => u.id === exp.createdBy) : null;
    const creatorName = creatorUser?.name;
    const isRequestedOnBehalf = Boolean(
      creatorName &&
      exp.createdBy &&
      exp.createdBy !== exp.requestedById &&
      creatorName.toLowerCase() !== requesterName.toLowerCase()
    );

    const requesterLines = isRequestedOnBehalf
      ? `*Requested For (Requester):* ${requesterName}\n*Requested On Behalf By:* ${creatorName}\n`
      : `*Requested By (Requester):* ${requesterName}\n`;

    const isNonCurrentAsset =
      exp.requestAssociation === "NON_CURRENT_ASSET" ||
      exp.expenditureType === "CAPEX" ||
      exp.expenseCategoryId === "MANUAL_ASSET" ||
      exp.expenseCategoryName?.toLowerCase().includes("non-current asset");
    const isForStock =
      !isNonCurrentAsset &&
      (exp.requestAssociation === "FOR_STOCK" ||
        (!exp.requestAssociation && (exp.jobOrderId === "FOR_STOCK" || Boolean(exp.isPurchaseForStock))));
    const isFromStock =
      !isNonCurrentAsset &&
      !isForStock &&
      (exp.requestAssociation === "FROM_STOCK" ||
        (!exp.requestAssociation && (exp.jobOrderId === "FROM_STOCK" || Boolean(exp.isStockRequisition))));
    const hasLinkedJob = Boolean(
      !isNonCurrentAsset &&
        !isForStock &&
        exp.jobOrderId &&
        exp.jobOrderId !== "FROM_STOCK" &&
        exp.jobOrderId !== "FOR_STOCK" &&
        exp.jobOrderId !== "NON_CURRENT_ASSET" &&
        exp.jobOrderId !== "GENERAL_EXPENSE"
    );
    const linkedJob = hasLinkedJob ? jobOrders.find((j) => j.id === exp.jobOrderId) : null;
    const reqAssocDisplay = isNonCurrentAsset
      ? "Non-Current Asset (Fixed Asset / CAPEX)"
      : isForStock
      ? "For Stock (Restocking)"
      : isFromStock
      ? "From Stock (Internal Issue)"
      : "General Expenses";
    const jobOrderLine = linkedJob ? `*Job Order:* #${linkedJob.jobOrderNumber || linkedJob.id} - ${linkedJob.customerName}\n` : "";
    const assocBlock = `*Request Association:* ${reqAssocDisplay}\n` + jobOrderLine;

    const itemsList = isFromStock
      ? (exp.items || [])
          .map((it) => {
            const isIssued = exp.status === "Completed" || it.utilizedQuantity !== undefined;
            const qtyIssued = it.utilizedQuantity !== undefined ? it.utilizedQuantity : (exp.status === "Completed" ? (it.quantity || 1) : 0);
            return `  • ${it.name} (Qty Requested: ${it.quantity || 1}, Qty Issued: ${isIssued ? qtyIssued : "0 (Pending)"})`;
          })
          .join("\n")
      : isForStock
      ? (exp.items || [])
          .map((it) => {
            const isStockedIn = Boolean(exp.isMovedToInventory || exp.status === "Completed");
            const qtyStockedIn = isStockedIn ? (it.inspectedQuantity ?? it.utilizedQuantity ?? it.quantity ?? 1) : 0;
            return `  • ${it.name} (Qty Requested: ${it.quantity || 1}, Qty Stocked In: ${isStockedIn ? qtyStockedIn : "0 (Pending)"} @ ${expSym} ${(it.price || 0).toLocaleString()}${isForeign ? ` (≈ ${baseSym} ${convertToBaseCurrency(it.price || 0, expCurr, currency, exchangeRates, expRate).baseAmount.toLocaleString()})` : ""})`;
          })
          .join("\n")
      : "";
    const itemsBlock = itemsList
      ? (isFromStock ? `*Items Requested from Stock:*\n${itemsList}\n` : `*Items to Restock:*\n${itemsList}\n`)
      : "";

    if (isFromStock) {
      if (isPending) {
        return (
          `*STOCK ISSUE REQUEST APPROVAL NOTIFICATION*\n` +
          `Hello Admin / Boss,\n\n` +
          `This is to inform you of an internal stock issue request that has been documented and requires your approval:\n\n` +
          `*Request / PO:* #${poNum}\n` +
          requesterLines +
          assocBlock +
          `*Payee / Vendor:* —\n` +
          `*Amount:* —\n` +
          itemsBlock +
          `*Purpose / Description:* ${cleanDesc || "Requisition from Warehouse Stock"}\n` +
          `*Date:* ${dateFormatted}\n\n` +
          `Kindly review and provide your approval so these items can be issued from stock.\n\n` +
          `Thank you!`
        );
      } else {
        return (
          `*STOCK ISSUE REQUEST FULFILLMENT NOTIFICATION*\n` +
          `Hello Admin / Boss,\n\n` +
          `This is to inform you that the stock issue request (*#${poNum}*) that was approved by you has now been fulfilled:\n\n` +
          `*Request / PO:* #${poNum}\n` +
          requesterLines +
          assocBlock +
          `*Payee / Vendor:* —\n` +
          `*Amount:* —\n` +
          itemsBlock +
          `*Details:* ${cleanDesc || "Stock Items Issued"}\n` +
          `*Date Fulfilled:* ${dateFormatted}\n\n` +
          `These items have been issued from warehouse stock and documented in our records.\n\n` +
          `Thank you!`
        );
      }
    }

    if (isPending) {
      return (
        `*VERBAL REQUEST APPROVAL NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `This is to inform you of a request that has been documented and requires your approval:\n\n` +
        `*Request / PO:* #${poNum}\n` +
        requesterLines +
        assocBlock +
        `*Payee / Vendor:* ${exp.vendorName || "Various"}\n` +
        `*Amount:* ${formatAmount(total)}\n` +
        itemsBlock +
        `*Purpose / Description:* ${cleanDesc || (isForStock ? "Restock Warehouse Stock" : "Fast Verbal Request")}\n` +
        `*Date:* ${dateFormatted}\n\n` +
        `Kindly review and provide your approval so this request can be fulfilled and processed.\n\n` +
        `Thank you!`
      );
    } else if (isPartial) {
      return (
        `*VERBAL REQUEST PARTIAL FULFILLMENT NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `This is to inform you that a part payment / installment has been approved and disbursed for request (*#${poNum}*):\n\n` +
        `*Request / PO:* #${poNum}\n` +
        requesterLines +
        assocBlock +
        `*Payee / Vendor:* ${exp.vendorName || "Various"}\n` +
        `*Total Requested:* ${formatAmount(total)}\n` +
        `*Disbursed to Date:* ${formatAmount(amountPaid)}\n` +
        `*Remaining Balance Undisbursed:* ${formatAmount(balanceDue)}\n` +
        `*Payment Method:* ${(exp.payments && exp.payments[exp.payments.length - 1]?.method) || "Bank Transfer"}\n` +
        `*Details:* ${cleanDesc || "Part Payment Disbursed"}\n` +
        `*Date:* ${dateFormatted}\n\n` +
        `This request remains active on the Accountant Desk until fully disbursed.\n\n` +
        `Thank you!`
      );
    } else {
      return (
        `*VERBAL REQUEST FULFILLMENT NOTIFICATION*\n` +
        `Hello Admin / Boss,\n\n` +
        `This is to inform you that the request (*#${poNum}*) that was approved by you has now been fully fulfilled:\n\n` +
        `*Request / PO:* #${poNum}\n` +
        requesterLines +
        assocBlock +
        `*Payee / Vendor:* ${exp.vendorName || "Various"}\n` +
        `*Amount Settled:* ${formatAmount(total)}\n` +
        `*Payment Method:* ${(exp.payments && exp.payments[0]?.method) || "Bank Transfer"}\n` +
        `*Details:* ${cleanDesc || "Request Fulfilled"}\n` +
        `*Date Fulfilled:* ${dateFormatted}\n\n` +
        `This request has been successfully fulfilled, completed, and documented in our accounting records.\n\n` +
        `Thank you!`
      );
    }
  }, [expenseToShare, selectedExpense, currency, users, jobOrders, exchangeRates]);


  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Accountant Workflow Desk</h1>
            <Badge variant="secondary" className="bg-primary/10 text-primary font-semibold text-xs py-0.5">
              One-Man Squad Hub
            </Badge>
            {accountantWorkflowNotificationCount > 0 && (
              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-xs py-0.5 shadow-xs" title="Payment credit alerts and approval alerts awaiting follow-up">
                <Clock className="h-3 w-3 mr-1 text-amber-600 animate-pulse" />
                {accountantWorkflowNotificationCount} Alerts Follow Up
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm md:text-base">
            Execute fast-track Job Order invoicing, log verbal requests given through word of mouth, and manage full lifecycle dispatching and reconciliation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => setIsSelectExistingJobOrderModalOpen(true)}
            variant="outline"
            className="gap-0 lg:gap-2 border-blue-200 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300"
            title="Existing Job Order"
          >
            <FolderOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="hidden lg:inline">Existing Job Order</span>
          </Button>
          <Button onClick={handleOpenInvoiceModal} className="gap-0 lg:gap-2 shadow-sm" title="Create Invoice & Job Order">
            <PlusCircle className="h-4 w-4" />
            <span className="hidden lg:inline">Create Invoice & Job Order</span>
          </Button>
          <Button
            onClick={() => setIsSelectExistingRequestModalOpen(true)}
            variant="outline"
            className="gap-0 lg:gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
            title="Existing Request"
          >
            <FolderOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">Existing Request</span>
          </Button>
          <Button onClick={handleOpenVerbalExpenseModal} variant="outline" className="gap-0 lg:gap-2 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300" title="New Fast Request">
            <Fuel className="h-4 w-4 text-rose-500" />
            <span className="hidden lg:inline">+ New Fast Request</span>
          </Button>
          <Button
            onClick={() => setIsImportExportModalOpen(true)}
            variant="outline"
            className="gap-0 lg:gap-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
            title="Import & Export Requisitions (Owner & Accountant)"
          >
            <FolderSync className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span className="hidden lg:inline">Import / Export</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Active Invoices</CardTitle>
            <Briefcase className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeInvoicesCount}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Active: <span className="font-medium text-foreground">{currency} {stats.activeInvoicesValue.toLocaleString()}</span> · {stats.recentConfirmedInvoicesCount} confirmed (&lt;48h)
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow border-amber-300/40 bg-amber-500/5">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-amber-800 dark:text-amber-400">
              Alert Follow up
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-900 dark:text-amber-300">
              {stats.totalAlertsFollowUpCount}
            </div>
            <p className="text-xs text-amber-800/80 dark:text-amber-400/80 mt-1">
              {stats.pendingInvoicesCount} Invoices · {stats.pendingRequestsCount} Requests needing approval
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Active Request</CardTitle>
            <Fuel className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {currency} {stats.totalVerbalExpensesValue.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats.activeExpensesCount} pending approval · {stats.recentClosedExpensesCount} fulfilled (&lt;48h)
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow border-emerald-300/40 bg-emerald-500/5">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
              Confirmed Paid Revenue
            </CardTitle>
            <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-900 dark:text-emerald-300">
              {currency} {stats.paidRevenue.toLocaleString()}
            </div>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-400/80 mt-1">
              Net balance: <span className="font-semibold">{currency} {stats.netDiscrepancy.toLocaleString()}</span>
            </p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow border-emerald-300/40 bg-emerald-500/5">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
              Confirmed Paid Expenses
            </CardTitle>
            <CheckCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-900 dark:text-emerald-300">
              {currency} {stats.paidExpensesValue.toLocaleString()}
            </div>
            <p className="text-xs text-emerald-800/80 dark:text-emerald-400/80 mt-1">
              {stats.recentClosedExpensesCount} fulfilled (&lt;48h) · {stats.paidExpensesCount} settled
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid grid-cols-2 md:grid-cols-4 w-full h-auto p-1 bg-muted">
          <TabsTrigger value="invoices" className="py-2.5 flex items-center gap-2">
            <FileText className="h-4 w-4" />
            <span>Fast Invoices ({stats.totalInvoicesCount})</span>
          </TabsTrigger>
          <TabsTrigger value="expenses" className="py-2.5 flex items-center gap-2">
            <Fuel className="h-4 w-4" />
            <span>Fast Requests ({allVerbalExpenses.length})</span>
          </TabsTrigger>
          <TabsTrigger value="alerts" className="py-2.5 flex items-center gap-2 text-amber-700 dark:text-amber-400">
            <Clock className="h-4 w-4" />
            <span>Alert Follow up ({stats.totalAlertsFollowUpCount})</span>
          </TabsTrigger>
          <TabsTrigger value="dispatcher" className="py-2.5 flex items-center gap-2">
            <Layers className="h-4 w-4" />
            <span>Move & Dispatch Hub</span>
          </TabsTrigger>
        </TabsList>

        {/* ======================================================== */}
        {/* TAB 1: FAST INVOICES TABLE                               */}
        {/* ======================================================== */}
        <TabsContent value="invoices" className="mt-4 flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div>
                  <CardTitle className="text-lg">Fast Invoicing & Job Order Registry</CardTitle>
                  <CardDescription>
                    All jobs completed or delivered by the boss. Every invoice uses the standard numbering pattern ({generateNewJobNumber("CUST")}).
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && selectedInvoiceIds.length >= 2 && (
                    <Button
                      size="sm"
                      onClick={handleOpenMergeInvoices}
                      className="gap-0 lg:gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm animate-in fade-in"
                      title={`Merge Selected (${selectedInvoiceIds.length})`}
                    >
                      <GitMerge className="h-4 w-4" />
                      <span className="hidden lg:inline">Merge Selected ({selectedInvoiceIds.length})</span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsSelectExistingJobOrderModalOpen(true)}
                    className="gap-0 lg:gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50 dark:border-blue-800 dark:text-blue-300"
                    title="Existing Job Order"
                  >
                    <FolderOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span className="hidden lg:inline">Existing Job Order</span>
                  </Button>
                  <Button size="sm" onClick={handleOpenInvoiceModal} className="gap-0 lg:gap-1.5" title="+ New Fast Invoice">
                    <PlusCircle className="h-4 w-4" />
                    <span className="hidden lg:inline">+ New Fast Invoice</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-3">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search client, invoice number, or job scope..."
                    value={invoiceSearch}
                    onChange={(e) => setInvoiceSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={invoiceStatusFilter === "ALL" ? "default" : "outline"}
                    onClick={() => setInvoiceStatusFilter("ALL")}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    All Current Desk ({stats.totalInvoicesCount})
                  </Button>
                  <Button
                    size="sm"
                    variant={invoiceStatusFilter === "AWAITING_ALERT" ? "default" : "outline"}
                    onClick={() => setInvoiceStatusFilter("AWAITING_ALERT")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      invoiceStatusFilter === "AWAITING_ALERT" ? "bg-amber-600 hover:bg-amber-700 text-white font-medium" : ""
                    )}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Awaiting Bank Alert ({stats.pendingInvoicesCount})
                  </Button>
                  <Button
                    size="sm"
                    variant={invoiceStatusFilter === "PARTIAL" ? "default" : "outline"}
                    onClick={() => setInvoiceStatusFilter("PARTIAL")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      invoiceStatusFilter === "PARTIAL" ? "bg-amber-600 hover:bg-amber-700 text-white font-medium" : ""
                    )}
                  >
                    <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                    Part Payments ({allInvoices.filter((i) => i.isPartiallyPaid).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={invoiceStatusFilter === "PAID" ? "default" : "outline"}
                    onClick={() => setInvoiceStatusFilter("PAID")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      invoiceStatusFilter === "PAID" ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium" : ""
                    )}
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Confirmed &lt;48h ({stats.recentConfirmedInvoicesCount})
                  </Button>
                  <Button
                    size="sm"
                    variant={invoiceStatusFilter === "RENTAL" ? "secondary" : "outline"}
                    onClick={() => setInvoiceStatusFilter("RENTAL")}
                    className="h-8 text-xs"
                  >
                    Rentage
                  </Button>

                  <Select value={invoiceSourceFilter} onValueChange={(val: any) => setInvoiceSourceFilter(val)}>
                    <SelectTrigger className="h-8 text-xs w-[145px]">
                      <SelectValue placeholder="Source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Sources</SelectItem>
                      <SelectItem value="ACCOUNTANT_DESK">Accountant Desk</SelectItem>
                      <SelectItem value="REGISTRY_IMPORT">Job Orders Page</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 rounded-md px-3 py-1.5 border border-dashed mt-2">
                <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong>48-Hour Auto-Vanish Policy:</strong> Confirmed invoices remain visible here for 48 hours before auto-vanishing from this desk. Permanent records remain indefinitely in <Link href="/job-orders" className="text-primary underline font-medium">Job Orders</Link>.
                </span>
              </div>
            </CardHeader>

            <CardContent>
              <div className="rounded-md border overflow-x-auto w-full">
                <Table className="w-full">
                  <TableHeader>
                    <TableRow>
                      {isAdmin && (
                        <TableHead className="w-[40px]">
                          <Checkbox
                            checked={
                              filteredInvoices.length > 0 &&
                              filteredInvoices.every((inv) => selectedInvoiceIds.includes(inv.id))
                            }
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedInvoiceIds(filteredInvoices.map((inv) => inv.id));
                              } else {
                                setSelectedInvoiceIds([]);
                              }
                            }}
                            aria-label="Select all invoices"
                          />
                        </TableHead>
                      )}
                      <TableHead className="min-w-[160px]">Job / Invoice #</TableHead>
                      <TableHead className="min-w-[150px]">Source</TableHead>
                      <TableHead className="min-w-[200px]">Client</TableHead>
                      <TableHead className="min-w-[280px]">Scope / Description</TableHead>
                      <TableHead className="min-w-[150px]">Date & Delivery</TableHead>
                      <TableHead className="min-w-[140px]">Amount</TableHead>
                      <TableHead className="min-w-[180px]">Status</TableHead>
                      <TableHead className="text-right min-w-[240px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvoices.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={isAdmin ? 9 : 8} className="text-center py-10 text-muted-foreground">
                          <div className="flex flex-col items-center gap-1.5 py-4">
                            <CheckCircle className="h-8 w-8 text-emerald-500/80" />
                            <p className="font-semibold text-foreground">
                              {invoiceSearch.trim() || invoiceStatusFilter !== "ALL" || invoiceSourceFilter !== "ALL"
                                ? "No invoices matching current filter."
                                : "All Invoices Confirmed & Cleared!"}
                            </p>
                            <p className="text-xs text-muted-foreground max-w-md">
                              Confirmed invoices older than 48 hours vanish automatically from this desk. Full historical records are stored permanently in the <Link href="/job-orders" className="text-primary underline">Job Orders</Link> registry.
                            </p>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredInvoices.map((inv) => (
                        <TableRow key={inv.id} className={selectedInvoiceIds.includes(inv.id) ? "bg-accent/40" : ""}>
                          {isAdmin && (
                            <TableCell className="w-[40px]">
                              <Checkbox
                                checked={selectedInvoiceIds.includes(inv.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedInvoiceIds((prev) => [...prev, inv.id]);
                                  } else {
                                    setSelectedInvoiceIds((prev) => prev.filter((id) => id !== inv.id));
                                  }
                                }}
                                aria-label={`Select invoice ${inv.jobOrderNumber || inv.id}`}
                              />
                            </TableCell>
                          )}
                          <TableCell className="font-semibold whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{inv.jobOrderNumber || inv.id}</span>
                              {inv.isMerged && (
                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] px-1 py-0">
                                  Merged
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-muted-foreground">
                              {inv.type === "Rental" ? "Equipment Rental" : "Job Order"}
                            </span>
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {inv.deskOrigin === "REGISTRY_IMPORT" ? (
                              <Badge
                                variant="outline"
                                className="bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800 text-[11px] font-medium gap-1"
                              >
                                <FolderOpen className="h-3 w-3" /> Job Orders Page
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800 text-[11px] font-medium gap-1"
                              >
                                <Sparkles className="h-3 w-3" /> Accountant Desk
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="font-medium">{inv.customerName}</div>
                            {inv.customerAddress && (
                              <div className="text-xs text-muted-foreground truncate max-w-[150px]">
                                {inv.customerAddress}
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="max-w-[320px]">
                            <div className="text-sm truncate">
                              {(inv as any).description || inv.generalRemark || (inv.items && inv.items[0]?.description) || "Delivered Workshop Job"}
                            </div>
                            {inv.items && inv.items.length > 1 && (
                              <span className="text-xs text-muted-foreground">
                                +{inv.items.length - 1} more item(s)
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            <div className="text-sm">
                              {inv.date ? format(new Date(inv.date), "dd MMM yyyy") : "N/A"}
                            </div>
                            <Badge variant="secondary" className="text-[10px] py-0 bg-emerald-500/10 text-emerald-600">
                              Delivered & Done
                            </Badge>
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            <div className="font-bold">{getCurrencySymbol(inv.currency || currency)} {inv.computedTotal.toLocaleString()}</div>
                            {inv.currency && inv.currency !== currency && (
                              <div className="text-[10px] text-muted-foreground font-mono">
                                ≈ {currency} {inv.baseTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                            )}
                            {inv.isPartiallyPaid && (
                              <div className="text-[11px] space-y-0.5 mt-0.5 font-mono">
                                <div className="text-emerald-600 font-semibold">
                                  Paid: {getCurrencySymbol(inv.currency || currency)} {inv.amountPaid.toLocaleString()}
                                  {inv.currency && inv.currency !== currency && (
                                    <span className="text-[10px] text-muted-foreground ml-1">
                                      (≈ {currency} {inv.baseAmountPaid.toLocaleString()})
                                    </span>
                                  )}
                                </div>
                                <div className="text-rose-600 font-semibold">
                                  Bal: {getCurrencySymbol(inv.currency || currency)} {inv.balanceDue.toLocaleString()}
                                  {inv.currency && inv.currency !== currency && (
                                    <span className="text-[10px] text-muted-foreground ml-1">
                                      (≈ {currency} {inv.baseBalanceDue.toLocaleString()})
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {inv.isPaid || inv.isTreated ? (
                              <div className="flex flex-col gap-0.5">
                                <Badge className="bg-emerald-600 text-white flex items-center gap-1 w-fit">
                                  <CheckCircle className="h-3 w-3" /> Confirmed / Paid
                                </Badge>
                                {inv.hoursRemaining !== null && (
                                  <span className="text-[10px] text-muted-foreground font-medium">
                                    Auto-vanishes in {inv.hoursRemaining}h
                                  </span>
                                )}
                              </div>
                            ) : inv.isPartiallyPaid ? (
                              <div className="flex flex-col gap-0.5">
                                <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-400 flex items-center gap-1 w-fit font-semibold">
                                  <AlertCircle className="h-3 w-3 text-amber-600" /> Part Payment
                                </Badge>
                                <span className="text-[10px] text-rose-600 font-bold">
                                  Bal: {getCurrencySymbol(inv.currency || currency)} {inv.balanceDue.toLocaleString()}
                                </span>
                              </div>
                            ) : (
                              <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300 flex items-center gap-1 w-fit">
                                <Clock className="h-3 w-3" /> Awaiting Alert
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell className="text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {!inv.isPaid && !inv.isTreated && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950 font-medium"
                                  onClick={() => handleOpenConfirmAlert(inv)}
                                  title={inv.isPartiallyPaid ? "Confirm Next Installment Alert" : "Confirm Alert Received"}
                                >
                                  <CheckCircle className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                  {inv.isPartiallyPaid ? "Confirm Next Alert" : "Confirm Alert"}
                                </Button>
                              )}

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEditInvoice(inv)}
                                title="Edit Invoice & Job Order"
                              >
                                <Edit className="h-4 w-4 text-blue-600" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenShareInvoice(inv)}
                                title="Share Invoice / Prompt Boss (WhatsApp & Chat)"
                              >
                                <Share2 className="h-4 w-4 text-emerald-600" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenPrintInvoice(inv)}
                                title="Preview & Print Invoice"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenPrintInvoice(inv)}
                                title="Print Invoice"
                              >
                                <Printer className="h-4 w-4" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setInvoiceToDelete(inv)}
                                title="Remove from Desk"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button size="sm" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuItem onClick={() => handleEditInvoice(inv)}>
                                    <Edit className="mr-2 h-4 w-4 text-blue-600" /> Edit Invoice & Job Order
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleOpenPrintInvoice(inv)}>
                                    <Printer className="mr-2 h-4 w-4" /> View / Print Invoice
                                  </DropdownMenuItem>

                                  <DropdownMenuItem onClick={() => handleOpenShareInvoice(inv)}>
                                    <Share2 className="mr-2 h-4 w-4 text-emerald-600" /> Share / Prompt Boss (WhatsApp & Chat)...
                                  </DropdownMenuItem>

                                  {!inv.isPaid && !inv.isTreated && (
                                    <>
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setSelectedJobOrder(inv);
                                          setIsBossInquiryModalOpen(true);
                                        }}
                                        className="text-amber-600 font-medium"
                                      >
                                        <MessageCircle className="mr-2 h-4 w-4" /> Quick WhatsApp Prompt
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() => handleOpenConfirmAlert(inv)}
                                        className="text-emerald-600 font-medium"
                                      >
                                        <CheckCircle className="mr-2 h-4 w-4" />
                                        {inv.isPartiallyPaid ? "Confirm Next Alert Received" : "Confirm Alert Received"}
                                      </DropdownMenuItem>
                                    </>
                                  )}

                                  <DropdownMenuItem onClick={() => handleOpenUploadJobDoc(inv)}>
                                    <Paperclip className="mr-2 h-4 w-4 text-primary" /> Attach / Upload Documents...
                                  </DropdownMenuItem>

                                  {isAdmin && inv.isMerged && (
                                    <DropdownMenuItem
                                      onClick={() => handleUnmergeJobOrder(inv)}
                                      className="text-amber-600 dark:text-amber-400 font-medium"
                                    >
                                      <RotateCcw className="mr-2 h-4 w-4" /> Unmerge Job Order
                                    </DropdownMenuItem>
                                  )}


                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => setInvoiceToDelete(inv)}
                                    className="text-destructive font-medium"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" /> Remove from Desk
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
            <CardFooter className="py-2.5 px-4 border-t bg-muted/20 flex flex-col sm:flex-row justify-between items-center text-xs text-muted-foreground gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong>48-Hour Auto-Vanish Policy:</strong> Confirmed jobs vanish from this desk 48 hours after being closed out.
                </span>
              </div>
              <div>
                View permanent historical records in{" "}
                <Link href="/job-orders" className="text-primary underline font-medium">
                  Job Orders &rarr;
                </Link>
              </div>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* ======================================================== */}
        {/* TAB 2: FAST REQUESTS TABLE (VERBAL REQUESTS)             */}
        {/* ======================================================== */}
        <TabsContent value="expenses" className="mt-4 flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div>
                  <CardTitle className="text-lg">Fast Requests Registry (Verbal Requests)</CardTitle>
                  <CardDescription>
                    All requisitions given through word of mouth documented from verbal instructions ({generateNewPurchaseNumber()}).
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && selectedExpenseIds.length >= 2 && (
                    <Button
                      size="sm"
                      onClick={() => setIsMergeExpenseDialogOpen(true)}
                      className="gap-0 lg:gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm animate-in fade-in"
                      title={`Merge Selected (${selectedExpenseIds.length})`}
                    >
                      <GitMerge className="h-4 w-4" />
                      <span className="hidden lg:inline">Merge Selected ({selectedExpenseIds.length})</span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsSelectExistingRequestModalOpen(true)}
                    className="gap-0 lg:gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                    title="Existing Request"
                  >
                    <FolderOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="hidden lg:inline">Existing Request</span>
                  </Button>
                  <Button size="sm" onClick={handleOpenVerbalExpenseModal} className="gap-0 lg:gap-1.5 bg-rose-600 hover:bg-rose-700 text-white" title="+ New Fast Request">
                    <Fuel className="h-4 w-4" />
                    <span className="hidden lg:inline">+ New Fast Request</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-3">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search description, supplier/payee, or purchase no..."
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "ALL" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("ALL")}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    All Current Desk ({allVerbalExpenses.length})
                  </Button>
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "PENDING" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("PENDING")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      expenseStatusFilter === "PENDING" ? "bg-amber-600 hover:bg-amber-700 text-white font-medium" : ""
                    )}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Phase 1: Pending Approval ({allVerbalExpenses.filter((e) => !e.isTreated && (e.status === "Pending" || e.status === "For Review")).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "AWAITING_DISBURSAL" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("AWAITING_DISBURSAL")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      expenseStatusFilter === "AWAITING_DISBURSAL" ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium" : ""
                    )}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    Phase 2: Awaiting Disbursal ({allVerbalExpenses.filter((e) => !e.isTreated && e.status === "Approved" && !Boolean(e.requestAssociation === "FROM_STOCK" || e.jobOrderId === "FROM_STOCK" || e.isStockRequisition) && (!e.payments || e.payments.length === 0) && !e.isDisbursed).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "AWAITING_RECEIPT" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("AWAITING_RECEIPT")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      expenseStatusFilter === "AWAITING_RECEIPT" ? "bg-purple-600 hover:bg-purple-700 text-white font-medium" : ""
                    )}
                  >
                    <HandCoins className="h-3.5 w-3.5" />
                    Phase 3: Awaiting Receipt / Goods ({allVerbalExpenses.filter((e) => !e.isTreated && e.status === "Approved" && !Boolean(e.requestAssociation === "FROM_STOCK" || e.jobOrderId === "FROM_STOCK" || e.isStockRequisition) && ((e.payments && e.payments.length > 0) || e.isDisbursed) && !e.receivedByName && !e.isReceived).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "PARTIAL" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("PARTIAL")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      expenseStatusFilter === "PARTIAL" ? "bg-amber-600 hover:bg-amber-700 text-white font-medium" : ""
                    )}
                  >
                    <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                    Part Payments ({allVerbalExpenses.filter((e) => e.isPartiallyPaid && !e.isTreated).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={expenseStatusFilter === "CLOSED" ? "default" : "outline"}
                    onClick={() => setExpenseStatusFilter("CLOSED")}
                    className={cn(
                      "h-8 text-xs gap-1.5",
                      expenseStatusFilter === "CLOSED" ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium" : ""
                    )}
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Fulfilled &lt;48h ({stats.recentClosedExpensesCount})
                  </Button>

                  <Select value={expenseSourceFilter} onValueChange={(val: any) => setExpenseSourceFilter(val)}>
                    <SelectTrigger className="h-8 text-xs w-[145px]">
                      <SelectValue placeholder="Source" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Sources</SelectItem>
                      <SelectItem value="ACCOUNTANT_DESK">Accountant Desk</SelectItem>
                      <SelectItem value="REGISTRY_IMPORT">Requisition Page</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 rounded-md px-3 py-1.5 border border-dashed mt-2">
                <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong>48-Hour Auto-Vanish Policy:</strong> Approved and fulfilled fast requests remain visible here for 48 hours before auto-vanishing from this desk. Full historical records remain permanently in <Link href="/requisitions" className="text-primary underline font-medium">Requisitions / Requests</Link>.
                </span>
              </div>
            </CardHeader>

            <CardContent>
              <div className="rounded-md border overflow-x-auto w-full">
                <Table className="w-full">
                  <TableHeader>
                    <TableRow>
                      {isAdmin && (
                        <TableHead className="w-10 text-center">
                          <Checkbox
                            checked={
                              filteredExpenses.length > 0 &&
                              filteredExpenses.every((exp) => selectedExpenseIds.includes(exp.id))
                            }
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedExpenseIds(filteredExpenses.map((exp) => exp.id));
                              } else {
                                setSelectedExpenseIds([]);
                              }
                            }}
                            aria-label="Select all"
                          />
                        </TableHead>
                      )}
                      <TableHead className="min-w-[170px]">Purchase No. / Date</TableHead>
                      <TableHead className="min-w-[150px]">Source</TableHead>
                      <TableHead className="min-w-[200px]">Payee / Vendor</TableHead>
                      <TableHead className="min-w-[160px]">Request For</TableHead>
                      <TableHead className="min-w-[280px]">Description</TableHead>
                      <TableHead className="min-w-[140px]">Amount</TableHead>
                      <TableHead className="min-w-[170px]">Assigned To</TableHead>
                      <TableHead className="min-w-[150px]">Approved By</TableHead>
                      <TableHead className="min-w-[140px]">Status</TableHead>
                      <TableHead className="text-right min-w-[240px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredExpenses.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={isAdmin ? 11 : 10} className="text-center py-10 text-muted-foreground">
                          <div className="flex flex-col items-center gap-1.5 py-4">
                            <CheckCircle className="h-8 w-8 text-emerald-500/80" />
                            <p className="font-semibold text-foreground">
                              {expenseSearch.trim() || expenseStatusFilter !== "ALL" || expenseSourceFilter !== "ALL"
                                ? "No fast requests matching current filter."
                                : "All Fast Requests Cleared & Treated!"}
                            </p>
                            <p className="text-xs text-muted-foreground max-w-md">
                              Treated requests older than 48 hours vanish automatically from this desk. All historical records are stored permanently in the <Link href="/requisitions" className="text-primary underline">Requisitions / Requests</Link> registry.
                            </p>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredExpenses.map((exp) => {
                        const isSelected = selectedExpenseIds.includes(exp.id);
                        const isNonCurrentAsset =
                          exp.requestAssociation === "NON_CURRENT_ASSET" ||
                          exp.expenditureType === "CAPEX" ||
                          exp.expenseCategoryId === "MANUAL_ASSET" ||
                          exp.expenseCategoryName?.toLowerCase().includes("non-current asset");
                        const isForStock =
                          !isNonCurrentAsset &&
                          (exp.requestAssociation === "FOR_STOCK" ||
                            (!exp.requestAssociation && (exp.jobOrderId === "FOR_STOCK" || Boolean(exp.isPurchaseForStock))));
                        const isFromStock =
                          !isNonCurrentAsset &&
                          !isForStock &&
                          (exp.requestAssociation === "FROM_STOCK" ||
                            (!exp.requestAssociation && (exp.jobOrderId === "FROM_STOCK" || Boolean(exp.isStockRequisition))));
                        const hasLinkedJob = Boolean(
                          !isNonCurrentAsset &&
                            !isForStock &&
                            exp.jobOrderId &&
                            exp.jobOrderId !== "FROM_STOCK" &&
                            exp.jobOrderId !== "FOR_STOCK" &&
                            exp.jobOrderId !== "NON_CURRENT_ASSET" &&
                            exp.jobOrderId !== "GENERAL_EXPENSE"
                        );
                        const linkedJob = hasLinkedJob ? jobOrders.find((j) => j.id === exp.jobOrderId) : null;

                        return (
                        <TableRow key={exp.id} className={isSelected ? "bg-muted/50" : undefined}>
                          {isAdmin && (
                            <TableCell className="text-center">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setSelectedExpenseIds((prev) => [...prev, exp.id]);
                                  } else {
                                    setSelectedExpenseIds((prev) => prev.filter((id) => id !== exp.id));
                                  }
                                }}
                                aria-label={`Select ${exp.purchaseOrderNumber || exp.id}`}
                              />
                            </TableCell>
                          )}
                          <TableCell className="font-semibold whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{exp.purchaseOrderNumber || exp.id.substring(0, 8)}</span>
                              {exp.isMerged && (
                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] px-1 py-0">
                                  Merged
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {exp.date ? format(new Date(exp.date), "dd MMM yyyy") : ""}
                            </span>
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {exp.deskOrigin === "REGISTRY_IMPORT" ||
                            (!exp.deskOrigin &&
                              !exp.description?.includes("[PENDING VERBAL APPROVAL]") &&
                              !exp.description?.includes("[FAST REQUEST FULFILLED]") &&
                              !(exp.approvals || []).some((a) => (a?.userName || "").toLowerCase().includes("verbal"))) ? (
                              <Badge
                                variant="outline"
                                className="bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 text-[11px] font-medium gap-1"
                              >
                                <FolderOpen className="h-3 w-3" /> Requisition Page
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-medium gap-1"
                              >
                                <Sparkles className="h-3 w-3" /> Accountant Desk
                              </Badge>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="text-sm font-medium">
                              {isFromStock ? "—" : (exp.vendorName || "Various")}
                            </div>
                          </TableCell>

                          <TableCell>
                            {(() => {
                              const requesterUser = exp.requestedById ? users.find((u) => u.id === exp.requestedById) : null;
                              const creatorUser = exp.createdBy ? users.find((u) => u.id === exp.createdBy) : null;
                              const reqName = requesterUser?.name || exp.requesterName || (exp as any).requestFor || (exp.requestedById && exp.requestedById !== "NONE" ? exp.requestedById : "") || "";
                              const crtName = creatorUser?.name || (exp as any).createdByName || (exp.createdBy && exp.createdBy !== "NONE" ? exp.createdBy : "") || "";
                              const isVia = Boolean(crtName && reqName && crtName.toLowerCase() !== reqName.toLowerCase() && reqName !== "Nobody");

                              if (!reqName || reqName === "Nobody") {
                                return <span className="text-muted-foreground italic text-xs">Nobody</span>;
                              }

                              return (
                                <div className="text-xs font-medium">
                                  <span className="font-semibold text-foreground">{reqName}</span>
                                  {isVia && (
                                    <span className="block text-[10px] text-muted-foreground">
                                      via {crtName}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </TableCell>

                          <TableCell className="max-w-[320px]">
                            <div className="text-sm truncate">
                              {exp.description || (exp.items && exp.items[0]?.name) || "Direct Disbursal"}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-muted-foreground">
                                {isFromStock
                                  ? "Stock Issue"
                                  : `Method: ${(exp.payments && exp.payments[0]?.method) || "Bank Transfer"}`}
                              </span>
                              {isNonCurrentAsset && (
                                <Badge variant="secondary" className="text-[10px] h-4 px-1 bg-indigo-500/10 text-indigo-700 border-indigo-300 font-medium">
                                  Non-Current Asset
                                </Badge>
                              )}
                              {isFromStock && (
                                <Badge variant="secondary" className="text-[10px] h-4 px-1 bg-amber-500/10 text-amber-700 border-amber-300 font-medium">
                                  From Stock
                                </Badge>
                              )}
                              {isForStock && (
                                <Badge variant="secondary" className="text-[10px] h-4 px-1 bg-blue-500/10 text-blue-700 border-blue-300 font-medium">
                                  For Stock
                                </Badge>
                              )}
                              {linkedJob && (
                                <Badge variant="outline" className="text-[10px] h-4 px-1 bg-primary/5 text-primary border-primary/30 font-semibold" title={`Linked to Job Order #${linkedJob.jobOrderNumber}`}>
                                  #{linkedJob.jobOrderNumber}
                                </Badge>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="whitespace-nowrap">
                            {isFromStock ? (
                              <div className="font-semibold text-muted-foreground">—</div>
                            ) : (
                              <>
                                <div className="font-bold text-rose-600 dark:text-rose-400">
                                  {getCurrencySymbol(exp.currency || currency)} {exp.computedTotal.toLocaleString()}
                                </div>
                                {exp.currency && exp.currency !== currency && (
                                  <div className="text-[10px] text-muted-foreground font-mono">
                                    ≈ {currency} {exp.baseTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                )}
                                {exp.isPartiallyPaid && (
                                  <div className="text-[11px] space-y-0.5 mt-0.5 font-mono">
                                    <div className="text-emerald-600 font-semibold">
                                      Disbursed: {getCurrencySymbol(exp.currency || currency)} {exp.amountPaid.toLocaleString()}
                                      {exp.currency && exp.currency !== currency && (
                                        <span className="text-[10px] text-muted-foreground ml-1">
                                          (≈ {currency} {exp.baseAmountPaid.toLocaleString()})
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-rose-600 font-semibold">
                                      Bal: {getCurrencySymbol(exp.currency || currency)} {exp.balanceDue.toLocaleString()}
                                      {exp.currency && exp.currency !== currency && (
                                        <span className="text-[10px] text-muted-foreground ml-1">
                                          (≈ {currency} {exp.baseBalanceDue.toLocaleString()})
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </TableCell>

                          {/* Assigned To Column with Movement Flow */}
                          <TableCell className="whitespace-nowrap">
                            {(() => {
                              const assignedNames = (exp.assignedToIds || [])
                                .map((id: string) => users.find((u) => u.id === id)?.name)
                                .filter(Boolean) as string[];
                              const approverUser = exp.approvedById ? users.find((u) => u.id === exp.approvedById) : null;
                              let approverCleanName = approverUser?.name || null;
                              if (!approverCleanName && exp.approvals && exp.approvals.length > 0) {
                                const raw = exp.approvals[exp.approvals.length - 1].userName || "";
                                approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
                              }
                              const isApprovedOrDone = exp.status === 'Approved' || exp.status === 'Completed' || Boolean(exp.isTreated) || Boolean(exp.approvals && exp.approvals.length > 0);

                              const steps: { name: string; isFinalApprover: boolean }[] = [];
                              assignedNames.forEach((name) => {
                                steps.push({ name, isFinalApprover: false });
                              });

                              if (isApprovedOrDone && approverCleanName) {
                                const existingIdx = steps.findIndex((s) => s.name.toLowerCase() === approverCleanName!.toLowerCase());
                                if (existingIdx !== -1) {
                                  steps[existingIdx].isFinalApprover = true;
                                } else {
                                  steps.push({ name: approverCleanName, isFinalApprover: true });
                                }
                              } else if (!isApprovedOrDone && approverCleanName && assignedNames.length === 0) {
                                steps.push({ name: approverCleanName, isFinalApprover: false });
                              }

                              if (steps.length === 0) {
                                return <span className="text-muted-foreground text-xs italic">Unassigned</span>;
                              }

                              return (
                                <div className="flex items-center gap-1 flex-wrap min-w-[120px]">
                                  {steps.map((step, idx) => {
                                    const firstName = step.name.trim().split(/\s+/)[0] || step.name;
                                    return (
                                      <div key={idx} className="flex items-center gap-1">
                                        {idx > 0 && (
                                          <span className="inline-flex items-center justify-center p-0.5 text-muted-foreground" title="Approval moved to">
                                            <ArrowRight className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                                          </span>
                                        )}
                                        <Badge
                                          variant={step.isFinalApprover ? "default" : "outline"}
                                          className={cn(
                                            "text-[11px] font-normal py-0 px-1.5 h-5",
                                            step.isFinalApprover
                                              ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                                              : "bg-muted/40 border-muted-foreground/30 text-foreground"
                                          )}
                                          title={step.isFinalApprover ? `Final Approver: ${step.name}` : `Assigned: ${step.name}`}
                                        >
                                          {step.isFinalApprover && <Check className="h-3 w-3 mr-1 inline text-white" />}
                                          {firstName}
                                        </Badge>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })()}
                          </TableCell>

                          {/* Approved By Column */}
                          <TableCell className="whitespace-nowrap">
                            {(() => {
                              const approverUser = exp.approvedById ? users.find((u) => u.id === exp.approvedById) : null;
                              let approverCleanName = approverUser?.name || null;
                              if (!approverCleanName && exp.approvals && exp.approvals.length > 0) {
                                const raw = exp.approvals[exp.approvals.length - 1].userName || "";
                                approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
                              }
                              if (!approverCleanName) {
                                return <span className="text-muted-foreground text-xs italic">—</span>;
                              }
                              const firstName = approverCleanName.trim().split(/\s+/)[0] || approverCleanName;
                              return (
                                <Badge variant="outline" className="text-[11px] font-medium bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300" title={approverCleanName}>
                                  <Check className="h-3 w-3 mr-1 text-emerald-600 inline" />
                                  {firstName}
                                </Badge>
                              );
                            })()}
                          </TableCell>

                          {/* Status Column */}
                          <TableCell className="whitespace-nowrap">
                            {(() => {
                              const isFromStockReq =
                                exp.requestAssociation === "FROM_STOCK" ||
                                exp.jobOrderId === "FROM_STOCK" ||
                                Boolean(exp.isStockRequisition);
                              const isForStockReq =
                                exp.requestAssociation === "FOR_STOCK" ||
                                exp.jobOrderId === "FOR_STOCK" ||
                                Boolean(exp.isPurchaseForStock);
                              const hasPayments = (exp.payments && exp.payments.length > 0) || exp.isDisbursed;

                              if (exp.isTreated || exp.status === "Completed") {
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-300 flex items-center gap-1 w-fit">
                                      <CheckCircle className="h-3 w-3 text-emerald-600" /> Completed
                                    </Badge>
                                    {exp.hoursRemaining !== null && (
                                      <span className="text-[10px] text-muted-foreground font-medium">
                                        Auto-vanishes in {exp.hoursRemaining}h
                                      </span>
                                    )}
                                  </div>
                                );
                              }

                              if (exp.status === "Pending" || exp.status === "For Review") {
                                return (
                                  <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-300 flex items-center gap-1 w-fit">
                                    <Clock className="h-3 w-3" /> Phase 1: Pending Approval
                                  </Badge>
                                );
                              }

                              // Status is Approved or Completed
                              if (isFromStockReq) {
                                const isStockReleased =
                                  exp.status === "Completed" ||
                                  Boolean(exp.issuedById) ||
                                  Boolean(exp.isMovedFromStock) ||
                                  Boolean(exp.isTreated);

                                if (isStockReleased) {
                                  return (
                                    <div className="flex flex-col gap-0.5">
                                      <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-300 flex items-center gap-1 w-fit text-[11px]">
                                        <CheckCircle className="h-3 w-3 text-emerald-600" /> Released from Store
                                      </Badge>
                                      <span className="text-[10px] text-muted-foreground">Issued in Stock Out</span>
                                    </div>
                                  );
                                }

                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge className="bg-blue-600/15 text-blue-700 dark:text-blue-400 border border-blue-300 flex items-center gap-1 w-fit text-[11px]">
                                      <PackageMinus className="h-3 w-3 text-blue-600" /> Ready for Store Release
                                    </Badge>
                                    <span className="text-[10px] text-muted-foreground">In Stock In & Out</span>
                                  </div>
                                );
                              }

                              if (!hasPayments) {
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge variant="outline" className="bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-400 flex items-center gap-1 w-fit font-semibold text-[11px]">
                                      <Clock className="h-3 w-3 text-emerald-600" /> Phase 2: Awaiting Disbursal
                                    </Badge>
                                    {exp.computedTotal > 0 ? (
                                      <span className="text-[10px] text-muted-foreground">
                                        Est: {getCurrencySymbol(exp.currency || currency)} {exp.computedTotal.toLocaleString()}
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-amber-600 italic">Sourcing market price</span>
                                    )}
                                  </div>
                                );
                              }

                              if (exp.isPartiallyPaid) {
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge variant="outline" className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-400 flex items-center gap-1 w-fit font-semibold text-[11px]">
                                      <AlertCircle className="h-3 w-3 text-amber-600" /> Part Disbursed
                                    </Badge>
                                    <span className="text-[10px] text-rose-600 font-bold">
                                      Bal: {getCurrencySymbol(exp.currency || currency)} {exp.balanceDue.toLocaleString()}
                                    </span>
                                  </div>
                                );
                              }

                              // Disbursed, check Phase 3 receipt/purchase
                              if (!exp.receivedByName && !exp.isReceived) {
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge variant="outline" className="bg-purple-500/15 text-purple-800 dark:text-purple-300 border-purple-400 flex items-center gap-1 w-fit text-[11px]">
                                      <Clock className="h-3 w-3 text-purple-600" />
                                      {isForStockReq ? "Phase 3: Awaiting Goods Purchase" : "Phase 3: Awaiting Receipt"}
                                    </Badge>
                                    <span className="text-[10px] text-muted-foreground">Funds Disbursed</span>
                                  </div>
                                );
                              }

                              // If For Stock and confirmed purchased, but not moved to inventory:
                              if (isForStockReq && !exp.isMovedToInventory) {
                                return (
                                  <div className="flex flex-col gap-0.5">
                                    <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-300 flex items-center gap-1 w-fit text-[11px]">
                                      <Warehouse className="h-3 w-3 text-emerald-600" /> Ready for Warehouse Intake
                                    </Badge>
                                    <span className="text-[10px] text-muted-foreground">In Stock In & Out</span>
                                  </div>
                                );
                              }

                              return (
                                <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border border-emerald-300 flex items-center gap-1 w-fit">
                                  <CheckCircle className="h-3 w-3 text-emerald-600" /> Approved
                                </Badge>
                              );
                            })()}
                          </TableCell>

                          <TableCell className="text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {/* Primary Action Button based on Phase */}
                              {(() => {
                                const isFromStockReq =
                                  exp.requestAssociation === "FROM_STOCK" ||
                                  exp.jobOrderId === "FROM_STOCK" ||
                                  Boolean(exp.isStockRequisition);
                                const isForStockReq =
                                  exp.requestAssociation === "FOR_STOCK" ||
                                  exp.jobOrderId === "FOR_STOCK" ||
                                  Boolean(exp.isPurchaseForStock);
                                const hasPayments = (exp.payments && exp.payments.length > 0) || exp.isDisbursed;

                                // Phase 1: Pending Approval
                                if (exp.status === "Pending" || exp.status === "For Review") {
                                  return (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs border-amber-500 text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950 font-medium"
                                      onClick={() => handleOpenAdminApproval(exp)}
                                      title="Record Admin/Management Approval"
                                    >
                                      <UserCheck className="h-3.5 w-3.5 mr-1 text-amber-600" />
                                      Approve
                                    </Button>
                                  );
                                }

                                // From Stock -> Handed off to Stock Out
                                if (isFromStockReq) {
                                  const isStockReleased =
                                    (exp.status as any) === "Completed" ||
                                    Boolean(exp.issuedById) ||
                                    Boolean(exp.isMovedFromStock) ||
                                    Boolean(exp.isTreated);

                                  if (!isStockReleased) {
                                    return (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 text-xs border-blue-500 text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950 font-medium"
                                        onClick={() => router.push('/stockmovement')}
                                        title="Go to Stock In & Stock Out to issue items"
                                      >
                                        <PackageMinus className="h-3.5 w-3.5 mr-1 text-blue-600" />
                                        Release in Store
                                      </Button>
                                    );
                                  }

                                  return null;
                                }

                                // Phase 2: Awaiting Disbursal (or part payment remaining)
                                if (!hasPayments || exp.isPartiallyPaid) {
                                  return (
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                                      onClick={() => handleOpenDisbursal(exp)}
                                      title="Record Confirmed Pricing & Disburse Funds"
                                    >
                                      <Coins className="h-3.5 w-3.5 mr-1" />
                                      {exp.isPartiallyPaid ? "Disburse Next" : "Disburse Funds"}
                                    </Button>
                                  );
                                }

                                // Phase 3: Awaiting Receipt / Goods Purchase Confirmation
                                if (!exp.receivedByName && !exp.isReceived && !exp.isTreated) {
                                  return (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs border-purple-600 text-purple-700 hover:bg-purple-50 dark:hover:bg-purple-950 font-medium"
                                      onClick={() => handleOpenConfirmRecipient(exp)}
                                      title={isForStockReq ? "Confirm buyer received money & purchased restocking goods" : "Confirm recipient has received the funds"}
                                    >
                                      <HandCoins className="h-3.5 w-3.5 mr-1 text-purple-600" />
                                      {isForStockReq ? "Confirm Purchase" : "Confirm Received"}
                                    </Button>
                                  );
                                }

                                // Phase 4: For Stock ready for Warehouse Intake
                                if (isForStockReq && !exp.isMovedToInventory) {
                                  return (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950 font-medium"
                                      onClick={() => router.push('/stockmovement')}
                                      title="Go to Stock In & Stock Out to stock items into warehouse inventory"
                                    >
                                      <Warehouse className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                      Stock In at Store
                                    </Button>
                                  );
                                }

                                // Phase 4: Ready for final completion sign-off
                                if (!exp.isTreated && exp.status === "Approved") {
                                  return (
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                                      onClick={() => handleMarkExpenseCompleted(exp)}
                                      title="Mark request as Completed and close out of active phases"
                                    >
                                      <CheckCircle className="h-3.5 w-3.5 mr-1" />
                                      Mark Completed
                                    </Button>
                                  );
                                }

                                return null;
                              })()}

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleEditExpense(exp)}
                                title="Edit Fast Request"
                              >
                                <Edit className="h-4 w-4 text-blue-600" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenShareExpense(exp)}
                                title={exp.status === "Pending" ? "Inform Admin for Approval (WhatsApp & Chat)" : "Share Verbal Request Fulfillment Notification"}
                              >
                                <Share2 className="h-4 w-4 text-rose-600" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setRequisitionToPreview(exp as Request)}
                                title="Preview Requisition Details"
                              >
                                <Eye className="h-4 w-4 text-blue-600" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleOpenPrintVoucher(exp)}
                                title="Print Voucher"
                              >
                                <Printer className="h-4 w-4" />
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setExpenseToDelete(exp)}
                                title="Remove from Desk"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>

                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button size="sm" variant="ghost">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuItem onClick={() => handleEditExpense(exp)}>
                                    <Edit className="mr-2 h-4 w-4 text-blue-600" /> Edit Fast Request
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleOpenConfirmRecipient(exp)}>
                                    <HandCoins className="mr-2 h-4 w-4 text-emerald-600" />
                                    {exp.receivedByName ? `Change Recipient (${exp.receivedByName})` : "Confirm Funds / Stock Received"}
                                  </DropdownMenuItem>
                                  {!exp.isTreated && exp.status === "Approved" && (
                                    <DropdownMenuItem onClick={() => handleMarkExpenseCompleted(exp)} className="text-emerald-700 dark:text-emerald-400 font-medium">
                                      <CheckCircle className="mr-2 h-4 w-4 text-emerald-600" /> Mark as Completed & Close
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem onClick={() => handleOpenPrintVoucher(exp)}>
                                    <Printer className="mr-2 h-4 w-4" /> Print Payment Voucher
                                  </DropdownMenuItem>

                                  <DropdownMenuItem onClick={() => handleOpenShareExpense(exp)}>
                                    <Share2 className="mr-2 h-4 w-4 text-rose-600" />
                                    {exp.status === "Pending" ? "Inform Admin for Approval (WhatsApp & Chat)..." : "Share Fulfillment Notification (WhatsApp & Chat)..."}
                                  </DropdownMenuItem>

                                  {!exp.isTreated && (
                                    <DropdownMenuItem onClick={() => handleOpenVerbalApproval(exp)} className="text-amber-600 font-medium">
                                      <UserCheck className="mr-2 h-4 w-4" />
                                      {exp.isPartiallyPaid ? "Record Next Part Approval & Disburse..." : "Record Admin Approval & Fulfill..."}
                                    </DropdownMenuItem>
                                  )}

                                  <DropdownMenuItem onClick={() => handleOpenUploadExpenseDoc(exp)}>
                                    <Paperclip className="mr-2 h-4 w-4 text-primary" /> Attach / Upload Receipts...
                                  </DropdownMenuItem>

                                  {isAdmin && exp.isMerged && (
                                    <DropdownMenuItem
                                      onClick={() => handleUnmergeRequest(exp)}
                                      className="text-amber-600 dark:text-amber-400 font-medium"
                                    >
                                      <RotateCcw className="mr-2 h-4 w-4" /> Unmerge Request
                                    </DropdownMenuItem>
                                  )}


                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => setExpenseToDelete(exp)}
                                    className="text-destructive font-medium"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" /> Remove from Desk
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
            <CardFooter className="py-2.5 px-4 border-t bg-muted/20 flex flex-col sm:flex-row justify-between items-center text-xs text-muted-foreground gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong>48-Hour Auto-Vanish Policy:</strong> Approved and fulfilled fast requests vanish from this desk 48 hours after close out.
                </span>
              </div>
              <div>
                View permanent historical records in{" "}
                <Link href="/requests" className="text-primary underline font-medium">
                  Requisitions & Requests &rarr;
                </Link>
              </div>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* ======================================================== */}
        {/* TAB 3: ALERT FOLLOW-UP HUB (INVOICES & PENDING APPROVALS) */}
        {/* ======================================================== */}
        <TabsContent value="alerts" className="mt-4 flex flex-col gap-6">
          {/* Top Control Bar for Alert Follow-up */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 rounded-xl border border-amber-300/60 bg-amber-500/5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500/10 rounded-lg text-amber-700 dark:text-amber-400 shrink-0">
                <PhoneCall className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                  Alert Follow up Desk
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-300 font-semibold text-xs">
                    {stats.totalAlertsFollowUpCount} Pending
                  </Badge>
                </h2>
                <p className="text-xs text-amber-800/80 dark:text-amber-400/80 mt-0.5">
                  Follow up on client credit alerts for issued invoices and manage pending requisitions requiring verbal or written manager authorization.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search alerts, clients, POs..."
                  className="pl-8 h-9 text-xs bg-background"
                  value={alertSearch}
                  onChange={(e) => setAlertSearch(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-1 bg-background/80 p-1 border rounded-lg">
                <Button
                  size="sm"
                  variant={alertFollowUpFilter === "ALL" ? "default" : "ghost"}
                  className={cn("h-7 text-xs font-semibold px-2.5", alertFollowUpFilter === "ALL" && "bg-amber-600 hover:bg-amber-700 text-white")}
                  onClick={() => setAlertFollowUpFilter("ALL")}
                >
                  All ({stats.totalAlertsFollowUpCount})
                </Button>
                <Button
                  size="sm"
                  variant={alertFollowUpFilter === "REQUESTS" ? "default" : "ghost"}
                  className={cn("h-7 text-xs font-semibold px-2.5 gap-1", alertFollowUpFilter === "REQUESTS" && "bg-amber-600 hover:bg-amber-700 text-white")}
                  onClick={() => setAlertFollowUpFilter("REQUESTS")}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Requests ({stats.pendingRequestsCount})
                </Button>
                <Button
                  size="sm"
                  variant={alertFollowUpFilter === "INVOICES" ? "default" : "ghost"}
                  className={cn("h-7 text-xs font-semibold px-2.5 gap-1", alertFollowUpFilter === "INVOICES" && "bg-amber-600 hover:bg-amber-700 text-white")}
                  onClick={() => setAlertFollowUpFilter("INVOICES")}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  Invoices ({stats.pendingInvoicesCount})
                </Button>
              </div>
            </div>
          </div>

          {/* SECTION 1: REQUESTS NEEDING APPROVAL */}
          {(alertFollowUpFilter === "ALL" || alertFollowUpFilter === "REQUESTS") && (
            <Card className="border-rose-300/60 bg-rose-500/5 shadow-2xs">
              <CardHeader className="pb-3 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-base text-rose-900 dark:text-rose-300 flex items-center gap-2">
                        Requests Needing Approval
                        <Badge variant="destructive" className="font-semibold text-[11px] h-5">
                          {filteredPendingRequests.length} Waiting
                        </Badge>
                      </CardTitle>
                      <CardDescription className="text-xs text-rose-800/80 dark:text-rose-400/80">
                        Requisitions and expense orders awaiting higher authority verbal consent or review before disbursal.
                      </CardDescription>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-muted-foreground">Pending Value: </span>
                    <span className="text-sm font-bold text-rose-700 dark:text-rose-300">
                      {currency} {filteredPendingRequests.reduce((acc, r) => acc + (r.baseTotal || 0), 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="rounded-md border bg-background overflow-x-auto w-full">
                  <Table className="w-full">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[170px]">PO / Request #</TableHead>
                        <TableHead className="min-w-[200px]">Payee / Vendor</TableHead>
                        <TableHead className="min-w-[280px]">Description / Purpose</TableHead>
                        <TableHead className="min-w-[150px]">Requested By</TableHead>
                        <TableHead className="min-w-[170px]">Assigned To</TableHead>
                        <TableHead className="min-w-[150px]">Approved By</TableHead>
                        <TableHead className="min-w-[110px]">Pending</TableHead>
                        <TableHead className="min-w-[130px]">Amount</TableHead>
                        <TableHead className="text-right min-w-[280px]">Follow-up Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPendingRequests.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center py-8 text-emerald-600 font-medium">
                            {alertSearch.trim()
                              ? "No requests matching your search."
                              : "All requisitions and expense requests have been approved!"}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredPendingRequests.map((req) => {
                          const isForStock =
                            req.requestAssociation === "FOR_STOCK" ||
                            (!req.requestAssociation && (req.jobOrderId === "FOR_STOCK" || Boolean(req.isPurchaseForStock)));
                          const isFromStock =
                            !isForStock && (
                              req.requestAssociation === "FROM_STOCK" ||
                              (!req.requestAssociation && (req.jobOrderId === "FROM_STOCK" || Boolean(req.isStockRequisition)))
                            );
                          return (
                          <TableRow key={req.id}>
                            <TableCell className="font-semibold text-xs font-mono">
                              {req.purchaseOrderNumber || req.id.substring(0, 8)}
                            </TableCell>
                            <TableCell className="text-xs font-medium">
                              {isFromStock ? "—" : (req.vendorName || "Various")}
                            </TableCell>
                            <TableCell className="text-xs max-w-[200px] truncate" title={req.description}>
                              {req.description?.replace("[PENDING VERBAL APPROVAL]", "").trim() ||
                                req.expenseCategoryName ||
                                "Requisition Disbursal"}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-foreground">
                              {req.requesterName || "Nobody"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {(() => {
                                const assignedNames = ((req as any).assignedToIds || [])
                                  .map((id: string) => users.find((u) => u.id === id)?.name)
                                  .filter(Boolean) as string[];
                                const approverUser = req.approvedById ? users.find((u) => u.id === req.approvedById) : null;
                                let approverCleanName = approverUser?.name || null;
                                if (!approverCleanName && (req as any).approvals && (req as any).approvals.length > 0) {
                                  const raw = (req as any).approvals[(req as any).approvals.length - 1].userName || "";
                                  approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
                                }
                                const isApprovedOrDone = req.status === 'Approved' || req.status === 'Completed' || Boolean((req as any).approvals && (req as any).approvals.length > 0);

                                const steps: { name: string; isFinalApprover: boolean }[] = [];
                                assignedNames.forEach((name) => {
                                  steps.push({ name, isFinalApprover: false });
                                });

                                if (isApprovedOrDone && approverCleanName) {
                                  const existingIdx = steps.findIndex((s) => s.name.toLowerCase() === approverCleanName!.toLowerCase());
                                  if (existingIdx !== -1) {
                                    steps[existingIdx].isFinalApprover = true;
                                  } else {
                                    steps.push({ name: approverCleanName, isFinalApprover: true });
                                  }
                                } else if (!isApprovedOrDone && approverCleanName && assignedNames.length === 0) {
                                  steps.push({ name: approverCleanName, isFinalApprover: false });
                                }

                                if (steps.length === 0) {
                                  return <span className="text-muted-foreground text-xs italic">Unassigned</span>;
                                }

                                return (
                                  <div className="flex items-center gap-1 flex-wrap min-w-[120px]">
                                    {steps.map((step, idx) => {
                                      const firstName = step.name.trim().split(/\s+/)[0] || step.name;
                                      return (
                                        <div key={idx} className="flex items-center gap-1">
                                          {idx > 0 && (
                                            <span className="inline-flex items-center justify-center p-0.5 text-muted-foreground" title="Approval moved to">
                                              <ArrowRight className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                                            </span>
                                          )}
                                          <Badge
                                            variant={step.isFinalApprover ? "default" : "outline"}
                                            className={cn(
                                              "text-[11px] font-normal py-0 px-1.5 h-5",
                                              step.isFinalApprover
                                                ? "bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs"
                                                : "bg-muted/40 border-muted-foreground/30 text-foreground"
                                            )}
                                            title={step.isFinalApprover ? `Final Approver: ${step.name}` : `Assigned: ${step.name}`}
                                          >
                                            {step.isFinalApprover && <Check className="h-3 w-3 mr-1 inline text-white" />}
                                            {firstName}
                                          </Badge>
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {(() => {
                                const approverUser = req.approvedById ? users.find((u) => u.id === req.approvedById) : null;
                                let approverCleanName = approverUser?.name || null;
                                if (!approverCleanName && (req as any).approvals && (req as any).approvals.length > 0) {
                                  const raw = (req as any).approvals[(req as any).approvals.length - 1].userName || "";
                                  approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
                                }
                                if (!approverCleanName) {
                                  return <span className="text-muted-foreground text-xs italic">—</span>;
                                }
                                const firstName = approverCleanName.trim().split(/\s+/)[0] || approverCleanName;
                                return (
                                  <Badge variant="outline" className="text-[11px] font-medium bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300" title={approverCleanName}>
                                    <Check className="h-3 w-3 mr-1 text-emerald-600 inline" />
                                    {firstName}
                                  </Badge>
                                );
                              })()}
                            </TableCell>
                            <TableCell>
                              <Badge variant={req.daysPending > 2 ? "destructive" : "secondary"} className="text-[11px]">
                                {req.daysPending === 0 ? "Today" : `${req.daysPending}d ago`}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">
                              {isFromStock ? (
                                <div className="font-semibold text-muted-foreground">—</div>
                              ) : (
                                <>
                                  <div className="font-bold">{getCurrencySymbol(req.currency || currency)} {req.computedTotal.toLocaleString()}</div>
                                  {req.currency && req.currency !== currency && (
                                    <div className="text-[10px] text-muted-foreground font-mono">
                                      ≈ {currency} {req.baseTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </div>
                                  )}
                                  {req.isPartiallyPaid && (
                                    <div className="text-[10px] space-y-0.5 mt-0.5 font-mono">
                                      <div className="text-emerald-600 font-semibold">
                                        Disbursed: {getCurrencySymbol(req.currency || currency)} {req.amountPaid.toLocaleString()}
                                        {req.currency && req.currency !== currency && (
                                          <span className="text-[9px] text-muted-foreground ml-1">
                                            (≈ {currency} {req.baseAmountPaid.toLocaleString()})
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-rose-600 font-semibold">
                                        Bal: {getCurrencySymbol(req.currency || currency)} {req.balanceDue.toLocaleString()}
                                        {req.currency && req.currency !== currency && (
                                          <span className="text-[9px] text-muted-foreground ml-1">
                                            (≈ {currency} {req.baseBalanceDue.toLocaleString()})
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleOpenShareExpense(req as any)}
                                  className="h-8 text-xs gap-0 lg:gap-1 text-rose-700 border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                  title="Send WhatsApp or internal chat to admin for verbal request approval"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">Inform Admin</span>
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-0 lg:gap-1"
                                  onClick={() => handleOpenVerbalApproval(req as any)}
                                  title={req.isPartiallyPaid ? "Record next installment approval & disbursal" : "Record admin verbal approval and fulfill"}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">{req.isPartiallyPaid ? "Approve Next" : "Approve & Fulfill"}</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 text-xs gap-0 lg:gap-1"
                                  onClick={() => handleOpenPrintVoucher(req as any)}
                                  title="Preview voucher"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">Voucher</span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* SECTION 2: INVOICES AWAITING BANK ALERT */}
          {(alertFollowUpFilter === "ALL" || alertFollowUpFilter === "INVOICES") && (
            <Card className="border-amber-300/60 bg-amber-500/5 shadow-2xs">
              <CardHeader className="pb-3 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400">
                      <DollarSign className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-base text-amber-900 dark:text-amber-300 flex items-center gap-2">
                        Invoices Awaiting Bank Alert
                        <Badge variant="outline" className="bg-amber-600 text-white border-amber-600 font-semibold text-[11px] h-5">
                          {filteredPendingInvoices.length} Unconfirmed
                        </Badge>
                      </CardTitle>
                      <CardDescription className="text-xs text-amber-800/80 dark:text-amber-400/80">
                        Delivered jobs and billed invoices waiting for client payment confirmation from the owner/boss.
                      </CardDescription>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-muted-foreground">Pending Value: </span>
                    <span className="text-sm font-bold text-amber-800 dark:text-amber-300">
                      {currency} {filteredPendingInvoices.reduce((acc, i) => acc + (i.baseTotal || 0), 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="rounded-md border bg-background overflow-x-auto w-full">
                  <Table className="w-full">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[170px]">Invoice #</TableHead>
                        <TableHead className="min-w-[220px]">Client</TableHead>
                        <TableHead className="min-w-[160px]">Delivered / Billed</TableHead>
                        <TableHead className="min-w-[120px]">Pending</TableHead>
                        <TableHead className="min-w-[140px]">Amount</TableHead>
                        <TableHead className="text-right min-w-[280px]">Follow-up Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPendingInvoices.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-8 text-emerald-600 font-medium">
                            {alertSearch.trim()
                              ? "No invoices matching your search."
                              : "All issued invoices have confirmed payments!"}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredPendingInvoices.map((inv) => (
                          <TableRow key={inv.id}>
                            <TableCell className="font-semibold text-xs font-mono">
                              {inv.jobOrderNumber || inv.id}
                            </TableCell>
                            <TableCell className="text-xs font-medium">{inv.customerName}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {inv.date ? format(new Date(inv.date), "dd MMM yyyy") : "N/A"}
                            </TableCell>
                            <TableCell>
                              <Badge variant={inv.daysSinceJob > 3 ? "destructive" : "secondary"} className="text-[11px]">
                                {inv.daysSinceJob === 0 ? "Today" : `${inv.daysSinceJob}d ago`}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="font-bold">{getCurrencySymbol(inv.currency || currency)} {inv.computedTotal.toLocaleString()}</div>
                              {inv.currency && inv.currency !== currency && (
                                <div className="text-[10px] text-muted-foreground font-mono">
                                  ≈ {currency} {inv.baseTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                              {inv.isPartiallyPaid && (
                                <div className="text-[10px] space-y-0.5 mt-0.5 font-mono">
                                  <div className="text-emerald-600 font-semibold">
                                    Paid: {getCurrencySymbol(inv.currency || currency)} {inv.amountPaid.toLocaleString()}
                                    {inv.currency && inv.currency !== currency && (
                                      <span className="text-[9px] text-muted-foreground ml-1">
                                        (≈ {currency} {inv.baseAmountPaid.toLocaleString()})
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-rose-600 font-semibold">
                                    Bal: {getCurrencySymbol(inv.currency || currency)} {inv.balanceDue.toLocaleString()}
                                    {inv.currency && inv.currency !== currency && (
                                      <span className="text-[9px] text-muted-foreground ml-1">
                                        (≈ {currency} {inv.baseBalanceDue.toLocaleString()})
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setSelectedJobOrder(inv);
                                    setIsBossInquiryModalOpen(true);
                                  }}
                                  className="h-8 text-xs gap-0 lg:gap-1 text-amber-800 border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                  title="Send WhatsApp or internal chat to verify credit alert"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">Prompt Boss</span>
                                </Button>
                                <Button
                                  size="sm"
                                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-0 lg:gap-1"
                                  onClick={() => handleOpenConfirmAlert(inv)}
                                  title={inv.isPartiallyPaid ? "Record next credit alert installment" : "Record credit alert received"}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">{inv.isPartiallyPaid ? "Confirm Next" : "Confirm Alert"}</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 text-xs gap-0 lg:gap-1"
                                  onClick={() => handleOpenPrintInvoice(inv)}
                                  title="Preview invoice"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                  <span className="hidden lg:inline">Invoice</span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ======================================================== */}
        {/* TAB 4: MOVE / DISPATCH HUB                               */}
        {/* ======================================================== */}
        <TabsContent value="dispatcher" className="mt-4 flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">One-Man Squad Dispatcher</CardTitle>
              <CardDescription>
                Post or transfer any invoice or fast verbal request across General Journal Ledger, Operations Account, or Purchase Requisitions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 border rounded-lg bg-card">
                  <h3 className="font-semibold text-base mb-1">General Journal Ledger</h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Bookkeeping entries for Cost of Sales, Operating Expenses, and Revenue.
                  </p>
                  <div className="text-sm font-medium text-primary">
                    {generalJournalLedgerEntries.length} Recorded Entries
                  </div>
                </div>

                <div className="p-4 border rounded-lg bg-card">
                  <h3 className="font-semibold text-base mb-1">Operations Account</h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Tracks cashflow movements and floats for daily workshop operations.
                  </p>
                  <div className="text-sm font-medium text-primary">
                    {operationsTransactions.length} Logged Transactions
                  </div>
                </div>

                <div className="p-4 border rounded-lg bg-card">
                  <h3 className="font-semibold text-base mb-1">Requisitions & Purchases</h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Procurement audit trail with approved higher authority consent.
                  </p>
                  <div className="text-sm font-medium text-primary">
                    {requests.length} Purchase Requests
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ========================================================================= */}
      {/* DIALOG: FAST INVOICE (Exact match to Job Order Form in job-orders/page.tsx) */}
      {/* ========================================================================= */}
      <Dialog open={isInvoiceModalOpen} onOpenChange={setIsInvoiceModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Briefcase className="h-5 w-5 text-primary" />
              {editingInvoiceId ? "Edit Invoice & Job Order" : "Fast-Track Invoice & Auto-Job Order"}
            </DialogTitle>
            <DialogDescription>
              {editingInvoiceId
                ? "Modify existing invoice details, client scope, and item amounts."
                : "Create an official invoice and linked Job Order matching the exact Job Order structure."}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-4 max-h-[calc(85vh-130px)] overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 pb-12">
              {/* LEFT COLUMN: IDENTICAL TO JOB ORDER FORM */}
              <div className="space-y-4">
                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="invoice-currency" className="text-right">Currency</Label>
                  <Select
                    value={invoiceCurrency}
                    onValueChange={(val) => setInvoiceCurrency(val)}
                  >
                    <SelectTrigger id="invoice-currency" className="col-span-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) - {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="job-type" className="text-right">Job Type</Label>
                  <Select
                    value={invoiceType}
                    onValueChange={(val: "Order" | "Rental") => setInvoiceType(val)}
                  >
                    <SelectTrigger id="job-type" className="col-span-3">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Order">Non-Rental Order</SelectItem>
                      <SelectItem value="Rental">Rental Order</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {invoiceType === "Rental" && (
                  <RentalPeriodRatePicker
                    startDate={invoiceRentalStartDate}
                    endDate={invoiceRentalEndDate}
                    rentalDays={invoiceRentalDays}
                    ratePerDay={invoiceRentalRatePerDay}
                    currency={activeInvoiceSymbol}
                    onRangeChange={(start, end, days) => {
                      setInvoiceRentalStartDate(start);
                      setInvoiceRentalEndDate(end);
                      setInvoiceRentalDays(days);
                      setInvoiceItems((prev) => (prev || []).map((it) => ({
                        ...it,
                        rentalDays: days > 0 ? days : undefined,
                      })));
                    }}
                    onRateChange={(rate) => {
                      const prevRate = invoiceRentalRatePerDay;
                      setInvoiceRentalRatePerDay(rate);
                      setInvoiceItems((prev) => (prev || []).map((it) => ({
                        ...it,
                        price: it.price === undefined || it.price === 0 || it.price === prevRate ? rate : it.price,
                      })));
                    }}
                  />
                )}

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="job-number" className="text-right">Job #</Label>
                  <div className="col-span-3 flex items-center gap-2">
                    <Input
                      id="job-number"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="e.g. BUS-CUST-MM-YY-001"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleRefreshJobNumber}
                      title="Generate next sequential number"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <div className="text-right">
                    <Label htmlFor="customer-name" className="text-right block">Customer</Label>
                    <div className="flex items-center justify-end gap-1.5 mt-1">
                      <Switch
                        id="invoice-multi-client-toggle"
                        checked={isInvoiceMultiCustomer}
                        onCheckedChange={setIsInvoiceMultiCustomer}
                        className="scale-75"
                      />
                      <Label htmlFor="invoice-multi-client-toggle" className="text-[10px] text-muted-foreground cursor-pointer whitespace-nowrap">
                        Multi
                      </Label>
                    </div>
                  </div>
                  <div className="col-span-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="flex-1 justify-between"
                          >
                            <span className="truncate">
                              {invoiceCustomerName || (isInvoiceMultiCustomer ? "Select clients..." : "Select or type customer...")}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command filter={(val, search) => val.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                            <CommandInput
                              placeholder={isInvoiceMultiCustomer ? "Search or select clients..." : "Search or type to create..."}
                              value={invoiceCustomerSearch}
                              onValueChange={setInvoiceCustomerSearch}
                            />
                            <CommandList>
                              <CommandEmpty>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="w-full text-left justify-start"
                                  onClick={() => {
                                    setNewCustomerName(invoiceCustomerSearch);
                                    setIsNewCustomerDialogOpen(true);
                                  }}
                                >
                                  Create &quot;{invoiceCustomerSearch || "New Customer"}&quot;
                                </Button>
                              </CommandEmpty>
                              <CommandGroup>
                                {customers.map((c) => {
                                  const currentIds = (invoiceCustomerId?.split(',') || []).map((s) => s.trim()).filter(Boolean);
                                  const currentNames = (invoiceCustomerName?.split(',') || []).map((s) => s.trim()).filter(Boolean);
                                  const isSelected = isInvoiceMultiCustomer
                                    ? (currentIds.includes(c.id) || currentNames.some((n) => n.toLowerCase() === c.name.toLowerCase()))
                                    : (invoiceCustomerId === c.id || invoiceCustomerName?.trim().toLowerCase() === c.name.trim().toLowerCase());
                                  return (
                                    <CommandItem
                                      key={c.id}
                                      value={c.name}
                                      onSelect={() => handleSelectInvoiceCustomer(c.id)}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          isSelected ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      {c.name}
                                    </CommandItem>
                                  );
                                })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setNewCustomerName(invoiceCustomerSearch || "");
                          setIsNewCustomerDialogOpen(true);
                        }}
                        title="Create New Customer"
                      >
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>

                    {(() => {
                      const clientList = (invoiceCustomerName?.split(',') || []).map((s) => s.trim()).filter(Boolean);
                      if (clientList.length > 1 || (isInvoiceMultiCustomer && clientList.length > 0)) {
                        return (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {clientList.map((cName, idx) => (
                              <Badge key={idx} variant="secondary" className="flex items-center gap-1 text-xs py-0.5 px-2 font-normal">
                                <span className="truncate max-w-[200px]">{cName}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleRemoveInvoiceCustomerByName(cName);
                                  }}
                                  className="ml-1 text-muted-foreground hover:text-destructive rounded-full"
                                  title={`Remove ${cName}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </Badge>
                            ))}
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                  <Label htmlFor="customer-address" className="text-right pt-2">Cust. Address</Label>
                  <Textarea
                    id="customer-address"
                    value={invoiceCustomerAddress}
                    onChange={(e) => setInvoiceCustomerAddress(e.target.value)}
                    className="col-span-3"
                    placeholder="Customer address for billing/delivery..."
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="invoice-contact-person" className="text-right">Contact Person</Label>
                  <Input
                    id="invoice-contact-person"
                    value={invoiceContactPerson}
                    onChange={(e) => setInvoiceContactPerson(e.target.value)}
                    className="col-span-3"
                    placeholder="e.g. Engr. Johnson / Mrs. Sarah"
                  />
                </div>

                <div className="grid grid-cols-4 items-start gap-4">
                  <div>
                    <Label className="text-right font-medium text-xs block">Client PO No(s)</Label>
                    <p className="text-[10px] text-muted-foreground text-right mt-0.5">Suffix: -A, -B, -C</p>
                  </div>
                  <div className="col-span-3 space-y-2">
                    {(() => {
                      const rawPOs = (invoicePoNumbers && invoicePoNumbers.length > 0)
                        ? invoicePoNumbers
                        : (invoicePoNumber
                            ? [{ id: 'po_0', poNumber: invoicePoNumber, suffix: 'A', percentage: null }]
                            : [{ id: 'po_0', poNumber: '', suffix: 'A', percentage: null }]);

                      return (
                        <div className="space-y-2">
                          {rawPOs.map((entry, idx) => {
                            const suffix = String.fromCharCode(65 + idx);
                            return (
                              <div key={entry.id || idx} className="flex items-center gap-1.5">
                                <Badge variant="outline" className="h-8 px-2 text-[11px] font-mono font-bold bg-muted shrink-0 text-foreground">
                                  PO {idx + 1} (-{suffix})
                                </Badge>
                                <Input
                                  value={entry.poNumber || ''}
                                  onChange={(e) => {
                                    const newVal = e.target.value;
                                    const updated = rawPOs.map((p, i) => i === idx ? { ...p, poNumber: newVal, suffix } : p);
                                    setInvoicePoNumbers(updated);
                                    setInvoicePoNumber(updated[0]?.poNumber || '');
                                  }}
                                  placeholder={`e.g. ${idx === 0 ? 'PO-9824' : 'PO-' + (9824 + idx)} (Client Purchase Order No.)`}
                                  className="flex-1 font-mono text-xs h-8"
                                />
                                {rawPOs.length > 1 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0"
                                    onClick={() => {
                                      const updated = rawPOs.filter((_, i) => i !== idx).map((p, i) => ({
                                        ...p,
                                        suffix: String.fromCharCode(65 + i)
                                      }));
                                      setInvoicePoNumbers(updated);
                                      setInvoicePoNumber(updated[0]?.poNumber || '');
                                    }}
                                    title="Remove this PO"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                            );
                          })}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs gap-1.5 text-primary border-dashed hover:border-primary"
                            onClick={() => {
                              const nextIdx = rawPOs.length;
                              const nextSuffix = String.fromCharCode(65 + nextIdx);
                              const updated = [
                                ...rawPOs,
                                {
                                  id: `po_${Date.now()}_${nextIdx}`,
                                  poNumber: '',
                                  suffix: nextSuffix,
                                  percentage: null
                                }
                              ];
                              setInvoicePoNumbers(updated);
                            }}
                          >
                            <PlusCircle className="h-3.5 w-3.5" />
                            <span>Add PO Number (PO {rawPOs.length + 1} -{String.fromCharCode(65 + rawPOs.length)})</span>
                          </Button>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                  <Label htmlFor="job-description" className="text-right pt-2">Description</Label>
                  <Textarea
                    id="job-description"
                    value={invoiceDescription}
                    onChange={(e) => setInvoiceDescription(e.target.value)}
                    className="col-span-3"
                    placeholder="Provide a detailed description of the job..."
                    rows={2}
                    required
                  />
                </div>

                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                  <Label htmlFor="job-remark" className="text-right pt-2">General Remark</Label>
                  <Textarea
                    id="job-remark"
                    value={invoiceGeneralRemark}
                    onChange={(e) => setInvoiceGeneralRemark(e.target.value)}
                    className="col-span-3"
                    placeholder="Add any general remarks for this job..."
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="date" className="text-right">Date</Label>
                  <Input
                    id="date"
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => {
                      const newDate = e.target.value;
                      setInvoiceDate(newDate);
                      setInvoiceNumber(generateNewJobNumber(invoiceCustomerName, newDate));
                    }}
                    className="col-span-3"
                  />
                </div>

                <div className="grid grid-cols-4 items-center gap-4">
                  <Label htmlFor="deadline" className="text-right">Deadline</Label>
                  <Input
                    id="deadline"
                    type="date"
                    value={invoiceDeadline}
                    onChange={(e) => setInvoiceDeadline(e.target.value)}
                    className="col-span-3"
                  />
                </div>
              </div>

              {/* RIGHT COLUMN: ITEMS (DIRECT AMOUNT OR ITEMIZED LIST) */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <Label className="font-semibold text-base">Items / Billed Cost</Label>
                  <div className="flex items-center gap-2">
                    {(invoiceType === 'Quote' || invoiceType === 'Rental') && (
                      <Button
                        size="sm"
                        type="button"
                        variant="outline"
                        className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                        onClick={() => setIsInvoicePosOpen(true)}
                      >
                        <Store className="h-3.5 w-3.5 mr-0 lg:mr-1.5" />
                        <span className="hidden sm:inline">Pick (POS)</span>
                      </Button>
                    )}
                    <div className="flex items-center space-x-2">
                      <Switch
                        id="invoice-direct-amount"
                        checked={invoiceIsDirectAmount}
                        onCheckedChange={setInvoiceIsDirectAmount}
                      />
                      <Label htmlFor="invoice-direct-amount" className="text-sm cursor-pointer">
                        Direct Amount
                      </Label>
                    </div>
                  </div>
                </div>

                {invoiceIsDirectAmount ? (
                  <div className="space-y-3 pt-2 p-4 border rounded-lg bg-muted/20">
                    <Label htmlFor="direct-amount-input">Total Billed Cost ({activeInvoiceSymbol}) *</Label>
                    <Input
                      id="direct-amount-input"
                      type="number"
                      step="0.01"
                      placeholder="Enter total job cost..."
                      value={invoiceFinalCost}
                      onChange={(e) => setInvoiceFinalCost(e.target.value === "" ? "" : parseFloat(e.target.value))}
                      className="font-bold text-lg h-12"
                    />
                    {invoiceCurrency && invoiceCurrency !== currency && Number(invoiceFinalCost) > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium bg-blue-50/70 dark:bg-blue-950/40 p-2 rounded border border-blue-100 dark:border-blue-900/50">
                        <span>Base Currency Equivalent:</span>
                        <span className="font-bold font-mono">
                          ≈ {currency} {convertToBaseCurrency(Number(invoiceFinalCost), invoiceCurrency, currency, exchangeRates, exchangeRates[invoiceCurrency] || 1).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          (@ 1 {invoiceCurrency} = {exchangeRates[invoiceCurrency] || 1} {currency})
                        </span>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Use Direct Amount when the boss delivered the job as a single lump-sum quotation.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-muted-foreground">Itemized Line Breakdown</span>
                      <div className="flex items-center gap-1.5">
                        {(invoiceType === 'Quote' || invoiceType === 'Rental') && (
                          <Button
                            size="sm"
                            type="button"
                            variant="outline"
                            className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                            onClick={() => setIsInvoicePosOpen(true)}
                          >
                            <Store className="h-3.5 w-3.5 mr-0 lg:mr-1.5" />
                            <span className="hidden lg:inline">Pick (POS)</span>
                          </Button>
                        )}
                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenInvoiceItemDialog(null)} title="Add Item">
                          <PlusCircle className="mr-0 lg:mr-1.5 h-3.5 w-3.5" /> <span className="hidden lg:inline">Add</span>
                        </Button>
                      </div>
                    </div>

                    <div className="rounded-md border min-h-[200px] overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-12">S/N</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="w-16 text-center">Qty</TableHead>
                            {invoiceType === "Rental" ? (
                              <>
                                <TableHead className="w-28 text-right">Rate / Day ({activeInvoiceSymbol})</TableHead>
                                <TableHead className="w-16 text-center">Days</TableHead>
                                <TableHead className="w-24 text-right">Total ({activeInvoiceSymbol})</TableHead>
                              </>
                            ) : (
                              <>
                                <TableHead className="w-24 text-right">Price ({activeInvoiceSymbol})</TableHead>
                                <TableHead className="w-24 text-right">Total ({activeInvoiceSymbol})</TableHead>
                              </>
                            )}
                            <TableHead className="text-right w-16">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {invoiceItems.length > 0 ? (
                            invoiceItems.map((item, idx) => (
                              <TableRow key={item.id}>
                                <TableCell className="font-medium text-xs">{item.serialNumber || idx + 1}</TableCell>
                                <TableCell className="text-xs">
                                  <div className="font-medium">{item.description}</div>
                                  {item.remark && item.remark !== "Pending" && (
                                    <div className="text-[11px] text-muted-foreground">{item.remark}</div>
                                  )}
                                </TableCell>
                                <TableCell className="text-xs text-center">{item.quantity}</TableCell>
                                {invoiceType === "Rental" ? (
                                  <>
                                    <TableCell className="text-right">
                                      <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={item.price || ""}
                                        onChange={(e) => handleUpdateInvoiceItemPrice(item.id, parseFloat(e.target.value) || 0)}
                                        placeholder="0.00"
                                        className="h-7 w-24 text-right text-xs ml-auto"
                                      />
                                    </TableCell>
                                    <TableCell className="text-center">
                                      <Input
                                        type="number"
                                        min="0"
                                        placeholder="—"
                                        value={item.rentalDays !== undefined && item.rentalDays !== null && item.rentalDays > 0 ? item.rentalDays : (invoiceRentalDays && invoiceRentalDays > 0 ? invoiceRentalDays : '')}
                                        onChange={(e) => handleUpdateInvoiceItemRentalDays(item.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))}
                                        className="h-7 w-14 text-center text-xs mx-auto"
                                      />
                                    </TableCell>
                                    <TableCell className="text-right text-xs font-semibold">
                                      {activeInvoiceSymbol}{((item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : 1))).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                  </>
                                ) : (
                                  <>
                                    <TableCell className="text-right text-xs">{activeInvoiceSymbol}{(item.price || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                    <TableCell className="text-right text-xs font-semibold">{activeInvoiceSymbol}{((item.price || 0) * item.quantity).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                  </>
                                )}
                                <TableCell className="text-right">
                                  <div className="flex items-center justify-end gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                                      onClick={() => handleOpenInvoiceItemDialog(item)}
                                      title="Edit item"
                                    >
                                      <Edit className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                      onClick={() => handleDeleteInvoiceItem(item.id)}
                                      title="Delete item"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={invoiceType === "Rental" ? 7 : 6} className="h-24 text-center text-muted-foreground text-xs">
                                No items added. Click "+ Add Item" above or toggle "Direct Amount Entry".
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    <div className="space-y-1 text-right text-xs text-muted-foreground pr-2 pt-1">
                      {invoiceType === "Rental" ? (
                        <>
                          <div>Equipment Rental {(invoiceRentalDays && invoiceRentalDays > 0) ? `(${invoiceRentalDays} day(s))` : '(Daily Rate)'}: {activeInvoiceSymbol}{(invoiceItems.length > 0 ? invoiceItems.reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : 1)), 0) : (invoiceRentalRatePerDay || 0)).toFixed(2)}</div>
                          {(invoiceRentalCharges || []).length > 0 && (
                            <div>Other Charges: {activeInvoiceSymbol}{(invoiceRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0).toFixed(2)}</div>
                          )}
                          <div className="font-bold text-base text-foreground">
                            Total: {activeInvoiceSymbol}{((invoiceItems.length > 0 ? invoiceItems.reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : 1)), 0) : (invoiceRentalRatePerDay || 0)) + (invoiceRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)).toFixed(2)}
                          </div>
                          {invoiceCurrency && invoiceCurrency !== currency && (
                            <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                              ≈ {currency} {convertToBaseCurrency(
                                ((invoiceItems.length > 0 ? invoiceItems.reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((invoiceRentalDays && invoiceRentalDays > 0) ? invoiceRentalDays : 1)), 0) : (invoiceRentalRatePerDay || 0)) + (invoiceRentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)),
                                invoiceCurrency,
                                currency,
                                exchangeRates,
                                exchangeRates[invoiceCurrency] || 1
                              ).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="font-bold text-base text-foreground">
                            Total: {activeInvoiceSymbol}{" "}
                            {invoiceItems
                              .reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0)
                              .toFixed(2)}
                          </div>
                          {invoiceCurrency && invoiceCurrency !== currency && (
                            <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                              ≈ {currency} {convertToBaseCurrency(
                                invoiceItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0),
                                invoiceCurrency,
                                currency,
                                exchangeRates,
                                exchangeRates[invoiceCurrency] || 1
                              ).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {invoiceType === "Rental" && (
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex justify-between items-center">
                      <Label className="font-semibold text-sm">Other Charges (e.g. LIH, Redress, Mob/Demob)</Label>
                      <Button size="sm" variant="outline" type="button" onClick={handleAddInvoiceRentalCharge}>
                        <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Charge
                      </Button>
                    </div>
                    <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[180px] overflow-y-auto bg-muted/10">
                      {(invoiceRentalCharges || []).length > 0 ? (
                        invoiceRentalCharges.map((charge) => (
                          <div key={charge.id} className="flex items-center gap-2">
                            <Input
                              placeholder="Charge Name (e.g. LIH / Replacement Cost)"
                              value={charge.name}
                              onChange={(e) => handleInvoiceRentalChargeChange(charge.id, "name", e.target.value)}
                              className="h-8 flex-1 text-xs"
                            />
                            <div className="relative w-32">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{activeInvoiceSymbol}</span>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={charge.amount || ""}
                                onChange={(e) => handleInvoiceRentalChargeChange(charge.id, "amount", parseFloat(e.target.value) || 0)}
                                className="h-8 pl-6 text-right text-xs"
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:bg-destructive/10"
                              onClick={() => handleRemoveInvoiceRentalCharge(charge.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-3 text-xs text-muted-foreground">
                          No additional charges added. Click &ldquo;Add Charge&rdquo; to add mobilization, LIH, redress, etc.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="invoice-payment-status">Payment Status</Label>
                  <Select
                    value={invoicePaymentStatus}
                    onValueChange={(val: PaymentStatus) => handleInvoicePaymentStatusChange(val)}
                  >
                    <SelectTrigger id="invoice-payment-status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Unpaid">Unpaid</SelectItem>
                      <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                      <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label className="font-semibold text-sm">Payment History</Label>
                    <Button size="sm" variant="outline" type="button" onClick={handleAddInvoicePayment}>
                      <PlusCircle className="mr-2 h-4 w-4" /> Add Payment
                    </Button>
                  </div>
                  <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[160px] overflow-y-auto">
                    {invoicePayments.length > 0 ? (
                      invoicePayments.map((p) => (
                        <div key={p.id} className="flex items-center gap-2">
                          <Input
                            type="date"
                            value={p.date ? format(new Date(p.date), "yyyy-MM-dd") : ""}
                            onChange={(e) =>
                              handleUpdateInvoicePayment(p.id, "date", new Date(e.target.value).toISOString())
                            }
                            className="h-8"
                          />
                          <Input
                            type="number"
                            placeholder="Enter partial amount..."
                            value={p.amount === 0 ? "" : p.amount}
                            onChange={(e) =>
                              handleUpdateInvoicePayment(p.id, "amount", parseFloat(e.target.value) || 0)
                            }
                            className="h-8"
                          />
                          <Select
                            value={p.method}
                            onValueChange={(val) => handleUpdateInvoicePayment(p.id, "method", val)}
                          >
                            <SelectTrigger className="h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {paymentTypes.map((pt) => (
                                <SelectItem key={pt.id} value={pt.name}>
                                  {pt.name}
                                </SelectItem>
                              ))}
                              <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                              <SelectItem value="Cash">Cash</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleRemoveInvoicePayment(p.id)}
                          >
                            <XCircle className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>
                    )}
                  </div>
                </div>

                {/* Attached Documents / Files (Relocated to Right Column Bottom) */}
                <Separator />
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label className="font-semibold text-sm flex items-center gap-1.5">
                      <Paperclip className="h-4 w-4 text-primary" /> Attached Documents / Files
                    </Label>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => invoiceFileInputRef.current?.click()}
                      disabled={isUploadingInvoiceDoc}
                      title="Attach File"
                    >
                      {isUploadingInvoiceDoc ? <Loader2 className="mr-0 lg:mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-0 lg:mr-1.5 h-3.5 w-3.5" />}
                      <span className="hidden lg:inline">{isUploadingInvoiceDoc ? "Uploading..." : "Attach File"}</span>
                    </Button>
                    <input
                      type="file"
                      ref={invoiceFileInputRef}
                      onChange={handleInvoiceFileUpload}
                      multiple
                      className="hidden"
                    />
                  </div>
                  <div className="space-y-1.5 rounded-md border p-2 min-h-[50px] max-h-[140px] overflow-y-auto bg-muted/20">
                    {invoiceDocuments.length > 0 ? (
                      invoiceDocuments.map((doc, idx) => (
                        <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                          <span className="truncate max-w-[280px] font-mono">
                            {typeof doc === 'string' ? (doc as string).split("/").pop() : doc.path.split("/").pop()}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive hover:bg-destructive/10"
                            onClick={() => setInvoiceDocuments((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p className="text-[11px] text-center text-muted-foreground p-2">
                        No documents attached. You can attach delivery notes, customer PO, or job photos.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>

          <DialogFooter className="pt-3 border-t">
            <Button variant="outline" onClick={() => setIsInvoiceModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveInvoice} disabled={isSubmittingInvoice} className="gap-2">
              <Check className="h-4 w-4" />
              {isSubmittingInvoice ? "Saving..." : editingInvoiceId ? "Update Invoice & Job Order" : "Save Invoice & Job Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: ADD/EDIT JOB ORDER ITEM FOR FAST INVOICE */}
      <Dialog open={isInvoiceItemDialogOpen} onOpenChange={setIsInvoiceItemDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex justify-between items-center pr-6">
              <DialogTitle>
                {editingInvoiceItem && invoiceItems.some((i) => i.id === editingInvoiceItem.id)
                  ? "Edit Item"
                  : "Add New Item"}
              </DialogTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsInvoiceItemDialogOpen(false);
                  setIsInvoiceSheetModalOpen(true);
                }}
                className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                title="Paste multiple items via Sheet"
              >
                <FileSpreadsheet className="mr-0 lg:mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden lg:inline">Sheet (Paste)</span>
              </Button>
            </div>
          </DialogHeader>
          {editingInvoiceItem && (
            <div className="grid gap-4 py-4">
              <div className="flex items-center space-x-4">
                <label className="flex items-center space-x-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="invoice-item-source"
                    checked={!isManualInvoiceItem}
                    onChange={() => handleSetManualInvoiceItem(false)}
                  />
                  <span>Select from Inventory</span>
                </label>
                <label className="flex items-center space-x-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="invoice-item-source"
                    checked={isManualInvoiceItem}
                    onChange={() => handleSetManualInvoiceItem(true)}
                  />
                  <span>Add Manually</span>
                </label>
              </div>

              {!isManualInvoiceItem ? (
                <div className="space-y-2">
                  <Label>Inventory Item</Label>
                  <Popover open={invoiceInventoryPopoverOpen} onOpenChange={setInvoiceInventoryPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between font-normal text-xs h-9"
                      >
                        <span className="truncate">
                          {editingInvoiceItem.inventoryItemId
                            ? inventory.find((i) => i.id === editingInvoiceItem.inventoryItemId)?.name
                            : "Select an item..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <div className="p-2 border-b">
                        <Input
                          placeholder="Search inventory..."
                          value={invoiceInventorySearch}
                          onChange={(e) => setInvoiceInventorySearch(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                      <ScrollArea className="h-64">
                        <Accordion type="single" collapsible className="w-full">
                          {inventoryCategories.map((category) => {
                            const categoryItems = (inventory || []).filter(
                              (item) =>
                                item.inventoryCategoryId === category.id &&
                                (invoiceInventorySearch === "" ||
                                  item.name.toLowerCase().includes(invoiceInventorySearch.toLowerCase()))
                            );
                            if (categoryItems.length === 0) return null;
                            return (
                              <AccordionItem value={category.id} key={category.id}>
                                <AccordionTrigger className="px-4 py-2 text-xs font-semibold hover:no-underline">
                                  {category.name}
                                </AccordionTrigger>
                                <AccordionContent>
                                  <div className="flex flex-col">
                                    {categoryItems.map((item) => (
                                      <Button
                                        key={item.id}
                                        variant="ghost"
                                        className="justify-start h-auto px-4 py-2 text-left text-xs"
                                        onClick={() => handleInvoiceInventoryItemSelect(item)}
                                        disabled={item.quantity <= 0}
                                      >
                                        <div className="flex items-center gap-2">
                                          <Check
                                            className={cn(
                                              "h-3.5 w-3.5",
                                              editingInvoiceItem?.inventoryItemId === item.id
                                                ? "opacity-100 text-emerald-600"
                                                : "opacity-0"
                                            )}
                                          />
                                          <div>
                                            <p className={cn(item.quantity <= 0 ? "text-muted-foreground" : "")}>
                                              {item.name}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground">
                                              {(() => {
                                                const itCurr = item.currency || currency;
                                                const isItFor = itCurr !== currency;
                                                const itSym = getCurrencySymbol(itCurr);
                                                const itConv = isItFor ? convertToBaseCurrency(item.price || 0, itCurr, currency, exchangeRates, item.exchangeRate) : null;
                                                return (
                                                  <>
                                                    {item.quantity} in stock • {itSym}{(item.price || 0).toLocaleString()}
                                                    {isItFor && itConv && (
                                                      <span className="ml-1 text-[10px]">
                                                        (≈ {getCurrencySymbol(currency)}{itConv.baseAmount.toLocaleString()})
                                                      </span>
                                                    )}
                                                  </>
                                                );
                                              })()}
                                            </p>
                                          </div>
                                        </div>
                                      </Button>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                        {(inventory || []).filter(
                          (item) =>
                            invoiceInventorySearch !== "" &&
                            item.name.toLowerCase().includes(invoiceInventorySearch.toLowerCase())
                        ).length === 0 &&
                          invoiceInventorySearch !== "" && (
                            <p className="p-4 text-xs text-center text-muted-foreground">
                              No items found for "{invoiceInventorySearch}".
                            </p>
                          )}
                      </ScrollArea>
                    </PopoverContent>
                  </Popover>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="inv-item-sn">S/N</Label>
                    <Input
                      id="inv-item-sn"
                      value={editingInvoiceItem.serialNumber || ""}
                      onChange={(e) =>
                        setEditingInvoiceItem((prev) => (prev ? { ...prev, serialNumber: e.target.value } : null))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="inv-item-desc">Equipment Description *</Label>
                    <Textarea
                      id="inv-item-desc"
                      value={editingInvoiceItem.description || ""}
                      onChange={(e) =>
                        setEditingInvoiceItem((prev) => (prev ? { ...prev, description: e.target.value } : null))
                      }
                      required
                    />
                  </div>
                </>
              )}

              <div className={cn("grid gap-4", invoiceType === "Rental" ? "grid-cols-3" : "grid-cols-2")}>
                <div className="space-y-2">
                  <Label htmlFor="inv-item-qty">Quantity</Label>
                  <Input
                    id="inv-item-qty"
                    type="number"
                    min="1"
                    value={editingInvoiceItem.quantity || 1}
                    onChange={(e) =>
                      setEditingInvoiceItem((prev) =>
                        prev ? { ...prev, quantity: parseInt(e.target.value) || 1 } : null
                      )
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-item-price">
                    {invoiceType === "Rental" ? `Rate / Day (${activeInvoiceSymbol})` : `Price (${activeInvoiceSymbol})`}
                  </Label>
                  <Input
                    id="inv-item-price"
                    type="number"
                    step="0.01"
                    value={editingInvoiceItem.price || 0}
                    onChange={(e) =>
                      setEditingInvoiceItem((prev) =>
                        prev ? { ...prev, price: parseFloat(e.target.value) || 0 } : null
                      )
                    }
                    disabled={invoiceType !== "Rental" && !isManualInvoiceItem}
                  />
                </div>
                {invoiceType === "Rental" && (
                  <div className="space-y-2">
                    <Label htmlFor="inv-item-rental-days">Rental Days</Label>
                    <Input
                      id="inv-item-rental-days"
                      type="number"
                      min={0}
                      placeholder="Blank / Open"
                      value={editingInvoiceItem.rentalDays !== undefined && editingInvoiceItem.rentalDays !== null && editingInvoiceItem.rentalDays > 0 ? editingInvoiceItem.rentalDays : ''}
                      onChange={(e) =>
                        setEditingInvoiceItem((prev) =>
                          prev ? { ...prev, rentalDays: e.target.value === '' ? undefined : (parseInt(e.target.value, 10) || undefined) } : null
                        )
                      }
                    />
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="inv-item-remark">Remark</Label>
                <Textarea
                  id="inv-item-remark"
                  value={editingInvoiceItem.remark || ""}
                  onChange={(e) =>
                    setEditingInvoiceItem((prev) => (prev ? { ...prev, remark: e.target.value } : null))
                  }
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsInvoiceItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveInvoiceItem}>Save Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: VERBAL EXPENSE (Exact match to Requisition Form in requests/page.tsx) */}
      {/* ========================================================================= */}
      <Dialog open={isVerbalExpenseModalOpen} onOpenChange={setIsVerbalExpenseModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Fuel className="h-5 w-5 text-rose-600" />
              {editingExpenseId ? "Edit Fast Request (Verbal Request)" : "New Fast Request (Verbal Request)"}
            </DialogTitle>
            <DialogDescription>
              {editingExpenseId
                ? "Update existing fast request details, items, or supporting documents."
                : "Document a fast request given through word of mouth. Inform admin for approval or mark as already approved and fulfilled."}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-4 max-h-[calc(85vh-130px)] overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 pb-16">
              {/* LEFT COLUMN: MATCHING REQUISITIONS FORM */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="expense-currency">Currency</Label>
                  <Select
                    value={expenseCurrency}
                    onValueChange={(val) => setExpenseCurrency(val)}
                  >
                    <SelectTrigger id="expense-currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) - {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="purchaseOrderNumber">Purchase No.</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="purchaseOrderNumber"
                      value={expensePurchaseNumber}
                      onChange={(e) => setExpensePurchaseNumber(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleRefreshPurchaseNumber}
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="request-association">Request Association</Label>
                  <Select
                    value={expenseRequestAssociation}
                    onValueChange={(val) => {
                      setExpenseRequestAssociation(val);
                      if (val === "NON_CURRENT_ASSET" || val === "FOR_STOCK") {
                        setExpenseJobOrderId("");
                      }
                      if (val === "FROM_STOCK") {
                        setExpenseIsDirectAmount(false);
                      }
                    }}
                  >
                    <SelectTrigger id="request-association">
                      <SelectValue placeholder="Select type..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="GENERAL_EXPENSE">General Expenses</SelectItem>
                      <SelectItem value="FOR_STOCK">For Stock (Restocking)</SelectItem>
                      <SelectItem value="FROM_STOCK">From Stock (Issue from Store)</SelectItem>
                      <SelectItem value="NON_CURRENT_ASSET">Non-Current Asset (Fixed Asset / CAPEX)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {expenseRequestAssociation !== "NON_CURRENT_ASSET" &&
                  expenseRequestAssociation !== "FOR_STOCK" && (
                    <div className="space-y-2">
                      <Label htmlFor="job-order">Job Association (Optional)</Label>
                      <Popover open={jobOrderPopoverOpen} onOpenChange={setJobOrderPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={jobOrderPopoverOpen}
                            className="w-full justify-between"
                          >
                            <span className="truncate">
                              {expenseJobOrderId
                                ? (() => {
                                    const jo = jobOrders.find((j) => j.id === expenseJobOrderId);
                                    return jo ? `#${jo.jobOrderNumber} - ${jo.customerName}` : "None (No Job Linked)";
                                  })()
                                : "None (No Job Linked)"}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command>
                            <CommandInput placeholder="Search job orders..." />
                            <CommandList>
                              <CommandEmpty>No job orders found.</CommandEmpty>
                              <CommandGroup>
                                <CommandItem
                                  onSelect={() => {
                                    setExpenseJobOrderId("");
                                    setJobOrderPopoverOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      !expenseJobOrderId ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  None (No Job Linked)
                                </CommandItem>
                                <Separator className="my-1" />
                                {jobOrders.map((jo) => (
                                  <CommandItem
                                    key={jo.id}
                                    value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                    onSelect={() => {
                                      setExpenseJobOrderId(jo.id);
                                      setJobOrderPopoverOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        expenseJobOrderId === jo.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    #{jo.jobOrderNumber} - {jo.customerName}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}

                {expenseRequestAssociation !== "FROM_STOCK" && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="vendor-name">Vendor Name (Supplier)</Label>
                      <Popover open={vendorPopoverOpen} onOpenChange={setVendorPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            className="w-full justify-between"
                          >
                            <span className="truncate">
                              {expenseVendorName || "Select or create a supplier..."}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                          <Command
                            filter={(value, search) =>
                              value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
                            }
                          >
                            <CommandInput
                              placeholder="Search or type to create..."
                              onValueChange={(search) => setExpenseVendorSearch(search)}
                            />
                            <CommandList>
                              <CommandEmpty>
                                <Button
                                  variant="ghost"
                                  className="w-full text-xs"
                                  type="button"
                                  onClick={() => {
                                    setExpenseVendorName(expenseVendorSearch);
                                    setVendorPopoverOpen(false);
                                  }}
                                >
                                  Create "{expenseVendorSearch}"
                                </Button>
                              </CommandEmpty>
                              <CommandGroup>
                                {suppliers.map((s) => (
                                  <CommandItem
                                    key={s.id}
                                    value={s.name}
                                    onSelect={() => {
                                      setExpenseVendorId(s.id);
                                      setExpenseVendorName(s.name);
                                      setExpenseVendorAddress(s.address || "");
                                      setVendorPopoverOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        expenseVendorId === s.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {s.name}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="vendor-address">Vendor Address</Label>
                      <Textarea
                        id="vendor-address"
                        value={expenseVendorAddress}
                        onChange={(e) => setExpenseVendorAddress(e.target.value)}
                        placeholder="Vendor physical address..."
                        rows={2}
                      />
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label htmlFor="assign-to">Assign To</Label>
                  <Select
                    value={expenseAssignToId || "NONE"}
                    onValueChange={(val) => {
                      const finalVal = val === "NONE" ? "" : val;
                      setExpenseAssignToId(finalVal);
                      if (finalVal) {
                        setExpenseApprovedById(finalVal);
                      }
                    }}
                  >
                    <SelectTrigger id="assign-to">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">
                        <span className="text-muted-foreground font-normal">-- Nobody (Unassigned) --</span>
                      </SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={u.id}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="requesting-for">Requesting For</Label>
                  <Select
                    value={expenseRequestingForId || "NONE"}
                    onValueChange={(value) => setExpenseRequestingForId(value === "NONE" ? "" : value)}
                  >
                    <SelectTrigger id="requesting-for">
                      <SelectValue placeholder="Select..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">
                        <span className="text-muted-foreground font-normal">-- Nobody --</span>
                      </SelectItem>
                      {loggedInUser && (
                        <SelectItem value={loggedInUser.id}>Myself ({loggedInUser.name})</SelectItem>
                      )}
                      {users
                        .filter((u) => u.id !== loggedInUser?.id)
                        .map((user) => (
                          <SelectItem key={user.id} value={user.id}>
                            {user.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Provide a brief description for this requisition..."
                    value={expenseDescription}
                    onChange={(e) => setExpenseDescription(e.target.value)}
                    required
                  />
                </div>

                {/* Automated One-Man Squad Postings: (Moved to Left Column Bottom) */}
                {expenseRequestAssociation !== "FROM_STOCK" && (
                  <div className="p-3 bg-muted/40 rounded-lg space-y-2 border">
                    <Label className="text-xs font-semibold text-muted-foreground">
                      Automated One-Man Squad Postings:
                    </Label>
                    {expenseRequestAssociation === "GENERAL_EXPENSE" && !expenseJobOrderId && (
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="exp-post-ledger"
                          checked={expensePostToLedger}
                          onCheckedChange={(c) => setExpensePostToLedger(!!c)}
                        />
                        <label htmlFor="exp-post-ledger" className="text-xs cursor-pointer">
                          Auto-post to General Journal Ledger (Operating Expense)
                        </label>
                      </div>
                    )}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="exp-post-ops"
                        checked={expensePostToOpsAccount}
                        onCheckedChange={(c) => setExpensePostToOpsAccount(!!c)}
                      />
                      <label htmlFor="exp-post-ops" className="text-xs cursor-pointer">
                        Auto-post to Operations Account
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: MATCHING REQUISITIONS FORM */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label>Requested Items</Label>
                  <div className="flex items-center gap-2">
                    {(expenseRequestAssociation === "FROM_STOCK" || expenseRequestAssociation === "FOR_STOCK") ? (
                      <>
                        <Button
                          size="sm"
                          variant="default"
                          type="button"
                          onClick={() => setIsInventoryPosOpen(true)}
                          className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs"
                          title="Pick from POS"
                        >
                          <Store className="mr-0 lg:mr-1.5 h-4 w-4" /> <span className="hidden lg:inline">Pick (POS)</span>
                        </Button>
                        {!expenseIsDirectAmount && (
                          <Button
                            size="sm"
                            variant="outline"
                            type="button"
                            onClick={() => handleOpenExpenseItemDialog(null)}
                            title="Add Item"
                          >
                            <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add</span>
                          </Button>
                        )}
                        <div className="flex items-center space-x-2 ml-1">
                          <Switch
                            id="direct-amount-mode"
                            checked={expenseIsDirectAmount}
                            onCheckedChange={setExpenseIsDirectAmount}
                          />
                          <Label htmlFor="direct-amount-mode" className="text-xs text-muted-foreground">
                            Direct Amount
                          </Label>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center space-x-2">
                          <Switch
                            id="direct-amount-mode"
                            checked={expenseIsDirectAmount}
                            onCheckedChange={setExpenseIsDirectAmount}
                          />
                          <Label htmlFor="direct-amount-mode" className="text-sm">
                            Direct Amount
                          </Label>
                        </div>
                        {!expenseIsDirectAmount && (
                          <Button
                            size="sm"
                            variant="outline"
                            type="button"
                            onClick={() => handleOpenExpenseItemDialog(null)}
                            title="Add Item"
                          >
                            <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add</span>
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {expenseIsDirectAmount ? (
                  <div className="space-y-2 pt-2">
                    <Label htmlFor="direct-amount">Amount ({activeExpenseSymbol})</Label>
                    <Input
                      id="direct-amount"
                      type="number"
                      step="0.01"
                      placeholder="Enter total amount"
                      value={expenseTotalCost}
                      onChange={(e) =>
                        setExpenseTotalCost(
                          e.target.value === "" ? "" : parseFloat(e.target.value)
                        )
                      }
                    />
                    {expenseCurrency && expenseCurrency !== currency && Number(expenseTotalCost) > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium bg-blue-50/70 dark:bg-blue-950/40 p-2 rounded border border-blue-100 dark:border-blue-900/50">
                        <span>Base Currency Equivalent:</span>
                        <span className="font-bold font-mono">
                          ≈ {currency} {convertToBaseCurrency(Number(expenseTotalCost), expenseCurrency, currency, exchangeRates, exchangeRates[expenseCurrency] || 1).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          (@ 1 {expenseCurrency} = {exchangeRates[expenseCurrency] || 1} {currency})
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                      {expenseItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md"
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium text-xs sm:text-sm">{item.name}</p>
                              {expenseRequestAssociation === "FOR_STOCK" && (
                                <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/40">
                                  Restock
                                </Badge>
                              )}
                            </div>
                            {expenseRequestAssociation === "FROM_STOCK" ? (
                              <p className="text-xs text-muted-foreground font-medium">
                                Quantity: {item.quantity} units{" "}
                                <span className="text-emerald-600 font-semibold">(From Stock)</span>
                              </p>
                            ) : (
                              <p className="text-xs text-muted-foreground">
                                {item.quantity} x {activeExpenseSymbol}{(item.price || 0).toFixed(2)} = {activeExpenseSymbol}{((item.quantity || 1) * (item.price || 0)).toFixed(2)}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-primary"
                              onClick={() => handleOpenExpenseItemDialog(item)}
                              title="Edit item"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => handleDeleteExpenseItem(item.id)}
                              title="Delete item"
                            >
                              <XCircle className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      {expenseItems.length === 0 && (
                        <p className="text-xs text-muted-foreground text-center p-4">
                          No items added yet.
                        </p>
                      )}
                    </div>
                    <div className="flex justify-end font-bold text-lg pr-2">
                      {expenseRequestAssociation === "FROM_STOCK" ? (
                        <div className="text-right">
                          <span className="text-base font-bold">
                            Total Items:{" "}
                            {expenseItems.reduce((acc, item) => acc + (item.quantity || 1), 0)} units
                          </span>
                          <span className="text-xs block font-normal text-muted-foreground">
                            (From Stock - No Cost)
                          </span>
                        </div>
                      ) : (
                        <div className="text-right">
                          <span>
                            Total: {activeExpenseSymbol}
                            {expenseItems
                              .reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0)
                              .toFixed(2)}
                          </span>
                          {expenseCurrency && expenseCurrency !== currency && (
                            <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                              ≈ {currency} {convertToBaseCurrency(
                                expenseItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0),
                                expenseCurrency,
                                currency,
                                exchangeRates,
                                exchangeRates[expenseCurrency] || 1
                              ).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                          {expenseRequestAssociation === "FOR_STOCK" && (
                            <span className="text-xs block font-normal text-muted-foreground">
                              ({expenseItems.reduce((acc, item) => acc + (item.quantity || 1), 0)} restock units)
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <Separator className="my-4" />

                <div className="space-y-4">
                  {expenseRequestAssociation !== "FROM_STOCK" && (
                    <>
                      {/* Payment Status */}
                      <div className="space-y-2">
                        <Label>Payment Status</Label>
                        <Select
                          value={expensePaymentStatus}
                          onValueChange={(value) =>
                            handleExpensePaymentStatusChange(value as PaymentStatus)
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Unpaid">Unpaid</SelectItem>
                            <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                            <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Payment History */}
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <Label>Payment History</Label>
                          <Button
                            size="sm"
                            variant="outline"
                            type="button"
                            onClick={handleAddExpensePayment}
                            title="Add Payment"
                          >
                            <PlusCircle className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Add Payment</span>
                          </Button>
                        </div>
                        <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                          {expensePayments.length > 0 ? (
                            expensePayments.map((p) => (
                              <div key={p.id} className="flex items-center gap-2">
                                <Input
                                  type="date"
                                  value={p.date ? format(new Date(p.date), "yyyy-MM-dd") : ""}
                                  onChange={(e) =>
                                    handleUpdateExpensePayment(
                                      p.id,
                                      "date",
                                      new Date(e.target.value).toISOString()
                                    )
                                  }
                                  className="h-8"
                                />
                                <Input
                                  type="number"
                                  placeholder="Enter partial amount..."
                                  value={p.amount === 0 ? "" : p.amount}
                                  onChange={(e) =>
                                    handleUpdateExpensePayment(
                                      p.id,
                                      "amount",
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="h-8"
                                />
                                <Select
                                  value={p.method}
                                  onValueChange={(value) =>
                                    handleUpdateExpensePayment(p.id, "method", value)
                                  }
                                >
                                  <SelectTrigger className="h-8">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {paymentTypes.map((pt) => (
                                      <SelectItem key={pt.id} value={pt.name}>
                                        {pt.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => handleRemoveExpensePayment(p.id)}
                                >
                                  <XCircle className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            ))
                          ) : (
                            <p className="text-xs text-center text-muted-foreground p-2">
                              No payments recorded.
                            </p>
                          )}
                        </div>
                      </div>

                      <Separator className="my-4" />
                    </>
                  )}

                  {/* Supporting Documents */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label>Supporting Documents</Label>
                      <div>
                        <input
                          type="file"
                          ref={expenseFileInputRef}
                          onChange={handleExpenseFileUpload}
                          multiple
                          className="hidden"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isUploadingExpenseDoc}
                          onClick={() => expenseFileInputRef.current?.click()}
                          title="Upload Supporting Document"
                        >
                          {isUploadingExpenseDoc ? (
                            <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <UploadCloud className="mr-0 lg:mr-2 h-4 w-4" />
                          )}
                          <span className="hidden lg:inline">Upload</span>
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                      {expenseDocuments.length > 0 ? (
                        expenseDocuments.map((doc, idx) => {
                          const docPath = typeof doc === "string" ? doc : doc.path;
                          return (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 text-sm p-1"
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                <span className="truncate flex-1">{docPath.split("/").pop()}</span>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive"
                                onClick={() =>
                                  setExpenseDocuments((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                <XCircle className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-center text-muted-foreground p-2">
                          No documents attached.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Approval Status Mode (Moved to Right Column Bottom) */}
                  <div className="space-y-3 p-3 bg-muted/40 border rounded-lg">
                    <Label className="text-xs font-semibold uppercase text-muted-foreground">
                      Approval Status Mode
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={expenseApprovalMode === "ALREADY_APPROVED" ? "default" : "outline"}
                        className={cn(
                          "text-xs font-semibold h-9",
                          expenseApprovalMode === "ALREADY_APPROVED" &&
                            "bg-emerald-600 hover:bg-emerald-700 text-white"
                        )}
                        onClick={() => setExpenseApprovalMode("ALREADY_APPROVED")}
                      >
                        <CheckCircle className="h-3.5 w-3.5 mr-1" />
                        Already Approved by Admin
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={expenseApprovalMode === "PENDING_APPROVAL" ? "default" : "outline"}
                        className={cn(
                          "text-xs font-semibold h-9",
                          expenseApprovalMode === "PENDING_APPROVAL" &&
                            "bg-amber-600 hover:bg-amber-700 text-white"
                        )}
                        onClick={() => setExpenseApprovalMode("PENDING_APPROVAL")}
                      >
                        <Clock className="h-3.5 w-3.5 mr-1" />
                        Pending Admin Approval
                      </Button>
                    </div>

                    {expenseApprovalMode === "ALREADY_APPROVED" ? (
                      <div className="space-y-2 pt-2 border-t">
                        <Label
                          htmlFor="approved-by"
                          className="font-semibold text-xs flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"
                        >
                          <UserCheck className="h-4 w-4 text-emerald-600" />
                          Approved By (Admin / Authority Verbal Approval) *
                        </Label>
                        <Select
                          value={expenseApprovedById || "NONE"}
                          onValueChange={(val) => {
                            const finalVal = val === "NONE" ? "" : val;
                            setExpenseApprovedById(finalVal);
                          }}
                        >
                          <SelectTrigger id="approved-by" className="bg-background h-9 text-xs">
                            <SelectValue placeholder="Select Manager / Authority..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="NONE" className="text-xs">
                              <span className="text-muted-foreground font-normal">-- Nobody --</span>
                            </SelectItem>
                            {users.map((u) => (
                              <SelectItem key={u.id} value={u.id} className="text-xs">
                                {u.name} {u.department ? `(${u.department})` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          Document will carry:{" "}
                          <strong>
                            Approved by:{" "}
                            {users.find((u) => u.id === expenseApprovedById)?.name || "Selected Person"}{" "}
                            (Verbal Request)
                          </strong>
                          .
                        </p>
                      </div>
                    ) : (
                      <div className="p-2.5 bg-amber-500/10 border border-amber-300 rounded text-xs text-amber-900 dark:text-amber-300">
                        <p className="font-semibold flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-amber-600" />
                          Will Save as Pending Admin Approval
                        </p>
                        <p className="text-[11px] mt-1 text-muted-foreground">
                          You can inform the admin of this verbal request directly via WhatsApp or internal chat to get approval, then click <strong>Approve & Fulfill</strong> to disburse and complete.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>

          <DialogFooter className="flex-col sm:flex-row gap-2 pt-3 border-t">
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsVerbalExpenseModalOpen(false)}>
                Cancel
              </Button>
            </div>
            <Button onClick={handleSaveVerbalExpense} disabled={isSubmittingExpense}>
              {isSubmittingExpense ? "Saving..." : editingExpenseId ? "Update Fast Request" : "Save Fast Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: ADD/EDIT REQUISITION ITEM FOR VERBAL EXPENSE */}
      <Dialog open={isExpenseItemDialogOpen} onOpenChange={setIsExpenseItemDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex justify-between items-center pr-6">
              <DialogTitle>
                {editingExpenseItem && expenseItems.some((i) => i.id === editingExpenseItem.id)
                  ? "Edit Requisition Item"
                  : "Add Requisition Item"}
              </DialogTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsExpenseItemDialogOpen(false);
                  setIsExpenseSheetModalOpen(true);
                }}
                className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                title="Paste multiple items via Sheet"
              >
                <FileSpreadsheet className="mr-0 lg:mr-2 h-4 w-4 text-emerald-600" />
                <span className="hidden lg:inline">Sheet (Paste)</span>
              </Button>
            </div>
          </DialogHeader>
          {editingExpenseItem && (
            <div className="space-y-4 py-4">
              <div className="flex items-center space-x-4">
                <label className="flex items-center space-x-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="expense-item-source"
                    checked={!isManualExpenseItem}
                    onChange={() => handleSetManualExpenseItem(false)}
                  />
                  <span>Select from Inventory</span>
                </label>
                <label className="flex items-center space-x-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="expense-item-source"
                    checked={isManualExpenseItem}
                    onChange={() => handleSetManualExpenseItem(true)}
                  />
                  <span>Add Manually</span>
                </label>
              </div>

              {!isManualExpenseItem ? (
                <div className="space-y-2">
                  <Label>Inventory Item</Label>
                  <Popover open={expenseInventoryPopoverOpen} onOpenChange={setExpenseInventoryPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between font-normal text-xs h-9"
                      >
                        <span className="truncate">
                          {editingExpenseItem.inventoryItemId
                            ? (inventory || []).find((i) => i.id === editingExpenseItem.inventoryItemId)?.name
                            : "Select an item..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                      <div className="p-2 border-b">
                        <Input
                          placeholder="Search inventory..."
                          value={expenseInventorySearch}
                          onChange={(e) => setExpenseInventorySearch(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                      <ScrollArea className="h-64">
                        <Accordion type="single" collapsible className="w-full">
                          {inventoryCategories.map((category) => {
                            const categoryItems = (inventory || []).filter(
                              (item) =>
                                item.inventoryCategoryId === category.id &&
                                (expenseInventorySearch === "" ||
                                  item.name.toLowerCase().includes(expenseInventorySearch.toLowerCase()))
                            );
                            if (categoryItems.length === 0) return null;
                            return (
                              <AccordionItem value={category.id} key={category.id}>
                                <AccordionTrigger className="px-4 py-2 text-xs font-semibold hover:no-underline">
                                  {category.name}
                                </AccordionTrigger>
                                <AccordionContent>
                                  <div className="flex flex-col">
                                    {categoryItems.map((item) => (
                                      <Button
                                        key={item.id}
                                        variant="ghost"
                                        className="justify-start h-auto px-4 py-2 text-left text-xs"
                                        onClick={() => handleExpenseInventoryItemSelect(item.id)}
                                        disabled={item.quantity <= 0}
                                      >
                                        <div className="flex items-center gap-2">
                                          <Check
                                            className={cn(
                                              "h-3.5 w-3.5",
                                              editingExpenseItem?.inventoryItemId === item.id
                                                ? "opacity-100 text-emerald-600"
                                                : "opacity-0"
                                            )}
                                          />
                                          <div>
                                            <p className={cn(item.quantity <= 0 ? "text-muted-foreground" : "")}>
                                              {item.name}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground">
                                              {(() => {
                                                const itCurr = item.currency || currency;
                                                const isItFor = itCurr !== currency;
                                                const itSym = getCurrencySymbol(itCurr);
                                                const itConv = isItFor ? convertToBaseCurrency(item.price || 0, itCurr, currency, exchangeRates, item.exchangeRate) : null;
                                                return (
                                                  <>
                                                    {item.quantity} in stock • {itSym}{(item.price || 0).toLocaleString()}
                                                    {isItFor && itConv && (
                                                      <span className="ml-1 text-[10px]">
                                                        (≈ {getCurrencySymbol(currency)}{itConv.baseAmount.toLocaleString()})
                                                      </span>
                                                    )}
                                                  </>
                                                );
                                              })()}
                                            </p>
                                          </div>
                                        </div>
                                      </Button>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                        {(inventory || []).filter(
                          (item) =>
                            expenseInventorySearch !== "" &&
                            item.name.toLowerCase().includes(expenseInventorySearch.toLowerCase())
                        ).length === 0 &&
                          expenseInventorySearch !== "" && (
                            <p className="p-4 text-xs text-center text-muted-foreground">
                              No items found for "{expenseInventorySearch}".
                            </p>
                          )}
                      </ScrollArea>
                    </PopoverContent>
                  </Popover>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="exp-item-name">Item Name *</Label>
                    <Input
                      id="exp-item-name"
                      value={editingExpenseItem.name || ""}
                      onChange={(e) =>
                        setEditingExpenseItem((prev) => (prev ? { ...prev, name: e.target.value } : null))
                      }
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="exp-item-unit-price">Unit Price ({activeExpenseSymbol})</Label>
                      <Input
                        id="exp-item-unit-price"
                        type="number"
                        step="0.01"
                        value={editingExpenseItem.price || 0}
                        onChange={handleExpenseUnitPriceChange}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="exp-item-total-price">Total Price ({activeExpenseSymbol})</Label>
                      <Input
                        id="exp-item-total-price"
                        type="number"
                        step="0.01"
                        value={expenseItemTotalPrice || 0}
                        onChange={handleExpenseTotalPriceChange}
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-2">
                <Label htmlFor="exp-item-qty">Quantity</Label>
                <Input
                  id="exp-item-qty"
                  type="number"
                  min="1"
                  value={editingExpenseItem.quantity || 1}
                  onChange={handleExpenseQuantityChange}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsExpenseItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveExpenseItem}>Save Item</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* ALERT DIALOG: CONFIRM REMOVE INVOICE FROM DESK                            */}
      {/* ========================================================================= */}
      <AlertDialog open={!!invoiceToDelete} onOpenChange={(open) => !open && setInvoiceToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Remove Invoice from Desk?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove Invoice #{invoiceToDelete?.jobOrderNumber || invoiceToDelete?.id} for{" "}
              <strong>{invoiceToDelete?.customerName}</strong> (
              {(() => {
                const iCurr = invoiceToDelete?.currency || currency || "NGN";
                const iRate = invoiceToDelete?.exchangeRate || (exchangeRates && exchangeRates[iCurr]) || 1;
                const isFor = iCurr !== currency;
                const amt = (invoiceToDelete as any)?.computedTotal || invoiceToDelete?.finalCost || 0;
                return (
                  <>
                    {getCurrencySymbol(iCurr)} {amt.toLocaleString()}
                    {isFor && (
                      <span className="text-muted-foreground ml-1">
                        (≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(amt, iCurr, currency, exchangeRates, iRate).baseAmount.toLocaleString()})
                      </span>
                    )}
                  </>
                );
              })()} )?
              <br /><br />
              This will remove the invoice from your Accountant Workflow Desk. It will <strong>NOT</strong> be deleted from the system and remains safely accessible in the Job Orders registry, allowing you to re-import it anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteInvoice}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {isDeleting ? "Removing..." : "Remove from Desk"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* ALERT DIALOG: CONFIRM REMOVE REQUEST FROM DESK                            */}
      {/* ========================================================================= */}
      <AlertDialog open={!!expenseToDelete} onOpenChange={(open) => !open && setExpenseToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Remove Request from Desk?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove Fast Request #{expenseToDelete?.purchaseOrderNumber || expenseToDelete?.id} (
              {(() => {
                const eCurr = expenseToDelete?.currency || (expenseToDelete?.jobOrderId ? jobOrders.find((j) => j.id === expenseToDelete.jobOrderId)?.currency : undefined) || currency || "NGN";
                const eRate = expenseToDelete?.exchangeRate || (expenseToDelete?.jobOrderId ? jobOrders.find((j) => j.id === expenseToDelete.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[eCurr]) || 1;
                const isFor = eCurr !== currency;
                const amt = (expenseToDelete as any)?.computedTotal || expenseToDelete?.totalCost || 0;
                return (
                  <>
                    {getCurrencySymbol(eCurr)} {amt.toLocaleString()}
                    {isFor && (
                      <span className="text-muted-foreground ml-1">
                        (≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(amt, eCurr, currency, exchangeRates, eRate).baseAmount.toLocaleString()})
                      </span>
                    )}
                  </>
                );
              })()} )?
              <br /><br />
              This will remove the request from your Accountant Workflow Desk. It will <strong>NOT</strong> be deleted from the system and remains safely accessible in the Requisitions registry, allowing you to re-import it anytime.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteExpense}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {isDeleting ? "Removing..." : "Remove from Desk"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* ALERT DIALOG: CONFIRM PERMANENT DELETE REQUEST FROM DATABASE              */}
      {/* ========================================================================= */}
      <AlertDialog open={!!permanentRequestToDelete} onOpenChange={(open) => !open && setPermanentRequestToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Permanently Delete Request from Database?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete Request #{permanentRequestToDelete?.purchaseOrderNumber || permanentRequestToDelete?.id} (
              {(() => {
                const rCurr = permanentRequestToDelete?.currency || (permanentRequestToDelete?.jobOrderId ? jobOrders.find((j) => j.id === permanentRequestToDelete.jobOrderId)?.currency : undefined) || currency || "NGN";
                const rRate = permanentRequestToDelete?.exchangeRate || (permanentRequestToDelete?.jobOrderId ? jobOrders.find((j) => j.id === permanentRequestToDelete.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[rCurr]) || 1;
                const isFor = rCurr !== currency;
                const amt = (permanentRequestToDelete as any)?.totalCost || 0;
                return (
                  <>
                    {getCurrencySymbol(rCurr)} {amt.toLocaleString()}
                    {isFor && (
                      <span className="text-muted-foreground ml-1">
                        (≈ {getCurrencySymbol(currency)} {convertToBaseCurrency(amt, rCurr, currency, exchangeRates, rRate).baseAmount.toLocaleString()})
                      </span>
                    )}
                  </>
                );
              })()} )?
              <br /><br />
              This will permanently remove the requisition document from the entire database. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmPermanentDeleteRequest}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 text-white"
            >
              {isDeleting ? "Deleting..." : "Permanently Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ========================================================================= */}
      {/* DIALOG: BOSS ALERT INQUIRY PROMPT                                         */}
      {/* ========================================================================= */}
      <Dialog open={isBossInquiryModalOpen} onOpenChange={setIsBossInquiryModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              {selectedJobOrder?.paymentStatus === "Fully Paid" || (selectedJobOrder as any)?.isTreated
                ? "Invoice Reconciled — Inform Admin"
                : "Prompt Admin for Bank Alert Confirmation"}
            </DialogTitle>
            <DialogDescription>
              {selectedJobOrder?.paymentStatus === "Fully Paid" || (selectedJobOrder as any)?.isTreated
                ? "Inform the admin that this invoice payment has been confirmed and reconciled with records."
                : "Ask the admin to verify if payment arrived in the company bank account."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 py-2">
            <div className="p-3 bg-muted rounded-lg text-sm italic font-mono border whitespace-pre-wrap leading-relaxed">
              {bossInquiryMessage}
            </div>
          </div>

          <DialogFooter className="flex sm:justify-between items-center pt-3 border-t gap-2">
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(bossInquiryMessage);
                toast({ title: "Copied!", description: "Prompt copied to clipboard." });
              }}
              className="gap-2"
            >
              <Copy className="h-4 w-4" /> Copy Message
            </Button>
            <Button
              onClick={() => {
                const encoded = encodeURIComponent(bossInquiryMessage);
                window.open(`https://wa.me/?text=${encoded}`, "_blank");
              }}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ExternalLink className="h-4 w-4" /> Open WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: REQUISITION DETAILS PREVIEW (MATCHING REQUISITIONS PAGE)          */}
      {/* ========================================================================= */}
      <Dialog open={Boolean(requisitionToPreview)} onOpenChange={(open) => !open && setRequisitionToPreview(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <DialogTitle>Requisition Details</DialogTitle>
              {requisitionToPreview?.isMerged && (
                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs">
                  Merged
                </Badge>
              )}
              <Badge variant="outline" className="font-mono text-xs font-semibold">
                {requisitionToPreview?.currency || currency || 'NGN'}
              </Badge>
            </div>
            <DialogDescription>
              Preview of request #{requisitionToPreview?.purchaseOrderNumber || requisitionToPreview?.id?.substring(0, 8)}...
            </DialogDescription>
          </DialogHeader>

          {requisitionToPreview && (() => {
            const previewCurrency = requisitionToPreview.currency || currency || 'NGN';
            const previewSymbol = getCurrencySymbol(previewCurrency);
            const isForStock =
              requisitionToPreview.requestAssociation === 'FOR_STOCK' ||
              requisitionToPreview.jobOrderId === 'FOR_STOCK' ||
              Boolean(requisitionToPreview.isPurchaseForStock);
            const isFromStock =
              !isForStock &&
              (requisitionToPreview.requestAssociation === 'FROM_STOCK' ||
                requisitionToPreview.jobOrderId === 'FROM_STOCK' ||
                Boolean(requisitionToPreview.isStockRequisition));

            const total =
              requisitionToPreview.totalCost && requisitionToPreview.totalCost > 0
                ? requisitionToPreview.totalCost
                : (requisitionToPreview.items || []).reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);

            const requesterUser = users.find((u) => u.id === requisitionToPreview.requestedById);
            const requesterDisplayName = requesterUser?.name || requisitionToPreview.requesterName || "Nobody";
            const creatorUser = requisitionToPreview.createdBy ? users.find((u) => u.id === requisitionToPreview.createdBy) : null;

            return (
              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-1">
                <div className="space-y-1">
                  <h4 className="font-semibold text-sm">Description</h4>
                  <p className="text-sm text-muted-foreground">{requisitionToPreview.description || "N/A"}</p>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-semibold">Request For:</span> {requesterDisplayName}
                  </div>
                  {creatorUser && creatorUser.id !== requisitionToPreview.requestedById && (
                    <div>
                      <span className="font-semibold">Created By:</span> {creatorUser.name}
                    </div>
                  )}
                  <div>
                    <span className="font-semibold">Date:</span>{" "}
                    {requisitionToPreview.date
                      ? (() => {
                          try {
                            return format(new Date(requisitionToPreview.date), 'PPP');
                          } catch {
                            return String(requisitionToPreview.date);
                          }
                        })()
                      : '—'}
                  </div>
                  <div>
                    <span className="font-semibold">Approved By:</span>{" "}
                    {requisitionToPreview.approvedById
                      ? users.find((u) => u.id === requisitionToPreview.approvedById)?.name || "Admin"
                      : (requisitionToPreview.status === "Approved" || requisitionToPreview.status === "Completed" ? "Approved" : "Pending")}
                  </div>
                  {(requisitionToPreview.receivedByName || requisitionToPreview.receivedById) && (
                    <div>
                      <span className="font-semibold">Received By:</span>{" "}
                      <span className="text-emerald-700 font-medium">
                        {requisitionToPreview.receivedByName || users.find((u) => u.id === requisitionToPreview.receivedById)?.name || '—'}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="font-semibold">Status:</span>{" "}
                    <Badge variant={requisitionToPreview.status === 'Approved' ? 'default' : requisitionToPreview.status === 'Completed' ? 'secondary' : 'outline'}>
                      {requisitionToPreview.status}
                    </Badge>
                  </div>
                  <div>
                    <span className="font-semibold">Vendor:</span>{" "}
                    {isFromStock ? "Internal Store" : (requisitionToPreview.vendorName || "—")}
                  </div>
                  <div>
                    <span className="font-semibold">Total Cost:</span>{" "}
                    <span className="font-bold text-foreground">
                      {previewSymbol} {total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {/* Items Requested Table */}
                <div className="space-y-2 pt-2">
                  <h4 className="font-semibold text-sm">Items Requested</h4>
                  {(requisitionToPreview.items || []).length === 0 ? (
                    <p className="text-xs text-muted-foreground italic">
                      No individual items attached (Direct Requisition: {requisitionToPreview.description || "N/A"})
                    </p>
                  ) : (
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50 text-xs">
                            <TableHead>Item</TableHead>
                            <TableHead className="text-right">Qty</TableHead>
                            <TableHead className="text-right">Unit Price</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="text-xs">
                          {requisitionToPreview.items.map((item, idx) => (
                            <TableRow key={item.id || idx}>
                              <TableCell className="font-medium">{item.name || (item as any).description}</TableCell>
                              <TableCell className="text-right">{item.quantity || 1} {(item as any).unit || ''}</TableCell>
                              <TableCell className="text-right">{previewSymbol}{(item.price || 0).toLocaleString()}</TableCell>
                              <TableCell className="text-right font-semibold">
                                {previewSymbol}{((item.price || 0) * (item.quantity || 1)).toLocaleString()}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>

                {/* Attached Documents if any */}
                {(requisitionToPreview.requestDocuments && requisitionToPreview.requestDocuments.length > 0) && (
                  <div className="space-y-2 pt-2">
                    <h4 className="font-semibold text-sm">Attached Documents</h4>
                    <div className="flex flex-wrap gap-2">
                      {requisitionToPreview.requestDocuments.map((docItem: any, dIdx: number) => {
                        const docPath = typeof docItem === 'string' ? docItem : docItem?.path || docItem?.url;
                        const docName = typeof docItem === 'string' ? docItem.split('/').pop() : docItem?.name || docPath;
                        return (
                          <div key={dIdx} className="flex items-center gap-1.5 p-2 bg-muted/50 rounded border text-xs">
                            <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="font-medium truncate max-w-[200px]">{docName}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <DialogFooter className="gap-2 sm:gap-0 border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setRequisitionToPreview(null)}>
              Close
            </Button>
            {requisitionToPreview && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() => {
                  const target = requisitionToPreview;
                  setRequisitionToPreview(null);
                  handleOpenPrintVoucher(target);
                }}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Payment Voucher</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: CONFIRM FUNDS / STOCK RECIPIENT (PHASE 3)                         */}
      {/* ========================================================================= */}
      <Dialog open={isConfirmRecipientModalOpen} onOpenChange={setIsConfirmRecipientModalOpen}>
        <DialogContent className="max-w-md">
          {expenseToConfirmRecipient && (() => {
            const isForStock =
              expenseToConfirmRecipient.requestAssociation === "FOR_STOCK" ||
              expenseToConfirmRecipient.jobOrderId === "FOR_STOCK" ||
              Boolean(expenseToConfirmRecipient.isPurchaseForStock);
            const isFromStock =
              !isForStock && (
                expenseToConfirmRecipient.requestAssociation === "FROM_STOCK" ||
                expenseToConfirmRecipient.jobOrderId === "FROM_STOCK" ||
                Boolean(expenseToConfirmRecipient.isStockRequisition)
              );
            const total =
              expenseToConfirmRecipient.totalCost ||
              (expenseToConfirmRecipient.items || []).reduce((acc: number, it: any) => acc + (it.price || 0) * (it.quantity || 1), 0);
            const appCurr = expenseToConfirmRecipient.currency || currency || "NGN";
            const appSym = getCurrencySymbol(appCurr);

            const targetRequesterName =
              expenseToConfirmRecipient.requesterName ||
              users.find((u) => u.id === expenseToConfirmRecipient.requestedById)?.name ||
              "Requester";

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <HandCoins className="h-5 w-5" />
                    {isForStock
                      ? "Phase 3: Confirm Funds Received & Goods Purchased"
                      : "Phase 3: Confirm Funds Received"}
                  </DialogTitle>
                  <DialogDescription>
                    {isForStock
                      ? "Confirm that the purchaser received the funds and purchased the restocking goods. This moves the order to Stock In & Stock Out for warehouse intake."
                      : "Confirm and record that the approved funds have been handed over/received by the recipient."}
                  </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-3 py-2 text-xs">
                  {/* Summary Info Card */}
                  <div className="p-3 bg-muted/40 rounded-lg space-y-1.5 border">
                    <div className="flex justify-between font-semibold items-baseline gap-2">
                      <span className="text-muted-foreground">Request Ref:</span>
                      <span className="font-mono text-foreground">
                        {expenseToConfirmRecipient.purchaseOrderNumber || `#${expenseToConfirmRecipient.id.slice(0, 8)}`}
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-muted-foreground">Description:</span>
                      <span className="font-medium text-foreground text-right truncate max-w-[220px]">
                        {expenseToConfirmRecipient.description || "Fast Request"}
                      </span>
                    </div>
                    <div className="flex justify-between items-baseline gap-2">
                      <span className="text-muted-foreground">Type:</span>
                      <span className="font-medium text-foreground">
                        {isFromStock ? "From Stock (Physical Items)" : (isForStock ? "For Stock (Restocking)" : "General Expense")}
                      </span>
                    </div>
                    {!isFromStock && total > 0 && (
                      <div className="flex justify-between items-baseline gap-2">
                        <span className="text-muted-foreground">Disbursed Amount:</span>
                        <span className="font-bold text-emerald-700 text-sm">
                          {appSym} {total.toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-baseline gap-2 border-t pt-1.5 mt-1.5">
                      <span className="text-muted-foreground">{isForStock ? "Purchased By:" : "Requested For:"}</span>
                      <span className="font-semibold text-primary">{targetRequesterName}</span>
                    </div>
                  </div>

                  {/* Form Inputs */}
                  <div className="space-y-3 pt-1">
                    <div className="space-y-1.5">
                      <Label htmlFor="recipient-select" className="text-xs font-semibold">
                        {isForStock ? "Staff Who Received Funds & Bought Goods *" : "Who Received the Funds / Stock Items? *"}
                      </Label>
                      <Select value={recipientUserId} onValueChange={setRecipientUserId}>
                        <SelectTrigger id="recipient-select" className="h-9 text-xs">
                          <SelectValue placeholder="Select staff member..." />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id} className="text-xs">
                              {u.name} {u.department ? `(${u.department})` : ""}
                              {u.id === expenseToConfirmRecipient.requestedById ? " — (Requester)" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="recipient-date" className="text-xs font-semibold">
                          Date Received *
                        </Label>
                        <Input
                          id="recipient-date"
                          type="date"
                          className="h-9 text-xs"
                          value={recipientDate}
                          onChange={(e) => setRecipientDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="recipient-channel" className="text-xs font-semibold">
                          Channel / Method
                        </Label>
                        <Select value={recipientChannel} onValueChange={setRecipientChannel}>
                          <SelectTrigger id="recipient-channel" className="h-9 text-xs">
                            <SelectValue placeholder="Method" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Bank Transfer" className="text-xs">Bank Transfer</SelectItem>
                            <SelectItem value="Cash in Hand" className="text-xs">Cash in Hand</SelectItem>
                            <SelectItem value="Petty Cash" className="text-xs">Petty Cash</SelectItem>
                            <SelectItem value="Physical Store Issuance" className="text-xs">Physical Store Issuance</SelectItem>
                            <SelectItem value="Cheque" className="text-xs">Cheque</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="recipient-note" className="text-xs font-semibold">
                        Remarks / Handover Note (Optional)
                      </Label>
                      <Input
                        id="recipient-note"
                        placeholder={isForStock ? "e.g. Purchased from market" : "e.g. Collected at front desk / direct transfer to account"}
                        className="h-9 text-xs"
                        value={recipientNote}
                        onChange={(e) => setRecipientNote(e.target.value)}
                      />
                    </div>

                    {/* Invoice / Receipt Upload & Camera Snap Section */}
                    <div className="p-3 border rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300">
                          <FileText className="w-4 h-4 text-emerald-600" />
                          {isForStock ? "Attach / Snap Vendor Receipt for Restock" : "Attach / Snap Receipt / Invoice (Optional)"}
                        </Label>
                        {recipientInvoiceFile && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs text-destructive hover:bg-destructive/10 px-2"
                            onClick={() => setRecipientInvoiceFile(null)}
                          >
                            <Trash2 className="w-3 h-3 mr-1" /> Remove
                          </Button>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {isForStock
                          ? "Take a photo or upload the vendor receipt/invoice for items purchased from the market. Automatically transferred to Warehouse for stock intake."
                          : "Take a photo or upload vendor invoice, receipt, or payment voucher slip."}
                      </p>

                      <input
                        ref={recipientFileInputRef}
                        type="file"
                        multiple
                        accept="image/*,application/pdf"
                        className="hidden"
                        onChange={async (e) => {
                          const combined = await combineUploadedFiles(e.target.files, "recipient_invoice");
                          if (combined) {
                            setRecipientInvoiceFile(combined);
                          }
                          e.target.value = "";
                        }}
                      />

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 bg-background border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50"
                          onClick={() => recipientFileInputRef.current?.click()}
                        >
                          <Upload className="w-3.5 h-3.5 text-emerald-600" />
                          {recipientInvoiceFile ? "Change File" : "Upload File / PDF"}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5 bg-background border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/50"
                          onClick={() => setIsRecipientCameraOpen(true)}
                        >
                          <Camera className="w-3.5 h-3.5 text-emerald-600" />
                          Snap Photo
                        </Button>
                        {recipientInvoiceFile && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1 bg-background"
                            onClick={() => {
                              const url = URL.createObjectURL(recipientInvoiceFile);
                              window.open(url, "_blank", "noopener,noreferrer");
                              setTimeout(() => URL.revokeObjectURL(url), 60000);
                            }}
                          >
                            <Eye className="w-3.5 w-3.5" />
                            Preview
                          </Button>
                        )}
                      </div>

                      {recipientInvoiceFile && (
                        <div className="flex items-center justify-between p-2 rounded-md border bg-emerald-100/70 dark:bg-emerald-900/40 border-emerald-300 dark:border-emerald-800">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {recipientInvoiceFile.type.startsWith("image/") ? (
                              <div className="w-10 h-10 rounded overflow-hidden shrink-0 border border-emerald-400 bg-black/10">
                                <img
                                  src={URL.createObjectURL(recipientInvoiceFile)}
                                  alt="Snapped Receipt"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <FileText className="w-7 h-7 text-emerald-600 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                                {recipientInvoiceFile.name}
                              </p>
                              <p className="text-[10px] text-muted-foreground font-mono">
                                {(recipientInvoiceFile.size / 1024).toFixed(1)} KB &bull; {recipientInvoiceFile.type.startsWith("image/") ? "Photo / Image" : "Document"}
                              </p>
                            </div>
                          </div>
                          <Badge variant="outline" className="text-[10px] bg-emerald-200/60 dark:bg-emerald-800/60 text-emerald-900 dark:text-emerald-100 shrink-0 ml-2">
                            Ready to Save
                          </Badge>
                        </div>
                      )}

                      {!recipientInvoiceFile && expenseToConfirmRecipient.invoicePath && (
                        <div className="text-[11px] text-muted-foreground italic flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> Existing Document on record: {expenseToConfirmRecipient.invoicePath.split("/").pop()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t">
                  <Button variant="outline" size="sm" onClick={() => setIsConfirmRecipientModalOpen(false)} disabled={isConfirmingRecipient}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    onClick={handleSaveConfirmRecipient}
                    disabled={isConfirmingRecipient}
                  >
                    {isConfirmingRecipient ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Confirming...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isForStock ? "Confirm Purchase & Ready for Intake" : "Confirm Receipt & Complete"}</span>
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Camera Capture Dialog for snapping receipt / invoice */}
      <CameraCaptureDialog
        open={isRecipientCameraOpen}
        onOpenChange={setIsRecipientCameraOpen}
        title="Snap Receipt or Invoice"
        description="Position the receipt or invoice in front of the camera, take the shot, crop or adjust perspective as needed, then click Use This Photo."
        onCapture={(file) => {
          setRecipientInvoiceFile(file);
          setIsRecipientCameraOpen(false);
          toast({
            title: "Receipt Photo Captured!",
            description: `Captured "${file.name}" ready to attach.`,
          });
        }}
      />

      {/* ========================================================================= */}
      {/* DIALOG: CONFIRM BOSS ALERT (MARK PAID / PARTIAL PAYMENT)                  */}
      {/* ========================================================================= */}
      <Dialog open={isConfirmAlertModalOpen} onOpenChange={setIsConfirmAlertModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <CheckCircle className="h-5 w-5" />
              Confirm Bank Alert & Reconcile Payment
            </DialogTitle>
            <DialogDescription>
              Record bank credit alert received from the client for this invoice.
            </DialogDescription>
          </DialogHeader>

          {selectedJobOrder && (() => {
            const total =
              selectedJobOrder.finalCost && selectedJobOrder.finalCost > 0
                ? selectedJobOrder.finalCost
                : (selectedJobOrder.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
            const alreadyPaid = (selectedJobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
            const currentBal = Math.max(0, total - alreadyPaid);
            const alertAmt = Number(confirmAlertAmount) || 0;
            const projectedRemaining = Math.max(0, currentBal - alertAmt);
            const isFull = alertAmt > 0 && projectedRemaining === 0;

            const jobCurr = selectedJobOrder.currency || currency || "NGN";
            const jobRate = selectedJobOrder.exchangeRate || (exchangeRates && exchangeRates[jobCurr]) || 1;
            const isJobForeign = jobCurr !== currency;
            const jobSym = getCurrencySymbol(jobCurr);
            const baseSym = getCurrencySymbol(currency);

            return (
              <div className="flex flex-col gap-3 py-2">
                <div className="p-3 bg-muted/40 rounded-lg text-xs space-y-1.5 border">
                  <div className="text-xs text-muted-foreground uppercase font-semibold">Client & Invoice</div>
                  <div className="font-bold text-sm text-foreground">{selectedJobOrder.customerName}</div>
                  <div className="text-muted-foreground">
                    Job #{selectedJobOrder.jobOrderNumber || selectedJobOrder.id}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t mt-1 font-mono text-[11px]">
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Total Billed:</span>
                      <span className="font-bold">{jobSym} {total.toLocaleString()}</span>
                      {isJobForeign && (
                        <div className="text-[9px] text-muted-foreground font-normal">
                          ≈ {baseSym} {convertToBaseCurrency(total, jobCurr, currency, exchangeRates, jobRate).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Already Paid:</span>
                      <span className="font-bold text-emerald-600">{jobSym} {alreadyPaid.toLocaleString()}</span>
                      {isJobForeign && alreadyPaid > 0 && (
                        <div className="text-[9px] text-emerald-600/80 font-normal">
                          ≈ {baseSym} {convertToBaseCurrency(alreadyPaid, jobCurr, currency, exchangeRates, jobRate).baseAmount.toLocaleString()}
                        </div>
                      )}
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10px]">Current Balance:</span>
                      <span className="font-bold text-rose-600">{jobSym} {currentBal.toLocaleString()}</span>
                      {isJobForeign && (
                        <div className="text-[9px] text-rose-600/80 font-normal">
                          ≈ {baseSym} {convertToBaseCurrency(currentBal, jobCurr, currency, exchangeRates, jobRate).baseAmount.toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <Label htmlFor="confirm-alert-amount" className="text-xs font-semibold">
                    Amount Received in this Alert ({jobSym}) *
                  </Label>
                  <Input
                    id="confirm-alert-amount"
                    type="number"
                    value={confirmAlertAmount}
                    onChange={(e) => setConfirmAlertAmount(e.target.value === "" ? "" : parseFloat(e.target.value))}
                    className="mt-1 font-bold text-base"
                    placeholder="Enter alert amount..."
                  />
                  {isJobForeign && alertAmt > 0 && (
                    <p className="text-xs text-muted-foreground font-medium mt-1">
                      ≈ {baseSym} {convertToBaseCurrency(alertAmt, jobCurr, currency, exchangeRates, jobRate).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base Equivalent)
                    </p>
                  )}
                </div>

                {alertAmt > 0 && (
                  <div className={cn(
                    "p-2.5 rounded-lg border text-xs leading-relaxed",
                    isFull
                      ? "bg-emerald-500/10 border-emerald-300 text-emerald-900 dark:text-emerald-300"
                      : "bg-amber-500/10 border-amber-300 text-amber-900 dark:text-amber-300"
                  )}>
                    <div className="font-semibold flex items-center gap-1.5">
                      {isFull ? <CheckCircle className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-amber-600" />}
                      {isFull ? "Full Settlement" : "Part Payment Alert"}
                    </div>
                    <p className="mt-0.5 text-[11px]">
                      {isFull
                        ? "This alert completes full payment for the invoice. It will be marked Fully Paid and start the 48-Hour Auto-Vanish countdown."
                        : `A balance of ${jobSym} ${projectedRemaining.toLocaleString()}${isJobForeign ? ` (≈ ${baseSym} ${convertToBaseCurrency(projectedRemaining, jobCurr, currency, exchangeRates, jobRate).baseAmount.toLocaleString()})` : ""} will remain. This invoice will STAY ACTIVE on your desk until fully settled.`
                      }
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="confirm-alert-date" className="text-xs">Date Alert Received</Label>
                    <Input
                      id="confirm-alert-date"
                      type="date"
                      value={confirmAlertDate}
                      onChange={(e) => setConfirmAlertDate(e.target.value)}
                      className="mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="confirm-alert-bank" className="text-xs">Bank Credited</Label>
                    <Input
                      id="confirm-alert-bank"
                      value={confirmAlertBank}
                      onChange={(e) => setConfirmAlertBank(e.target.value)}
                      className="mt-1 text-xs"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          <DialogFooter className="pt-2 border-t">
            <Button variant="outline" onClick={() => setIsConfirmAlertModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={async () => {
                if (!selectedJobOrder) return;
                const amt = Number(confirmAlertAmount);
                if (!amt || amt <= 0) {
                  toast({ title: "Invalid Amount", description: "Please enter a valid alert amount received.", variant: "destructive" });
                  return;
                }
                try {
                  const total =
                    selectedJobOrder.finalCost && selectedJobOrder.finalCost > 0
                      ? selectedJobOrder.finalCost
                      : (selectedJobOrder.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
                  const alreadyPaid = (selectedJobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                  const newTotalPaid = alreadyPaid + amt;
                  const isFullySettled = newTotalPaid >= total && total > 0;
                  const newPaymentStatus = isFullySettled ? "Fully Paid" : "Partially Paid";

                  const newPayment: Payment = {
                    id: uid(),
                    amount: amt,
                    date: new Date(confirmAlertDate).toISOString(),
                    method: confirmAlertBank || "Bank Transfer",
                  };

                  const updatedPayments = [...(selectedJobOrder.payments || []), newPayment];
                  const updatedJob: JobOrder = {
                    ...selectedJobOrder,
                    paymentStatus: newPaymentStatus,
                    payments: updatedPayments,
                    isTreated: isFullySettled,
                    treatedAt: isFullySettled ? new Date().toISOString() : undefined,
                    isDeskItem: true,
                  };

                  await updateJobOrder(selectedJobOrder.id, {
                    paymentStatus: newPaymentStatus,
                    payments: updatedPayments,
                    isTreated: isFullySettled,
                    treatedAt: isFullySettled ? new Date().toISOString() : undefined,
                    isDeskItem: true,
                  });

                  setSelectedJobOrder(updatedJob);
                  setIsConfirmAlertModalOpen(false);

                  const jCurr = selectedJobOrder.currency || currency || "NGN";
                  const jSym = getCurrencySymbol(jCurr);

                  toast({
                    title: isFullySettled ? "Alert Confirmed & Invoice Settled" : "Part Payment Alert Confirmed",
                    description: isFullySettled
                      ? `Invoice #${selectedJobOrder.jobOrderNumber} marked as Fully Paid. Reconciliation message is ready to send to admin.`
                      : `Part payment of ${jSym} ${amt.toLocaleString()} recorded. Remaining balance: ${jSym} ${Math.max(0, total - newTotalPaid).toLocaleString()}. Invoice stays active on desk.`,
                  });
                  setIsBossInquiryModalOpen(true);
                } catch (e: any) {
                  toast({ title: "Failed", description: e.message, variant: "destructive" });
                }
              }}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Check className="h-4 w-4" />
              {(() => {
                const total =
                  selectedJobOrder?.finalCost && selectedJobOrder.finalCost > 0
                    ? selectedJobOrder.finalCost
                    : (selectedJobOrder?.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
                const alreadyPaid = (selectedJobOrder?.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                const currentBal = Math.max(0, (total || 0) - alreadyPaid);
                const amt = Number(confirmAlertAmount) || 0;
                return amt >= currentBal && currentBal > 0 ? "Confirm Full Settlement" : "Confirm Alert Received";
              })()}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: PRINT INVOICE MODAL (EXACT SAME AS JOB-ORDERS PAGE)                */}
      {/* ========================================================================= */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Print Preview: Invoice</DialogTitle>
            <DialogDescription>Review the document before printing or downloading.</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 py-2 border-b pb-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Label htmlFor="edit-invoice-number" className="whitespace-nowrap font-semibold text-xs">
                    Invoice Number:
                  </Label>
                  <Input
                    id="edit-invoice-number"
                    value={customInvoiceNumber}
                    onChange={(e) => setCustomInvoiceNumber(e.target.value)}
                    className="w-48 font-mono h-8 text-xs bg-background"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="edit-desk-contact-person" className="whitespace-nowrap font-semibold text-xs">
                    Contact Person:
                  </Label>
                  <Input
                    id="edit-desk-contact-person"
                    value={invoiceCustomContactPerson}
                    onChange={(e) => setInvoiceCustomContactPerson(e.target.value)}
                    placeholder="e.g. EDITI IKOH"
                    className="w-48 h-8 text-xs bg-background"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="desk-invoice-currency-switcher" className="whitespace-nowrap text-xs font-semibold">
                  Display Currency:
                </Label>
                <Select
                  value={selectedInvoicePrintCurrency}
                  onValueChange={(val) => setSelectedInvoicePrintCurrency(val)}
                >
                  <SelectTrigger id="desk-invoice-currency-switcher" className="w-[180px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) - {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Client PO Selector Bar */}
            {selectedJobOrder && (() => {
              const jobOrderPOs = getJobOrderPOs(selectedJobOrder);
              if (jobOrderPOs.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-3 p-2.5 bg-blue-50/60 dark:bg-blue-950/20 rounded-lg border border-blue-200">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="bg-blue-600 text-white border-blue-700 text-[11px] font-bold">
                      Client PO
                    </Badge>
                    <Label className="font-semibold text-xs whitespace-nowrap">
                      Select Client PO to Generate / Print:
                    </Label>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {jobOrderPOs.map((po, idx) => {
                      const isSelected = invoicePoIndex === idx;
                      const suffix = po.suffix || String.fromCharCode(65 + idx);
                      return (
                        <Button
                          key={po.id || idx}
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          className={`h-7 px-2.5 text-xs font-mono ${isSelected ? 'bg-blue-700 hover:bg-blue-800 text-white font-bold' : ''}`}
                          onClick={() => {
                            setInvoicePoIndex(idx);
                            setInvoicePoSuffix(suffix);
                            setInvoiceActivePoNumber(po.poNumber);
                            const base = selectedJobOrder.jobOrderNumber || selectedJobOrder.id;
                            if (base) {
                              setCustomInvoiceNumber(`${base}-${suffix}`);
                            }
                          }}
                        >
                          PO {idx + 1} ({po.poNumber}): Suffix -{suffix}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Delivery Waybill Tranches Selector Bar */}
            {selectedJobOrder && (() => {
              const clientDeliveryWbs = getClientDeliveryWaybills(selectedJobOrder);
              if (clientDeliveryWbs.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-lg border border-emerald-200">
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="bg-emerald-600 text-white border-emerald-700 text-[11px] font-bold">
                      Delivery Waybill
                    </Badge>
                    <Label className="font-semibold text-xs whitespace-nowrap">
                      Invoice by Client Delivery Tranche:
                    </Label>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      variant={!invoiceWaybillTrancheId ? "default" : "outline"}
                      className={`h-7 px-2.5 text-xs ${!invoiceWaybillTrancheId ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold' : ''}`}
                      onClick={() => {
                        setInvoiceWaybillTrancheId(null);
                        setInvoiceWaybillTrancheSuffix(null);
                        setInvoiceActiveWaybillNumber(undefined);
                        setInvoiceActiveWaybillDate(undefined);
                        if (selectedJobOrder.items) {
                          setSelectedItemIdsForInvoice(new Set(selectedJobOrder.items.map(i => i.id)));
                        }
                        const base = selectedJobOrder.jobOrderNumber || selectedJobOrder.id;
                        if (base) {
                          if (invoicePoSuffix) {
                            setCustomInvoiceNumber(`${base}-${invoicePoSuffix}`);
                          } else {
                            setCustomInvoiceNumber(base);
                          }
                        }
                      }}
                    >
                      All Job Items
                    </Button>
                    {clientDeliveryWbs.map((wb, idx) => {
                      const isSelected = invoiceWaybillTrancheId === wb.id;
                      const suffix = wb.waybillTrancheSuffix || `WB${idx + 1}`;
                      const wbNum = wb.documentNumber || `WB-${idx + 1}`;
                      const wbItemsCount = (wb.items || []).length;
                      return (
                        <Button
                          key={wb.id || idx}
                          type="button"
                          size="sm"
                          variant={isSelected ? "default" : "outline"}
                          className={`h-7 px-2.5 text-xs font-mono ${isSelected ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold' : ''}`}
                          onClick={() => {
                            setInvoiceWaybillTrancheId(wb.id);
                            setInvoiceWaybillTrancheSuffix(suffix);
                            setInvoiceActiveWaybillNumber(wbNum);
                            setInvoiceActiveWaybillDate(wb.date);
                            const wbItemIds = new Set((wb.items || []).map(it => it.id));
                            setSelectedItemIdsForInvoice(wbItemIds);
                            const base = selectedJobOrder.jobOrderNumber || selectedJobOrder.id;
                            if (base) {
                              setCustomInvoiceNumber(`${base}-${suffix}`);
                            }
                          }}
                        >
                          Waybill #{idx + 1} ({wbItemsCount} item{wbItemsCount === 1 ? '' : 's'}): Suffix -{suffix}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-3 p-2.5 bg-amber-50/50 dark:bg-amber-950/20 rounded-lg border border-amber-200">
              <div className="flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-amber-600" />
                <Label htmlFor="desk-split-percentage-input" className="font-semibold text-xs whitespace-nowrap">
                  Split Rate & Total (%):
                </Label>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <Input
                    id="desk-split-percentage-input"
                    type="number"
                    min={1}
                    max={100}
                    value={invoiceSplitPercentage}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setInvoiceSplitPercentage(isNaN(val) ? 100 : val);
                    }}
                    className="h-8 text-xs w-20 bg-background font-bold text-center"
                  />
                  <span className="text-xs font-bold">%</span>
                </div>
                <div className="flex items-center gap-1">
                  {[100, 60, 50, 40].map((pct) => (
                    <Button
                      key={pct}
                      type="button"
                      size="sm"
                      variant={invoiceSplitPercentage === pct ? "default" : "outline"}
                      className={`h-7 px-2 text-[11px] ${invoiceSplitPercentage === pct ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''}`}
                      onClick={() => setInvoiceSplitPercentage(pct)}
                    >
                      {pct}%
                    </Button>
                  ))}
                </div>
                {invoiceSplitPercentage !== 100 && (
                  <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300 text-[11px] font-medium">
                    Invoice will show RATE {invoiceSplitPercentage}% & TOTAL {invoiceSplitPercentage}%
                  </Badge>
                )}
              </div>
            </div>

            {taxes && taxes.length > 0 && (
              <div className="space-y-2">
                <Label className="font-semibold text-xs">Select Tax(es) to apply:</Label>
                <div className="flex flex-wrap gap-4">
                  {taxes.map((tax) => (
                    <div key={tax.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`desk-tax-${tax.id}`}
                        checked={selectedTaxIds.has(tax.id)}
                        onCheckedChange={(checked) => {
                          const newSet = new Set(selectedTaxIds);
                          if (checked) newSet.add(tax.id);
                          else newSet.delete(tax.id);
                          setSelectedTaxIds(newSet);
                          syncDeskInvoiceVatWithSelectedTaxes(newSet);
                        }}
                      />
                      <Label htmlFor={`desk-tax-${tax.id}`} className="text-sm font-normal cursor-pointer">
                        {tax.name.includes(`(${tax.rate}%)`) || tax.name.includes(`${tax.rate}%`)
                          ? tax.name
                          : `${tax.name} (${tax.rate}%)`}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {businessProfile?.bankAccounts && businessProfile.bankAccounts.length > 0 && (
              <div className="space-y-3 p-3 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40">
                <div className="space-y-2">
                  <Label className="font-semibold text-xs">Select Bank Account(s) to display on invoice:</Label>
                  <div className="flex flex-wrap gap-4">
                    {businessProfile.bankAccounts.map((acc) => (
                      <div key={acc.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`desk-bank-${acc.id}`}
                          checked={selectedBankIds.has(acc.id)}
                          onCheckedChange={(checked) => {
                            const newSet = new Set(selectedBankIds);
                            if (checked) newSet.add(acc.id);
                            else newSet.delete(acc.id);
                            setSelectedBankIds(newSet);
                          }}
                        />
                        <Label htmlFor={`desk-bank-${acc.id}`} className="text-sm font-normal cursor-pointer">
                          {acc.bankName} ({acc.accountNumber})
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bank Detail Fields toggles (Sort Code, Swift Code, Corresponding Bank) */}
                <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center gap-4 text-xs">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Include in Bank Details:</span>
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="desk-toggle-sort-code"
                      checked={invoiceShowSortCode}
                      onCheckedChange={(checked) => setInvoiceShowSortCode(Boolean(checked))}
                    />
                    <Label htmlFor="desk-toggle-sort-code" className="text-xs font-normal cursor-pointer">
                      Sort Code
                    </Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="desk-toggle-swift-code"
                      checked={invoiceShowSwiftCode}
                      onCheckedChange={(checked) => setInvoiceShowSwiftCode(Boolean(checked))}
                    />
                    <Label htmlFor="desk-toggle-swift-code" className="text-xs font-normal cursor-pointer">
                      Swift Code
                    </Label>
                  </div>
                  <div className="flex items-center space-x-1.5">
                    <Checkbox
                      id="desk-toggle-corresponding-bank"
                      checked={invoiceShowCorrespondingBank}
                      onCheckedChange={(checked) => setInvoiceShowCorrespondingBank(Boolean(checked))}
                    />
                    <Label htmlFor="desk-toggle-corresponding-bank" className="text-xs font-normal cursor-pointer">
                      Corresponding Bank
                    </Label>
                  </div>
                </div>

                {/* Terms of Payment input */}
                <div className="pt-2.5 border-t border-border/60 space-y-1.5">
                  <Label htmlFor="desk-input-payment-terms" className="text-xs font-medium">
                    Terms of Payment (Optional):
                  </Label>
                  <Input
                    id="desk-input-payment-terms"
                    placeholder="e.g., 50% advance payment in NGN upon confirmation, 50% balance in USD upon delivery"
                    value={invoicePaymentTerms}
                    onChange={(e) => setInvoicePaymentTerms(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>
              </div>
            )}

            {/* Client Clean Copy Toggle for Invoice */}
            <div className="p-2.5 rounded-lg border bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="desk-toggle-hide-payment-status"
                  checked={invoiceHidePaymentStatus}
                  onCheckedChange={(checked) => setInvoiceHidePaymentStatus(Boolean(checked))}
                />
                <Label htmlFor="desk-toggle-hide-payment-status" className="text-xs font-semibold cursor-pointer text-slate-800 dark:text-slate-200">
                  Client Copy: Strip Paid/Unpaid watermark, status badge, and Balance Due
                </Label>
              </div>
              <span className="text-[11px] text-muted-foreground italic">(Default for single invoice to client; uncheck for internal company copy)</span>
            </div>

            {/* Rate Schedule / Hide Total Toggle for Rental Orders / Quotes */}
            {(selectedJobOrder?.type === 'Rental') && (
              <div className="p-2.5 rounded-lg border bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="desk-toggle-hide-rental-total"
                    checked={invoiceHideRentalTotal}
                    onCheckedChange={(checked) => setInvoiceHideRentalTotal(Boolean(checked))}
                  />
                  <Label htmlFor="desk-toggle-hide-rental-total" className="text-xs font-semibold cursor-pointer text-emerald-950 dark:text-emerald-200">
                    Rate Schedule Mode: Hide Lump-Sum Total & Amount in Words (Display TOTAL: TBD)
                  </Label>
                </div>
                <span className="text-[11px] text-muted-foreground italic">(Recommended for Rental Quotes with daily rates & conditional replacement charges)</span>
              </div>
            )}

            {/* Document Signatories Configuration */}
            <div className="p-3 rounded-lg border bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/80 space-y-2.5">
              <div className="flex items-center gap-2">
                <FileSignature className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <Label className="font-semibold text-xs text-blue-900 dark:text-blue-300">
                  Document Signatories:
                </Label>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* Initiator (Staff Dropdown) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="desk-initiator-select" className="text-xs font-medium">
                      Document Initiator:
                    </Label>
                    {invoiceInitiatorName && invoiceInitiatorName !== loggedInUser?.name && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceInitiatorName(loggedInUser?.name || '');
                          setInvoiceInitiatorEmail(loggedInUser?.email || '');
                          setInvoiceInitiatorPortfolio(loggedInUser?.portfolio || '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-primary hover:underline"
                        title="Reset to logged-in user"
                      >
                        Reset (Self)
                      </button>
                    )}
                  </div>
                  <Select
                    value={invoiceInitiatorName || loggedInUser?.name || ''}
                    onValueChange={(val) => {
                      const matchedUser = users.find((u) => u.name === val || u.id === val);
                      if (matchedUser) {
                        setInvoiceInitiatorName(matchedUser.name);
                        setInvoiceInitiatorEmail(matchedUser.email || '');
                        setInvoiceInitiatorPortfolio(matchedUser.portfolio || '');
                      } else {
                        setInvoiceInitiatorName(val);
                      }
                    }}
                  >
                    <SelectTrigger id="desk-initiator-select" className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Initiator..." />
                    </SelectTrigger>
                    <SelectContent>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.portfolio ? `— ${u.portfolio}` : (u.department ? `(${u.department})` : '')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {invoiceInitiatorName && (
                    <p className="text-[10.5px] text-muted-foreground truncate">
                      Initiator: <strong className="text-foreground">{invoiceInitiatorName}</strong> {invoiceInitiatorPortfolio ? `(${invoiceInitiatorPortfolio})` : ''}
                    </p>
                  )}
                </div>

                {/* Authorized Signatory (Staff Dropdown) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="desk-auth-signatory-select" className="text-xs font-medium">
                      Authorized Signatory:
                    </Label>
                    {invoiceAuthorizedSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceAuthorizedSignatory('');
                          setInvoiceAuthorizedSignatoryTitle('');
                          if (!invoiceSignerName || invoiceSignerName === invoiceAuthorizedSignatory) {
                            setInvoiceSignerName('');
                            setInvoiceSignerSignatureUrl('');
                          }
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear (Blank)
                      </button>
                    )}
                  </div>
                  <Select
                    value={invoiceAuthorizedSignatory || 'NONE'}
                    onValueChange={(val) => {
                      if (val === 'NONE') {
                        setInvoiceAuthorizedSignatory('');
                        setInvoiceAuthorizedSignatoryTitle('');
                        if (!invoiceSignerName || invoiceSignerName === invoiceAuthorizedSignatory) {
                          setInvoiceSignerName('');
                          setInvoiceSignerSignatureUrl('');
                        }
                      } else {
                        const matchedUser = users.find((u) => u.name === val || u.id === val);
                        if (matchedUser) {
                          const prevAuth = invoiceAuthorizedSignatory;
                          setInvoiceAuthorizedSignatory(matchedUser.name);
                          setInvoiceAuthorizedSignatoryTitle(matchedUser.portfolio || matchedUser.department || 'Authorized Signatory');
                          if (!invoiceSignerName || invoiceSignerName === prevAuth) {
                            setInvoiceSignerName(matchedUser.name);
                            setInvoiceSignerSignatureUrl(matchedUser.signatureUrl || '');
                          }
                        } else {
                          setInvoiceAuthorizedSignatory(val);
                        }
                      }
                    }}
                  >
                    <SelectTrigger id="desk-auth-signatory-select" className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Staff Member..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE" className="text-xs text-muted-foreground">
                        — None (Blank Signature Line) —
                      </SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.portfolio ? `— ${u.portfolio}` : (u.department ? `(${u.department})` : '')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {invoiceAuthorizedSignatory && (
                    <p className="text-[10.5px] text-muted-foreground truncate">
                      Signed by: <strong className="text-foreground">{invoiceAuthorizedSignatory}</strong> {invoiceAuthorizedSignatoryTitle ? `(${invoiceAuthorizedSignatoryTitle})` : ''}
                    </p>
                  )}
                </div>

                {/* Signed By / Signature Affixed (Staff Dropdown) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="desk-signed-by-select" className="text-xs font-medium">
                      Signed By (Signature):
                    </Label>
                    {invoiceSignerName && invoiceSignerName !== invoiceAuthorizedSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceSignerName(invoiceAuthorizedSignatory);
                          const authU = users.find((u) => u.name === invoiceAuthorizedSignatory);
                          setInvoiceSignerSignatureUrl(authU?.signatureUrl || '');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-primary hover:underline"
                        title="Set same as Authorized Signatory"
                      >
                        Same as Auth
                      </button>
                    )}
                  </div>
                  <Select
                    value={invoiceSignerName || invoiceAuthorizedSignatory || 'NONE'}
                    onValueChange={(val) => {
                      if (val === 'NONE') {
                        setInvoiceSignerName('');
                        setInvoiceSignerSignatureUrl('');
                      } else {
                        const matchedUser = users.find((u) => u.name === val || u.id === val);
                        if (matchedUser) {
                          setInvoiceSignerName(matchedUser.name);
                          setInvoiceSignerSignatureUrl(matchedUser.signatureUrl || '');
                        } else {
                          setInvoiceSignerName(val);
                          setInvoiceSignerSignatureUrl('');
                        }
                      }
                    }}
                  >
                    <SelectTrigger id="desk-signed-by-select" className="h-8 text-xs bg-background">
                      <SelectValue placeholder="Select Signer..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE" className="text-xs text-muted-foreground">
                        — None (Blank Signature) —
                      </SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={u.name} className="text-xs">
                          {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {invoiceSignerName && (
                    <p className="text-[10.5px] truncate">
                      {invoiceAuthorizedSignatory && invoiceSignerName.trim().toLowerCase() !== invoiceAuthorizedSignatory.trim().toLowerCase() ? (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          Signing <span className="underline">For:</span> {invoiceAuthorizedSignatory}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Signing for themself
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Customer Signatory */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="desk-customer-signatory-input" className="text-xs font-medium">
                      Customer Signatory:
                    </Label>
                    {invoiceCustomerSignatory && (
                      <button
                        type="button"
                        onClick={() => setInvoiceCustomerSignatory('')}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear (Blank)
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(invoiceCustomContactPerson || selectedJobOrder?.contactPerson) && (
                      <button
                        type="button"
                        onClick={() => setInvoiceCustomerSignatory(invoiceCustomContactPerson || selectedJobOrder?.contactPerson || '')}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          invoiceCustomerSignatory === (invoiceCustomContactPerson || selectedJobOrder?.contactPerson)
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Contact: {invoiceCustomContactPerson || selectedJobOrder?.contactPerson}
                      </button>
                    )}
                    {selectedJobOrder?.customerName && (
                      <button
                        type="button"
                        onClick={() => setInvoiceCustomerSignatory(selectedJobOrder?.customerName || '')}
                        className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                          invoiceCustomerSignatory === selectedJobOrder?.customerName
                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        Client: {selectedJobOrder.customerName}
                      </button>
                    )}
                  </div>
                  <Input
                    id="desk-customer-signatory-input"
                    value={invoiceCustomerSignatory}
                    onChange={(e) => setInvoiceCustomerSignatory(e.target.value)}
                    placeholder="Enter signatory or company name..."
                    className="h-8 text-xs bg-background"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Printed under line. Signature space remains blank for physical signing.
                  </p>
                </div>
              </div>
            </div>

            {selectedJobOrder?.items && selectedJobOrder.items.length > 0 && (
              <div className="space-y-2 border-t pt-2">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold text-xs">
                    Select Items for Invoice ({selectedInvoiceItems.length} of {selectedJobOrder.items.length} selected):
                  </Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => setSelectedItemIdsForInvoice(new Set(selectedJobOrder.items.map((i) => i.id)))}
                    >
                      Select All
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => setSelectedItemIdsForInvoice(new Set())}
                    >
                      Clear
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 max-h-24 overflow-y-auto p-2 bg-muted/50 rounded-md">
                  {selectedJobOrder.items.map((item) => (
                    <div key={item.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`desk-item-${item.id}`}
                        checked={selectedItemIdsForInvoice.has(item.id)}
                        onCheckedChange={(checked) => {
                          const newSet = new Set(selectedItemIdsForInvoice);
                          if (checked) newSet.add(item.id);
                          else newSet.delete(item.id);
                          setSelectedItemIdsForInvoice(newSet);
                        }}
                      />
                      <Label htmlFor={`desk-item-${item.id}`} className="text-xs font-normal cursor-pointer">
                        {item.description} (Qty: {item.quantity})
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0">
            <ScrollArea className="h-full bg-secondary rounded-md p-4">
              <div className="flex justify-center">
                {selectedJobOrder && (
                  <PrintableDocument
                    ref={printContainerRef}
                    data={selectedJobOrder}
                    type="Invoice"
                    items={selectedInvoiceItems}
                    customInvoiceNumber={customInvoiceNumber || selectedJobOrder.jobOrderNumber}
                    selectedBankAccounts={selectedBankAccounts}
                    selectedTaxes={selectedTaxesList}
                    recipientName={selectedJobOrder.customerName}
                    recipientAddress={selectedJobOrder.customerAddress || ""}
                    displayCurrency={selectedInvoicePrintCurrency}
                    conversionRate={invoicePrintConversion.rate}
                    originalCurrency={selectedJobOrder.currency || currency || "NGN"}
                    splitPercentage={invoiceSplitPercentage}
                    selectedPoIndex={invoicePoIndex}
                    selectedPoSuffix={invoicePoSuffix}
                    activePoNumber={invoiceActivePoNumber}
                    activeWaybillNumber={invoiceActiveWaybillNumber}
                    activeWaybillDate={invoiceActiveWaybillDate}
                    authorizedSignatory={invoiceAuthorizedSignatory}
                    authorizedSignatoryTitle={invoiceAuthorizedSignatoryTitle}
                    signerName={invoiceSignerName}
                    signerSignatureUrl={invoiceSignerSignatureUrl}
                    contactPerson={invoiceCustomContactPerson}
                    customerSignatory={invoiceCustomerSignatory || undefined}
                    showSortCode={invoiceShowSortCode}
                    showSwiftCode={invoiceShowSwiftCode}
                    showCorrespondingBank={invoiceShowCorrespondingBank}
                    paymentTerms={invoicePaymentTerms}
                    hideInvoicePaymentStatus={invoiceHidePaymentStatus}
                    hideRentalTotal={invoiceHideRentalTotal}
                    initiatorName={invoiceInitiatorName}
                    initiatorEmail={invoiceInitiatorEmail}
                    initiatorPortfolio={invoiceInitiatorPortfolio}
                  />
                )}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2 pt-2 border-t">
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsPrintModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="outline" onClick={handleGenerateInvoiceExcel} disabled={isGeneratingExcel}>
                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4" />} Download Excel
              </Button>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleDownloadInvoicePdf} disabled={isGeneratingPdf}>
                {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4" />} Download PDF
              </Button>
              <Button variant="secondary" onClick={handlePrintInvoice}>
                <Printer className="mr-2 h-4 w-4" /> Print Invoice
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: PRINT REQUISITION / VOUCHER (EXACT SAME AS REQUESTS PAGE)         */}
      {/* ========================================================================= */}
      <Dialog open={isPrintVoucherModalOpen} onOpenChange={setIsPrintVoucherModalOpen}>
        <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
          <DialogHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <DialogTitle>Print Preview: Purchase Requisition / Voucher</DialogTitle>
              <Button
                type="button"
                size="sm"
                variant={isVoucherCompanionOpen ? "default" : "outline"}
                onClick={() => setIsVoucherCompanionOpen(!isVoucherCompanionOpen)}
                className={`h-7 px-2.5 text-xs font-semibold gap-1.5 shadow-xs transition-all ${
                  isVoucherCompanionOpen
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border-0'
                    : 'border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
                <span>{isVoucherCompanionOpen ? 'Hide Companion' : 'Document Companion'}</span>
              </Button>
            </div>
            <DialogDescription>Review the requisition document before printing or downloading.</DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 py-1 border-b pb-3 max-h-[42vh] overflow-y-auto pr-1">
            {/* Request Preview Companion Walkthrough */}
            {isVoucherCompanionOpen && selectedExpense && (
              <RequestPreviewCompanion
                isOpen={isVoucherCompanionOpen}
                onClose={() => setIsVoucherCompanionOpen(false)}
                documentType="Requisition"
                request={selectedExpense}
                selectedPrintCurrency={selectedVoucherPrintCurrency}
                onCurrencyChange={setSelectedVoucherPrintCurrency}
                splitPercentage={voucherSplitPercentage}
                onSplitPercentageChange={setVoucherSplitPercentage}
                headerStyle={voucherHeaderStyle}
                hasHeaderBanner={Boolean(businessProfile?.headerBannerUrl)}
                onHeaderStyleChange={setVoucherHeaderStyle}
                isRequestMode={isVoucherRequestMode}
                onIsRequestModeChange={(val) => {
                  setIsVoucherRequestMode(val);
                  if (val) setIsVoucherVendorMode(false);
                }}
                isVendorMode={isVoucherVendorMode}
                onIsVendorModeChange={(val) => {
                  setIsVoucherVendorMode(val);
                  if (val) setIsVoucherRequestMode(false);
                }}
                users={users}
                loggedInUser={loggedInUser}
                requesterSignatory={voucherRequesterSignatory}
                requesterSignatoryTitle={voucherRequesterSignatoryTitle}
                onRequesterSignatoryChange={(name, title) => {
                  setVoucherRequesterSignatory(name);
                  setVoucherRequesterSignatoryTitle(title);
                }}
                requesterSignerName={voucherRequesterSignerName}
                requesterSignatureUrl={voucherRequesterSignatureUrl}
                onRequesterSignerChange={(name, sigUrl) => {
                  setVoucherRequesterSignerName(name);
                  setVoucherRequesterSignatureUrl(sigUrl);
                }}
                authorizerSignatory={voucherAuthorizerSignatory}
                authorizerSignatoryTitle={voucherAuthorizerSignatoryTitle}
                onAuthorizerSignatoryChange={(name, title) => {
                  setVoucherAuthorizerSignatory(name);
                  setVoucherAuthorizerSignatoryTitle(title);
                }}
                authorizerSignerName={voucherAuthorizerSignerName}
                authorizerSignatureUrl={voucherAuthorizerSignatureUrl}
                onAuthorizerSignerChange={(name, sigUrl) => {
                  setVoucherAuthorizerSignerName(name);
                  setVoucherAuthorizerSignatureUrl(sigUrl);
                }}
                receivedBySignatory={voucherReceivedBySignatory}
                receivedBySignatoryTitle={voucherReceivedBySignatoryTitle}
                onReceivedBySignatoryChange={(name, title) => {
                  setVoucherReceivedBySignatory(name);
                  setVoucherReceivedBySignatoryTitle(title);
                }}
                receivedBySignerName={voucherReceivedBySignerName}
                receivedBySignatureUrl={voucherReceivedBySignatureUrl}
                onReceivedBySignerChange={(name, sigUrl) => {
                  setVoucherReceivedBySignerName(name);
                  setVoucherReceivedBySignatureUrl(sigUrl);
                }}
                onDownloadPdf={handleDownloadVoucherPdf}
                onDownloadExcel={handleGenerateVoucherExcel}
                onPrint={handlePrintVoucher}
              />
            )}

            {!isVoucherCompanionOpen && (
              <div className="flex items-center justify-between p-2 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/40 text-xs">
                <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                  <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Need guidance? The Document Companion walks you through currency, split %, request mode, signatories & signatures step-by-step.</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsVoucherCompanionOpen(true)}
                  className="h-6 px-2 text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white font-medium shrink-0"
                >
                  Start Companion
                </Button>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 p-2.5 bg-muted/40 rounded-lg border">
              <div className="text-xs text-muted-foreground">
                Original Currency: <span className="font-semibold text-foreground">{selectedExpense?.currency || currency || "NGN"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="desk-voucher-currency" className="whitespace-nowrap text-xs font-semibold">
                  Display Currency:
                </Label>
                <Select
                  value={selectedVoucherPrintCurrency}
                  onValueChange={(val) => setSelectedVoucherPrintCurrency(val)}
                >
                  <SelectTrigger id="desk-voucher-currency" className="w-[180px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) - {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 p-2.5 bg-amber-50/50 dark:bg-amber-950/20 rounded-lg border border-amber-200">
              <div className="flex items-center gap-1.5">
                <Percent className="h-4 w-4 text-amber-600" />
                <Label htmlFor="desk-voucher-split-percentage-input" className="font-semibold text-xs whitespace-nowrap">
                  Split Rate & Total (%):
                </Label>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <Input
                    id="desk-voucher-split-percentage-input"
                    type="number"
                    min={1}
                    max={100}
                    value={voucherSplitPercentage}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setVoucherSplitPercentage(isNaN(val) ? 100 : val);
                    }}
                    className="h-8 text-xs w-20 bg-background font-bold text-center"
                  />
                  <span className="text-xs font-bold">%</span>
                </div>
                <div className="flex items-center gap-1">
                  {[100, 60, 50, 40].map((pct) => (
                    <Button
                      key={pct}
                      type="button"
                      size="sm"
                      variant={voucherSplitPercentage === pct ? "default" : "outline"}
                      className={`h-7 px-2 text-[11px] ${voucherSplitPercentage === pct ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''}`}
                      onClick={() => setVoucherSplitPercentage(pct)}
                    >
                      {pct}%
                    </Button>
                  ))}
                </div>
                {voucherSplitPercentage !== 100 && (
                  <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300 text-[11px] font-medium">
                    Voucher will show RATE {voucherSplitPercentage}% & TOTAL {voucherSplitPercentage}%
                  </Badge>
                )}
              </div>

              {/* Request Mode Toggle (Request from Client) */}
              <div className="flex items-center gap-2 p-1.5 px-2.5 bg-blue-50/70 dark:bg-blue-950/20 rounded-md border border-blue-200 dark:border-blue-800">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="voucher-request-mode-switch"
                    checked={isVoucherRequestMode}
                    onCheckedChange={(val) => {
                      setIsVoucherRequestMode(val);
                      if (val) setIsVoucherVendorMode(false);
                    }}
                  />
                  <Label htmlFor="voucher-request-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-blue-900 dark:text-blue-200">
                    <ClipboardList className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    <span>Request Mode</span>
                  </Label>
                </div>
                {isVoucherRequestMode && (
                  <Badge variant="outline" className="bg-blue-100 text-blue-800 border-blue-300 text-[10px] font-medium hidden sm:inline-flex">
                    Hides pricing, Total Cost & Received By
                  </Badge>
                )}
              </div>
              {/* Vendor Mode Toggle */}
              <div className="flex items-center gap-2 p-1.5 px-2.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-800">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="voucher-vendor-mode-switch"
                    checked={isVoucherVendorMode}
                    onCheckedChange={(val) => {
                      setIsVoucherVendorMode(val);
                      if (val) setIsVoucherRequestMode(false);
                    }}
                  />
                  <Label htmlFor="voucher-vendor-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
                    <Store className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Vendor Mode</span>
                  </Label>
                </div>
                {isVoucherVendorMode && (
                  <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-medium hidden sm:inline-flex">
                    Removes Balance Due &amp; Qty Stocked In
                  </Badge>
                )}
              </div>
            </div>

            {/* Document Signatories Card */}
            <div className="p-3 bg-slate-50/70 dark:bg-slate-900/40 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSignature className="h-4 w-4 text-blue-600" />
                  <span className="font-semibold text-xs text-foreground">Document Signatories:</span>
                </div>
                <span className="text-[11px] text-muted-foreground">Select signers or use &ldquo;Sign For&rdquo;</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* 1. Requested By */}
                <div className="p-2.5 rounded border bg-background space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">1. Requested By:</Label>
                    {voucherRequesterSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoucherRequesterSignatory('');
                          setVoucherRequesterSignerName('');
                          setVoucherRequesterSignatureUrl('');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
                    <Select
                      value={voucherRequesterSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherRequesterSignatory('');
                          setVoucherRequesterSignatoryTitle('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          const name = u ? u.name : val;
                          setVoucherRequesterSignatory(name);
                          setVoucherRequesterSignatoryTitle(u?.portfolio || u?.department || 'Requester');
                          if (!voucherRequesterSignerName) {
                            setVoucherRequesterSignerName(name);
                            setVoucherRequesterSignatureUrl(u?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Requester..." />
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
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
                      {voucherRequesterSignerName && voucherRequesterSignatory && voucherRequesterSignerName !== voucherRequesterSignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoucherRequesterSignerName(voucherRequesterSignatory);
                            const u = users.find(x => x.name === voucherRequesterSignatory);
                            setVoucherRequesterSignatureUrl(u?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Same as Req
                        </button>
                      )}
                    </div>
                    <Select
                      value={voucherRequesterSignerName || voucherRequesterSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherRequesterSignerName('');
                          setVoucherRequesterSignatureUrl('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          setVoucherRequesterSignerName(u ? u.name : val);
                          setVoucherRequesterSignatureUrl(u?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer..." />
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
                  {voucherRequesterSignerName && (
                    <div className="pt-0.5">
                      {voucherRequesterSignatory && voucherRequesterSignerName.trim().toLowerCase() !== voucherRequesterSignatory.trim().toLowerCase() ? (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                          Signing <span className="underline">For:</span> {voucherRequesterSignatory}
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                          Signing for themself
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Approved By */}
                <div className="p-2.5 rounded border bg-background space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">2. Approved By:</Label>
                    {voucherAuthorizerSignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoucherAuthorizerSignatory('');
                          setVoucherAuthorizerSignerName('');
                          setVoucherAuthorizerSignatureUrl('');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
                    <Select
                      value={voucherAuthorizerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherAuthorizerSignatory('');
                          setVoucherAuthorizerSignatoryTitle('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          const name = u ? u.name : val;
                          setVoucherAuthorizerSignatory(name);
                          setVoucherAuthorizerSignatoryTitle(u?.portfolio || u?.department || 'Authorizer / Approver');
                          if (!voucherAuthorizerSignerName) {
                            setVoucherAuthorizerSignerName(name);
                            setVoucherAuthorizerSignatureUrl(u?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Authorizer..." />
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
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
                      {voucherAuthorizerSignerName && voucherAuthorizerSignatory && voucherAuthorizerSignerName !== voucherAuthorizerSignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoucherAuthorizerSignerName(voucherAuthorizerSignatory);
                            const u = users.find(x => x.name === voucherAuthorizerSignatory);
                            setVoucherAuthorizerSignatureUrl(u?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Same as Auth
                        </button>
                      )}
                    </div>
                    <Select
                      value={voucherAuthorizerSignerName || voucherAuthorizerSignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherAuthorizerSignerName('');
                          setVoucherAuthorizerSignatureUrl('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          setVoucherAuthorizerSignerName(u ? u.name : val);
                          setVoucherAuthorizerSignatureUrl(u?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer..." />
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
                  {voucherAuthorizerSignerName && (
                    <div className="pt-0.5">
                      {voucherAuthorizerSignatory && voucherAuthorizerSignerName.trim().toLowerCase() !== voucherAuthorizerSignatory.trim().toLowerCase() ? (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                          Signing <span className="underline">For:</span> {voucherAuthorizerSignatory}
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                          Signing for themself
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Received By */}
                <div className={`p-2.5 rounded border bg-background space-y-2 ${isVoucherRequestMode ? 'opacity-50 pointer-events-none' : ''}`}>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      3. Received By: {isVoucherRequestMode && <span className="text-[10px] font-normal text-muted-foreground">(Hidden in Request Mode)</span>}
                    </Label>
                    {!isVoucherRequestMode && voucherReceivedBySignatory && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoucherReceivedBySignatory('');
                          setVoucherReceivedBySignerName('');
                          setVoucherReceivedBySignatureUrl('');
                        }}
                        className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] text-muted-foreground">Signatory (Name on form):</Label>
                    <Select
                      disabled={isVoucherRequestMode}
                      value={voucherReceivedBySignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherReceivedBySignatory('');
                          setVoucherReceivedBySignatoryTitle('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          const name = u ? u.name : val;
                          setVoucherReceivedBySignatory(name);
                          setVoucherReceivedBySignatoryTitle(u?.portfolio || u?.department || 'Received By');
                          if (!voucherReceivedBySignerName) {
                            setVoucherReceivedBySignerName(name);
                            setVoucherReceivedBySignatureUrl(u?.signatureUrl || '');
                          }
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Receiver..." />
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
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] text-muted-foreground">Signed By (Signature):</Label>
                      {voucherReceivedBySignerName && voucherReceivedBySignatory && voucherReceivedBySignerName !== voucherReceivedBySignatory && (
                        <button
                          type="button"
                          onClick={() => {
                            setVoucherReceivedBySignerName(voucherReceivedBySignatory);
                            const u = users.find(x => x.name === voucherReceivedBySignatory);
                            setVoucherReceivedBySignatureUrl(u?.signatureUrl || '');
                          }}
                          className="text-[10px] text-indigo-600 hover:underline"
                        >
                          Same as Rec
                        </button>
                      )}
                    </div>
                    <Select
                      disabled={isVoucherRequestMode}
                      value={voucherReceivedBySignerName || voucherReceivedBySignatory || 'NONE'}
                      onValueChange={(val) => {
                        if (val === 'NONE') {
                          setVoucherReceivedBySignerName('');
                          setVoucherReceivedBySignatureUrl('');
                        } else {
                          const u = users.find(x => x.name === val || x.id === val);
                          setVoucherReceivedBySignerName(u ? u.name : val);
                          setVoucherReceivedBySignatureUrl(u?.signatureUrl || '');
                        }
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs bg-background">
                        <SelectValue placeholder="Select Signer..." />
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
                  {!isVoucherRequestMode && voucherReceivedBySignerName && (
                    <div className="pt-0.5">
                      {voucherReceivedBySignatory && voucherReceivedBySignerName.trim().toLowerCase() !== voucherReceivedBySignatory.trim().toLowerCase() ? (
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold block truncate">
                          Signing <span className="underline">For:</span> {voucherReceivedBySignatory}
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium block truncate">
                          Signing for themself
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <ScrollArea className="h-full bg-secondary rounded-md p-4">
              <div className="flex justify-center">
                {selectedExpense && (
                  <PrintableRequest
                    ref={printVoucherRef}
                    data={selectedExpense}
                    type="Requisition"
                    displayCurrency={selectedVoucherPrintCurrency}
                    conversionRate={voucherPrintConversion.rate}
                    originalCurrency={selectedExpense.currency || currency || "NGN"}
                    splitPercentage={voucherSplitPercentage}
                    isRequestMode={isVoucherRequestMode}
                    isVendorMode={isVoucherVendorMode}
                    requesterSignatory={voucherRequesterSignatory}
                    requesterSignatoryTitle={voucherRequesterSignatoryTitle}
                    requesterSignerName={voucherRequesterSignerName}
                    requesterSignatureUrl={voucherRequesterSignatureUrl}
                    authorizerSignatory={voucherAuthorizerSignatory}
                    authorizerSignatoryTitle={voucherAuthorizerSignatoryTitle}
                    authorizerSignerName={voucherAuthorizerSignerName}
                    authorizerSignatureUrl={voucherAuthorizerSignatureUrl}
                    receivedBySignatory={voucherReceivedBySignatory}
                    receivedBySignatoryTitle={voucherReceivedBySignatoryTitle}
                    receivedBySignerName={voucherReceivedBySignerName}
                    receivedBySignatureUrl={voucherReceivedBySignatureUrl}
                  />
                )}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2 pt-2 border-t">
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setIsPrintVoucherModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="outline" onClick={handleGenerateVoucherExcel} disabled={isGeneratingExcel}>
                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4" />} Download Excel
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleDownloadVoucherPdf}
                disabled={isGeneratingPdf}
              >
                {isGeneratingPdf ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="mr-2 h-4 w-4" />
                )}
                Download PDF
              </Button>
              <Button variant="secondary" onClick={handlePrintVoucher}>
                <Printer className="mr-2 h-4 w-4" /> Print Requisition
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: SHARING HUB: FAST INVOICE (WHATSAPP, INTERNAL CHAT, COPY)         */}
      {/* ========================================================================= */}
      <Dialog open={isShareInvoiceModalOpen} onOpenChange={setIsShareInvoiceModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Share2 className="h-5 w-5 text-emerald-600" />
              {invoiceToShare?.paymentStatus === "Fully Paid" || (invoiceToShare as any)?.isTreated
                ? "Share Invoice Payment Reconciliation"
                : "Share Invoice & Prompt Admin for Alert"}
            </DialogTitle>
            <DialogDescription>
              {invoiceToShare?.paymentStatus === "Fully Paid" || (invoiceToShare as any)?.isTreated
                ? "Inform the admin that this invoice has been paid and reconciled with our records."
                : "Notify the admin outside the app via WhatsApp or send directly via internal chat."}
            </DialogDescription>
          </DialogHeader>

          {invoiceToShare && (
            <div className="flex flex-col gap-4 py-2">
              <div className="p-3 bg-muted/50 rounded-lg text-xs space-y-1 border">
                {(() => {
                  const invCurr = invoiceToShare.currency || currency || "NGN";
                  const invRate = invoiceToShare.exchangeRate || (exchangeRates && exchangeRates[invCurr]) || 1;
                  const isFor = invCurr !== currency;
                  const cost = invoiceToShare.finalCost || 0;
                  const conv = convertToBaseCurrency(cost, invCurr, currency, exchangeRates, invRate);
                  return (
                    <div className="flex justify-between font-semibold text-foreground items-baseline gap-2">
                      <span>Invoice #{invoiceToShare.jobOrderNumber}</span>
                      <div className="text-right">
                        <span className="text-emerald-600 font-bold">{getCurrencySymbol(invCurr)} {cost.toLocaleString()}</span>
                        {isFor && (
                          <div className="text-[10px] text-muted-foreground font-normal">
                            ≈ {getCurrencySymbol(currency)} {conv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
                <div className="text-muted-foreground">Client: {invoiceToShare.customerName}</div>
                <div className="text-muted-foreground">Status: {invoiceToShare.paymentStatus || "Unpaid"}</div>
              </div>

              {/* Message Preview */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Formatted Notification Message</Label>
                <div className="p-3 bg-muted rounded-lg text-xs font-mono border whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                  {invoiceShareMessage}
                </div>
              </div>

              {/* Internal Chat Dispatch */}
              <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 space-y-2.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                  <Send className="h-3.5 w-3.5" />
                  Send via Internal Chat (In-App Direct Message)
                </Label>
                <div className="flex gap-2">
                  <Select
                    value={selectedBossForInvoiceChat}
                    onValueChange={setSelectedBossForInvoiceChat}
                  >
                    <SelectTrigger className="flex-1 h-9 text-xs bg-background">
                      <SelectValue placeholder="Select Boss / Manager..." />
                    </SelectTrigger>
                    <SelectContent>
                      {managerUsers.map((m) => (
                        <SelectItem key={m.id} value={m.id} className="text-xs">
                          {m.name} {m.department ? `(${m.department})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="h-9 gap-1 text-xs"
                    disabled={isSendingInvoiceChat || !selectedBossForInvoiceChat}
                    onClick={async () => {
                      setIsSendingInvoiceChat(true);
                      await handleSendInternalChatMessage(selectedBossForInvoiceChat, invoiceShareMessage);
                      setIsSendingInvoiceChat(false);
                    }}
                  >
                    {isSendingInvoiceChat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Send Chat
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex sm:justify-between items-center pt-3 border-t gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(invoiceShareMessage);
                toast({ title: "Copied!", description: "Notification copied to clipboard." });
              }}
              className="gap-1.5"
            >
              <Copy className="h-4 w-4" /> Copy Message
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const encoded = encodeURIComponent(invoiceShareMessage);
                window.open(`https://wa.me/?text=${encoded}`, "_blank");
              }}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ExternalLink className="h-4 w-4" /> Share to WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: SHARING HUB: VERBAL EXPENSE (WHATSAPP, INTERNAL CHAT, COPY)       */}
      {/* ========================================================================= */}
      <Dialog open={isShareExpenseModalOpen} onOpenChange={setIsShareExpenseModalOpen}>
        <DialogContent className="max-w-lg">
          {(() => {
            const exp = expenseToShare || selectedExpense;
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                    <Share2 className="h-5 w-5 text-rose-600" />
                    {exp?.status === "Pending" && !exp?.isTreated
                      ? "Inform Admin for Approval (Verbal Request)"
                      : "Share Verbal Request Fulfillment Notification"}
                  </DialogTitle>
                  <DialogDescription>
                    {exp?.status === "Pending" && !exp?.isTreated
                      ? "Inform the admin of a verbal request that needs his/her approval via WhatsApp or internal chat."
                      : "Inform the admin that this approved verbal request has been fulfilled and documented."}
                  </DialogDescription>
                </DialogHeader>

                {exp && (
                  <div className="flex flex-col gap-4 py-2">
                    <div className="p-3 bg-muted/50 rounded-lg text-xs space-y-1 border">
                      {(() => {
                        const isShareFromStock =
                          exp.requestAssociation === "FROM_STOCK" ||
                          exp.jobOrderId === "FROM_STOCK" ||
                          Boolean(exp.isStockRequisition);
                        const expCurr = exp.currency || (exp.jobOrderId ? jobOrders.find((j) => j.id === exp.jobOrderId)?.currency : undefined) || currency || "NGN";
                        const expRate = exp.exchangeRate || (exp.jobOrderId ? jobOrders.find((j) => j.id === exp.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[expCurr]) || 1;
                        const isForeign = expCurr !== currency;
                        const expSym = getCurrencySymbol(expCurr);
                        const baseSym = getCurrencySymbol(currency);
                        const cost = exp.totalCost || 0;
                        const conv = convertToBaseCurrency(cost, expCurr, currency, exchangeRates, expRate);
                        return (
                          <>
                            <div className="flex justify-between font-semibold text-foreground items-baseline gap-2">
                              <span>PO #{exp.purchaseOrderNumber || exp.id.substring(0, 8)}</span>
                              <div className="text-right">
                                <span className="text-rose-600 font-bold">
                                  {isShareFromStock ? "—" : `${expSym} ${cost.toLocaleString()}`}
                                </span>
                                {!isShareFromStock && isForeign && (
                                  <div className="text-[10px] text-muted-foreground font-normal">
                                    ≈ {baseSym} {conv.baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="text-muted-foreground">
                              Vendor / Payee: {isShareFromStock ? "—" : (exp.vendorName || "Various")}
                            </div>
                          </>
                        );
                      })()}
                {(() => {
                  if (!expenseToShare) return null;
                  const reqUser = users.find((u) => u.id === expenseToShare.requestedById)?.name || (expenseToShare as any).requesterName || "Staff";
                  const creatorUser = expenseToShare.createdBy ? users.find((u) => u.id === expenseToShare.createdBy)?.name : null;
                  const isBehalf = Boolean(creatorUser && expenseToShare.createdBy && expenseToShare.createdBy !== expenseToShare.requestedById && creatorUser.toLowerCase() !== reqUser.toLowerCase());
                  return (
                    <div className="text-muted-foreground pt-0.5">
                      <span className="font-medium text-foreground">Requested For:</span> {reqUser}
                      {isBehalf && <span className="italic"> (Requested on behalf by {creatorUser})</span>}
                    </div>
                  );
                })()}
              </div>

              {/* Message Preview */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-muted-foreground">Formatted Verbal Request Message</Label>
                <div className="p-3 bg-muted rounded-lg text-xs font-mono border whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                  {expenseShareMessage}
                </div>
              </div>

              {/* Internal Chat Dispatch */}
              <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 space-y-2.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                  <Send className="h-3.5 w-3.5" />
                  Send via Internal Chat (In-App Direct Message)
                </Label>
                <div className="flex gap-2">
                  <Select
                    value={selectedBossForExpenseChat}
                    onValueChange={setSelectedBossForExpenseChat}
                  >
                    <SelectTrigger className="flex-1 h-9 text-xs bg-background">
                      <SelectValue placeholder="Select Boss / Manager..." />
                    </SelectTrigger>
                    <SelectContent>
                      {managerUsers.map((m) => (
                        <SelectItem key={m.id} value={m.id} className="text-xs">
                          {m.name} {m.department ? `(${m.department})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="h-9 gap-1 text-xs"
                    disabled={isSendingExpenseChat || !selectedBossForExpenseChat}
                    onClick={async () => {
                      setIsSendingExpenseChat(true);
                      await handleSendInternalChatMessage(selectedBossForExpenseChat, expenseShareMessage);
                      setIsSendingExpenseChat(false);
                    }}
                  >
                    {isSendingExpenseChat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Send Chat
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex sm:justify-between items-center pt-3 border-t gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(expenseShareMessage);
                toast({ title: "Copied!", description: "Prompt copied to clipboard." });
              }}
              className="gap-1.5"
            >
              <Copy className="h-4 w-4" /> Copy Message
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const encoded = encodeURIComponent(expenseShareMessage);
                window.open(`https://wa.me/?text=${encoded}`, "_blank");
              }}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ExternalLink className="h-4 w-4" /> Share to WhatsApp
            </Button>
          </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: RECORD BOSS VERBAL APPROVAL (FOR REQUISITIONS & PART PAYMENTS)     */}
      {/* ========================================================================= */}
      {/* ========================================================================= */}
      {/* DIALOG: PHASE 1 - ADMIN APPROVAL MODAL                                    */}
      {/* ========================================================================= */}
      <Dialog open={isApprovalModalOpen} onOpenChange={setIsApprovalModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <UserCheck className="h-5 w-5 text-amber-600" />
              Phase 1: Admin / Boss Approval
            </DialogTitle>
            <DialogDescription>
              Record administrative authorization for this request. Once approved, market pricing can be confirmed and funds disbursed.
            </DialogDescription>
          </DialogHeader>

          {expenseToApprove && (() => {
            const isForStock =
              expenseToApprove.requestAssociation === "FOR_STOCK" ||
              (!expenseToApprove.requestAssociation && (expenseToApprove.jobOrderId === "FOR_STOCK" || Boolean(expenseToApprove.isPurchaseForStock)));
            const isFromStock =
              !isForStock && (
                expenseToApprove.requestAssociation === "FROM_STOCK" ||
                (!expenseToApprove.requestAssociation && (expenseToApprove.jobOrderId === "FROM_STOCK" || Boolean(expenseToApprove.isStockRequisition)))
              );
            const total =
              expenseToApprove.totalCost || (expenseToApprove.items || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
            const appCurr = expenseToApprove.currency || currency || "NGN";
            const appSym = getCurrencySymbol(appCurr);

            return (
              <div className="flex flex-col gap-3 py-2 text-xs">
                {/* Request Overview */}
                <div className="p-3 bg-muted/40 rounded-lg space-y-1.5 border">
                  <div className="flex justify-between font-semibold items-baseline gap-2">
                    <span>PO #{expenseToApprove.purchaseOrderNumber || expenseToApprove.id.substring(0, 8)}</span>
                    <Badge variant="outline" className={cn(
                      isFromStock ? "bg-blue-50 text-blue-700 border-blue-200" : isForStock ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-purple-50 text-purple-700 border-purple-200"
                    )}>
                      {isFromStock ? "From Stock (Store Requisition)" : isForStock ? "For Stock (Restocking)" : "General Expense"}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground">{expenseToApprove.description}</div>
                  <div className="flex justify-between items-baseline pt-1 border-t text-[11px]">
                    <span className="text-muted-foreground">Estimated / Quoted Cost:</span>
                    <span className="font-semibold text-foreground">
                      {isFromStock ? "Store Material (₦0.00 cash)" : total > 0 ? `${appSym} ${total.toLocaleString()}` : "Not yet determined (Sourcing price)"}
                    </span>
                  </div>
                </div>

                {/* Approver Selection */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Authorizing Manager / Admin *</Label>
                  <Select value={approvalApproverId} onValueChange={setApprovalApproverId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Select approver..." />
                    </SelectTrigger>
                    <SelectContent>
                      {managerUsers.map((u) => (
                        <SelectItem key={u.id} value={u.id} className="text-xs">
                          {u.name} {u.department ? `(${u.department})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Directive / Notes */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Approval Directive / Note (Optional)</Label>
                  <Input
                    placeholder="e.g. Approved to source price and submit for disbursal"
                    value={approvalDirective}
                    onChange={(e) => setApprovalDirective(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {isFromStock
                      ? "Approving this store request immediately enables warehouse issuance in Stock In & Stock Out."
                      : "Approving moves this request to Phase 2 (Awaiting Disbursal) where actual market prices can be entered."}
                  </p>
                </div>
              </div>
            );
          })()}

          <DialogFooter className="pt-2 border-t">
            <Button variant="outline" size="sm" onClick={() => setIsApprovalModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleGrantAdminApproval}
              disabled={isApprovingAdmin || !approvalApproverId}
              className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
            >
              {isApprovingAdmin ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>Confirm Admin Approval</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: PHASE 2 - FUND DISBURSAL MODAL                                    */}
      {/* ========================================================================= */}
      <Dialog open={isDisbursalModalOpen} onOpenChange={setIsDisbursalModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Coins className="h-5 w-5 text-emerald-600" />
              Phase 2: Pricing Confirmation & Fund Disbursal
            </DialogTitle>
            <DialogDescription>
              Confirm actual market pricing, specify the amount to disburse now, and release funds from cash/bank.
            </DialogDescription>
          </DialogHeader>

          {expenseToDisburse && (() => {
            const appCurr = expenseToDisburse.currency || currency || "NGN";
            const appSym = getCurrencySymbol(appCurr);
            const isForStock =
              expenseToDisburse.requestAssociation === "FOR_STOCK" ||
              (!expenseToDisburse.requestAssociation && (expenseToDisburse.jobOrderId === "FOR_STOCK" || Boolean(expenseToDisburse.isPurchaseForStock)));

            const alreadyPaid = (expenseToDisburse.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
            const enteredDisbAmt = Number(disbursalAmount) || 0;

            const itemsTotal = disbursalItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
            const effectiveTotal = itemsTotal > 0 ? itemsTotal : disbursalDirectTotal;
            const outstandingToPay = Math.max(0, effectiveTotal - alreadyPaid);
            const isPriceAdjustedToDisbursed = alreadyPaid > 0 && effectiveTotal <= alreadyPaid;
            const balanceRemaining = isPriceAdjustedToDisbursed ? 0 : Math.max(0, effectiveTotal - (alreadyPaid + enteredDisbAmt));

            return (
              <div className="flex flex-col gap-3 py-2 text-xs">
                {/* Summary Info */}
                <div className="p-3 bg-muted/40 rounded-lg space-y-1.5 border">
                  <div className="flex justify-between font-semibold items-baseline gap-2">
                    <span>PO #{expenseToDisburse.purchaseOrderNumber || expenseToDisburse.id.substring(0, 8)}</span>
                    <span className="font-mono text-emerald-700 font-bold">
                      Total: {appSym} {effectiveTotal.toLocaleString()}
                    </span>
                  </div>
                  <div className="text-muted-foreground">{expenseToDisburse.description}</div>
                  {alreadyPaid > 0 ? (
                    <div className="space-y-1 pt-1.5 border-t">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>Already Disbursed:</span>
                        <span className="font-mono text-foreground font-semibold">{appSym} {alreadyPaid.toLocaleString()}</span>
                      </div>
                      {isPriceAdjustedToDisbursed ? (
                        <div className="flex justify-between text-xs font-semibold bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">
                          <span className="text-blue-900 dark:text-blue-300">Total Adjusted to Disbursed Amount:</span>
                          <span className="font-mono text-blue-700 dark:text-blue-400 font-bold">
                            {appSym} {effectiveTotal.toLocaleString()} (Fully Covered)
                          </span>
                        </div>
                      ) : (
                        <div className="flex justify-between text-xs font-semibold bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                          <span className="text-amber-800 dark:text-amber-300">Remaining Balance to Disburse:</span>
                          <span className="font-mono text-amber-700 dark:text-amber-400 font-bold">
                            {appSym} {outstandingToPay.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex justify-between text-xs pt-1.5 border-t font-semibold bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
                      <span className="text-emerald-900 dark:text-emerald-300">Remaining Balance to Disburse:</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                        {appSym} {outstandingToPay.toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Confirmed Market Pricing / Items Editor */}
                <div className="space-y-2 border rounded-lg p-2.5 bg-background">
                  <div className="flex items-center justify-between font-semibold">
                    <span>Confirmed Market Pricing</span>
                    <span className="text-[11px] text-muted-foreground">Adjust quantity, unit price, or total price</span>
                  </div>

                  {disbursalItems.length > 0 ? (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {disbursalItems.map((item, idx) => {
                        const itemQty = item.quantity || 1;
                        const itemUnitPrice = item.price || 0;
                        const itemTotal = itemQty * itemUnitPrice;

                        return (
                          <div key={item.id || idx} className="p-2 bg-muted/20 rounded-md border space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-medium">
                              <span className="truncate max-w-[200px]" title={item.name}>
                                {item.name || `Item ${idx + 1}`}
                              </span>
                              <span className="text-emerald-700 font-bold font-mono text-[11px]">
                                {appSym} {itemTotal.toLocaleString()}
                              </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                              {/* Quantity */}
                              <div className="space-y-0.5">
                                <Label className="text-[10px] text-muted-foreground font-semibold">Qty</Label>
                                <Input
                                  type="number"
                                  min="1"
                                  step="any"
                                  value={item.quantity ?? 1}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 1;
                                    const updated = [...disbursalItems];
                                    updated[idx] = { ...updated[idx], quantity: Math.max(1, val) };
                                    setDisbursalItems(updated);
                                    const newSum = updated.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
                                    setDisbursalDirectTotal(newSum);
                                    setDisbursalAmount(Math.max(0, newSum - alreadyPaid));
                                  }}
                                  className="h-7 text-xs font-mono"
                                  placeholder="Qty"
                                />
                              </div>

                              {/* Unit Price */}
                              <div className="space-y-0.5">
                                <Label className="text-[10px] text-muted-foreground font-semibold">Unit Price ({appSym})</Label>
                                <Input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={item.price ?? ""}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    const updated = [...disbursalItems];
                                    updated[idx] = { ...updated[idx], price: val };
                                    setDisbursalItems(updated);
                                    const newSum = updated.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
                                    setDisbursalDirectTotal(newSum);
                                    setDisbursalAmount(Math.max(0, newSum - alreadyPaid));
                                  }}
                                  className="h-7 text-xs font-mono"
                                  placeholder="0.00"
                                />
                              </div>

                              {/* Total Price */}
                              <div className="space-y-0.5">
                                <Label className="text-[10px] text-muted-foreground font-semibold">Total ({appSym})</Label>
                                <Input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={itemTotal > 0 ? itemTotal : ""}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 0;
                                    const updated = [...disbursalItems];
                                    const currentQty = updated[idx].quantity || 1;
                                    const newUnitPrice = currentQty > 0 ? Math.round((val / currentQty) * 100) / 100 : val;
                                    updated[idx] = { ...updated[idx], price: newUnitPrice };
                                    setDisbursalItems(updated);
                                    const newSum = updated.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
                                    setDisbursalDirectTotal(newSum);
                                    setDisbursalAmount(Math.max(0, newSum - alreadyPaid));
                                  }}
                                  className="h-7 text-xs font-mono font-semibold text-emerald-700"
                                  placeholder="0.00"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground font-semibold">Qty</Label>
                        <Input
                          type="number"
                          min="1"
                          value={1}
                          disabled
                          className="h-7 text-xs font-mono bg-muted/40"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground font-semibold">Unit Price ({appSym})</Label>
                        <Input
                          type="number"
                          min="0"
                          value={disbursalDirectTotal || ""}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setDisbursalDirectTotal(val);
                            setDisbursalAmount(Math.max(0, val - alreadyPaid));
                          }}
                          className="h-7 text-xs font-mono"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] text-muted-foreground font-semibold">Total Price ({appSym})</Label>
                        <Input
                          type="number"
                          min="0"
                          value={disbursalDirectTotal || ""}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setDisbursalDirectTotal(val);
                            setDisbursalAmount(Math.max(0, val - alreadyPaid));
                          }}
                          className="h-7 text-xs font-mono font-semibold text-emerald-700"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {isPriceAdjustedToDisbursed ? (
                  <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900/60 space-y-1.5">
                    <div className="font-semibold text-xs text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      Price Capped to Disbursed Amount ({appSym} {alreadyPaid.toLocaleString()})
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      The market price or quantity has been adjusted to match what management already disbursed ({appSym} {alreadyPaid.toLocaleString()}).
                      No additional payment is required. Click &quot;Accept Adjusted Price & Settle as Fully Disbursed&quot; below to finish Phase 2 and advance to Phase 3.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Disbursement Details */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-semibold">Amount to Disburse Now ({appSym}) *</Label>
                        <Input
                          type="number"
                          min="0"
                          value={disbursalAmount}
                          onChange={(e) => setDisbursalAmount(e.target.value === "" ? "" : Number(e.target.value))}
                          className="h-9 text-xs font-bold font-mono text-emerald-700"
                          placeholder="0.00"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Payment Method</Label>
                        <Select value={disbursalMethod} onValueChange={setDisbursalMethod}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                            <SelectItem value="Cash">Cash (Petty Cash)</SelectItem>
                            <SelectItem value="Operations Account">Operations Float</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Disbursal Date</Label>
                        <Input
                          type="date"
                          value={disbursalDate}
                          onChange={(e) => setDisbursalDate(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="flex flex-col justify-end">
                        <div
                          className={`text-[11px] p-2 rounded-md border flex items-center justify-between font-medium ${
                            balanceRemaining === 0
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                              : "bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                          }`}
                        >
                          <span className="font-semibold">
                            {balanceRemaining === 0 ? "✓ Full Settlement:" : "Remaining After Disbursal:"}
                          </span>
                          <span className="font-mono font-bold text-xs">
                            {appSym} {balanceRemaining.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Automated Postings */}
                    <div className="p-2.5 bg-muted/30 rounded-lg space-y-1.5 border">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Automated Postings:</Label>
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="disbursal-post-ops"
                          checked={disbursalPostToOps}
                          onCheckedChange={(c) => setDisbursalPostToOps(!!c)}
                        />
                        <label htmlFor="disbursal-post-ops" className="text-xs cursor-pointer font-medium">
                          Auto-post to Operations Account ({appSym} {enteredDisbAmt.toLocaleString()})
                        </label>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })()}

          {(() => {
            const alreadyPaid = (expenseToDisburse?.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
            const itemsTotal = disbursalItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
            const effectiveTotal = itemsTotal > 0 ? itemsTotal : disbursalDirectTotal;
            const isPriceAdjustedToDisbursed = alreadyPaid > 0 && effectiveTotal <= alreadyPaid;

            return (
              <DialogFooter className="pt-2 border-t">
                <Button variant="outline" size="sm" onClick={() => setIsDisbursalModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleGrantDisbursal}
                  disabled={
                    isDisbursing ||
                    (!isPriceAdjustedToDisbursed && (!disbursalAmount || Number(disbursalAmount) <= 0))
                  }
                  className={`gap-1.5 ${
                    isPriceAdjustedToDisbursed
                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                      : "bg-emerald-600 hover:bg-emerald-700 text-white"
                  }`}
                >
                  {isDisbursing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPriceAdjustedToDisbursed ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Coins className="h-4 w-4" />
                  )}
                  <span>
                    {isPriceAdjustedToDisbursed
                      ? "Accept Adjusted Price & Settle as Fully Disbursed"
                      : "Confirm & Disburse Funds"}
                  </span>
                </Button>
              </DialogFooter>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: CREATE NEW CUSTOMER (MATCHING JOB-ORDERS PAGE)                    */}
      {/* ========================================================================= */}
      <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSaveNewCustomer}>
            <DialogHeader>
              <DialogTitle>Create New Customer</DialogTitle>
              <DialogDescription>Add a new customer to your client base.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="desk-customer-name">Company / Client Name *</Label>
                <Input
                  id="desk-customer-name"
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Company or client name..."
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="desk-customer-code" className="text-xs">Company Code (Short Name)</Label>
                  <Input
                    id="desk-customer-code"
                    value={newCustomerCompanyCode}
                    onChange={(e) => setNewCustomerCompanyCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MEL, MIL"
                    className="font-mono uppercase text-xs"
                  />
                  <p className="text-[10px] text-muted-foreground">Used in Quote & Invoice numbers (replaces -CUST-)</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="desk-customer-contact" className="text-xs">Contact Person</Label>
                  <Input
                    id="desk-customer-contact"
                    value={newCustomerContactPerson}
                    onChange={(e) => setNewCustomerContactPerson(e.target.value)}
                    placeholder="e.g. Engr. David"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="desk-customer-email" className="text-xs">Email</Label>
                  <Input
                    id="desk-customer-email"
                    type="email"
                    value={newCustomerEmail}
                    onChange={(e) => setNewCustomerEmail(e.target.value)}
                    placeholder="contact@customer.com"
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="desk-customer-phone" className="text-xs">Phone</Label>
                  <Input
                    id="desk-customer-phone"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="080 1234 5678"
                    className="text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Default Bank Account(s) for Invoices</Label>
                <div className="rounded-md border p-2 space-y-1.5 max-h-36 overflow-y-auto bg-muted/20">
                  {(!businessProfile?.bankAccounts || businessProfile.bankAccounts.length === 0) ? (
                    <p className="text-xs text-muted-foreground p-1">No company bank accounts configured.</p>
                  ) : (
                    businessProfile.bankAccounts.map((b) => {
                      const isChecked = newCustomerDefaultBankAccountIds.includes(b.id);
                      return (
                        <label
                          key={b.id}
                          className="flex items-start gap-2 p-1.5 rounded-sm border cursor-pointer hover:bg-muted/50 border-transparent bg-background text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setNewCustomerDefaultBankAccountIds((prev) =>
                                checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                              );
                            }}
                            className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                          />
                          <div className="leading-snug">
                            <span className="font-medium text-foreground">{b.bankName}</span>
                            <span className="text-muted-foreground font-mono text-[11px] ml-1">({b.accountNumber})</span>
                            {b.accountName && <p className="text-[10px] text-muted-foreground">{b.accountName}</p>}
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  Select one or more accounts to be pre-selected on invoices by default.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="desk-customer-address">Address</Label>
                <Textarea
                  id="desk-customer-address"
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  placeholder="Customer physical address..."
                  className="text-xs min-h-[60px]"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setIsNewCustomerDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Customer</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: CREATE NEW SUPPLIER (MATCHING REQUESTS PAGE)                      */}
      {/* ========================================================================= */}
      <Dialog open={isNewSupplierDialogOpen} onOpenChange={setIsNewSupplierDialogOpen}>
        <DialogContent>
          <form onSubmit={handleSaveNewSupplier}>
            <DialogHeader>
              <DialogTitle>Create New Supplier / Vendor</DialogTitle>
              <DialogDescription>Add a new supplier to your vendor base.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="desk-supplier-name">Supplier Name *</Label>
                <Input
                  id="desk-supplier-name"
                  value={newSupplierName}
                  onChange={(e) => setNewSupplierName(e.target.value)}
                  placeholder="Vendor / store / artisan name..."
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="desk-supplier-email">Email</Label>
                <Input
                  id="desk-supplier-email"
                  type="email"
                  value={newSupplierEmail}
                  onChange={(e) => setNewSupplierEmail(e.target.value)}
                  placeholder="vendor@supplier.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="desk-supplier-phone">Phone</Label>
                <Input
                  id="desk-supplier-phone"
                  value={newSupplierPhone}
                  onChange={(e) => setNewSupplierPhone(e.target.value)}
                  placeholder="080 1234 5678"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="desk-supplier-address">Address</Label>
                <Textarea
                  id="desk-supplier-address"
                  value={newSupplierAddress}
                  onChange={(e) => setNewSupplierAddress(e.target.value)}
                  placeholder="Vendor physical address / station..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setIsNewSupplierDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Supplier</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: UPLOAD DOCUMENTS MODAL (EXACT SAME ACROSS THE APP)                */}
      {/* ========================================================================= */}
      <DocumentUploadDialog
        isOpen={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        jobOrder={uploadTargetJobOrder}
        requisition={uploadTargetRequest}
        onUploadComplete={handleUploadComplete}
      />

      {/* ========================================================================= */}
      {/* DIALOG: SELECT EXISTING JOB ORDER TO FACILITATE                           */}
      {/* ========================================================================= */}
      <Dialog
        open={isSelectExistingJobOrderModalOpen}
        onOpenChange={(open) => {
          setIsSelectExistingJobOrderModalOpen(open);
          if (!open) setSelectedExistingJobOrderIds([]);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto flex flex-col p-4 sm:p-6">
          <DialogHeader className="pb-3 border-b shrink-0">
            <DialogTitle className="flex items-center gap-2 text-lg text-blue-700 dark:text-blue-400">
              <FolderOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              Select Existing Job Order
            </DialogTitle>
            <DialogDescription>
              Select one or multiple existing Job Orders from the registry to mark as Completed, bring to the Accountant Desk, and prepare verification messages.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row gap-3 py-3 items-center shrink-0">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by job #, customer, description..."
                value={existingJobOrderSearch}
                onChange={(e) => setExistingJobOrderSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <Button
                type="button"
                size="sm"
                variant={existingJobOrderStatusFilter === "ALL" ? "default" : "outline"}
                onClick={() => setExistingJobOrderStatusFilter("ALL")}
                className="text-xs"
              >
                All ({jobOrders.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={existingJobOrderStatusFilter === "PENDING_IN_PROGRESS" ? "default" : "outline"}
                onClick={() => setExistingJobOrderStatusFilter("PENDING_IN_PROGRESS")}
                className="text-xs"
              >
                In Progress / Pending
              </Button>
              <Button
                type="button"
                size="sm"
                variant={existingJobOrderStatusFilter === "COMPLETED" ? "default" : "outline"}
                onClick={() => setExistingJobOrderStatusFilter("COMPLETED")}
                className="text-xs"
              >
                Completed
              </Button>
            </div>
          </div>

          {selectableJobOrders.length > 0 && (
            <div className="flex items-center justify-between px-3 py-2 bg-muted/40 rounded-lg border text-xs shrink-0 mb-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-jobs"
                  checked={selectableJobOrders.length > 0 && selectableJobOrders.every(j => selectedExistingJobOrderIds.includes(j.id))}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setSelectedExistingJobOrderIds(selectableJobOrders.map(j => j.id));
                    } else {
                      setSelectedExistingJobOrderIds([]);
                    }
                  }}
                />
                <Label htmlFor="select-all-jobs" className="text-xs font-semibold cursor-pointer">
                  Select All ({selectableJobOrders.length})
                </Label>
              </div>
              {selectedExistingJobOrderIds.length > 0 && (
                <Badge variant="secondary" className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 font-semibold text-[11px]">
                  {selectedExistingJobOrderIds.length} selected
                </Badge>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-1.5 space-y-2.5 max-h-[60vh] sm:max-h-[65vh]">
            {selectableJobOrders.length === 0 ? (
              <div className="text-center py-12 border rounded-lg bg-muted/20">
                <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-muted-foreground">No matching job orders found</p>
                <p className="text-xs text-muted-foreground mt-1">Try refining your search terms.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectableJobOrders.map((job) => {
                  const total =
                    job.finalCost && job.finalCost > 0
                      ? job.finalCost
                      : (job.items || []).reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0);
                  const isPaid = job.paymentStatus === "Fully Paid";
                  const isSelected = selectedExistingJobOrderIds.includes(job.id);

                  return (
                    <div
                      key={job.id}
                      onClick={() => {
                        setSelectedExistingJobOrderIds(prev =>
                          prev.includes(job.id) ? prev.filter(x => x !== job.id) : [...prev, job.id]
                        );
                      }}
                      className={cn(
                        "p-3.5 border rounded-lg transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card cursor-pointer",
                        isSelected
                          ? "border-blue-500 bg-blue-50/40 dark:bg-blue-950/30 ring-1 ring-blue-500/50"
                          : "hover:border-blue-400 hover:bg-blue-50/20 dark:hover:bg-blue-950/10"
                      )}
                    >
                      <div className="flex items-start gap-3 flex-1">
                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={(checked) => {
                              setSelectedExistingJobOrderIds(prev =>
                                checked ? [...prev, job.id] : prev.filter(x => x !== job.id)
                              );
                            }}
                          />
                        </div>
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-foreground">
                              #{job.jobOrderNumber || job.id.substring(0, 8)}
                            </span>
                            <Badge variant="outline" className="text-xs font-normal">
                              {job.customerName || "Customer"}
                            </Badge>
                            <Badge
                              variant={job.status === "Completed" ? "default" : "secondary"}
                              className="text-xs"
                            >
                              {job.status || "Pending"}
                            </Badge>
                            {isPaid ? (
                              <Badge className="bg-emerald-600 text-white text-xs">Fully Paid</Badge>
                            ) : (
                              <Badge variant="outline" className="text-amber-600 border-amber-300 text-xs">
                                {job.paymentStatus || "Awaiting Payment"}
                              </Badge>
                            )}
                            {job.isDeskItem && (
                              <Badge variant="outline" className="text-blue-600 border-blue-300 bg-blue-50/50 dark:bg-blue-950/40 dark:text-blue-300 text-xs font-medium">
                                On Desk
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {job.generalRemark ||
                              (job.items && job.items[0]?.description
                                ? `${job.items[0].description}${job.items.length > 1 ? ` (+${job.items.length - 1} more items)` : ""}`
                                : "Workshop Service Job")}
                          </div>
                          <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                            <Clock className="h-3 w-3" />
                            {job.date ? format(new Date(job.date), "dd MMM yyyy") : "Date N/A"}
                            {job.type && <span>· Type: {job.type}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 pl-7 sm:pl-0">
                        <div className="text-right">
                          <div className="text-xs text-muted-foreground">Total Value</div>
                          <div className="font-bold text-sm text-blue-700 dark:text-blue-400">
                            {getCurrencySymbol(job.currency || currency)} {total.toLocaleString()}
                          </div>
                          {job.currency && job.currency !== currency && (
                            <div className="text-[10px] text-muted-foreground font-mono">
                              ≈ {currency} {convertToBaseCurrency(total, job.currency, currency, exchangeRates, job.exchangeRate).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </div>
                        <Button
                          size="sm"
                          disabled={isFacilitatingJobOrder}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectExistingJobOrder(job);
                          }}
                          className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white h-8 text-xs shrink-0"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {job.isDeskItem ? "Re-open on Desk" : "Select & Facilitate"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t mt-auto shrink-0 flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsSelectExistingJobOrderModalOpen(false);
                setSelectedExistingJobOrderIds([]);
              }}
            >
              Close
            </Button>
            {selectedExistingJobOrderIds.length > 0 && (
              <Button
                onClick={handleBatchBringJobOrdersToDesk}
                disabled={isBatchFacilitating}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-semibold text-xs shadow-xs"
              >
                {isBatchFacilitating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Bring ({selectedExistingJobOrderIds.length}) Job Orders to Desk</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ========================================================================= */}
      {/* DIALOG: SELECT EXISTING REQUEST TO FACILITATE                             */}
      {/* ========================================================================= */}
      <Dialog
        open={isSelectExistingRequestModalOpen}
        onOpenChange={(open) => {
          setIsSelectExistingRequestModalOpen(open);
          if (!open) setSelectedExistingRequestIds([]);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto flex flex-col p-4 sm:p-6">
          <DialogHeader className="pb-3 border-b shrink-0">
            <DialogTitle className="flex items-center gap-2 text-lg text-emerald-700 dark:text-emerald-400">
              <FolderOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Select Existing Request / Requisition
            </DialogTitle>
            <DialogDescription>
              Select one or multiple existing Requisitions from the registry to bring to your Accountant Desk.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row gap-3 py-3 items-center shrink-0">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by PO #, vendor, requester, description..."
                value={existingRequestSearch}
                onChange={(e) => setExistingRequestSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <Button
                type="button"
                size="sm"
                variant={existingRequestStatusFilter === "ALL" ? "default" : "outline"}
                onClick={() => setExistingRequestStatusFilter("ALL")}
                className="text-xs"
              >
                All ({requests.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={existingRequestStatusFilter === "PENDING" ? "default" : "outline"}
                onClick={() => setExistingRequestStatusFilter("PENDING")}
                className="text-xs"
              >
                Pending Approval
              </Button>
              <Button
                type="button"
                size="sm"
                variant={existingRequestStatusFilter === "APPROVED" ? "default" : "outline"}
                onClick={() => setExistingRequestStatusFilter("APPROVED")}
                className="text-xs"
              >
                Approved
              </Button>
              <Button
                type="button"
                size="sm"
                variant={existingRequestStatusFilter === "COMPLETED" ? "default" : "outline"}
                onClick={() => setExistingRequestStatusFilter("COMPLETED")}
                className="text-xs"
              >
                Completed
              </Button>
            </div>
          </div>

          {selectableRequests.length > 0 && (
            <div className="flex items-center justify-between px-3 py-2 bg-muted/40 rounded-lg border text-xs shrink-0 mb-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="select-all-requests"
                  checked={selectableRequests.length > 0 && selectableRequests.every(r => selectedExistingRequestIds.includes(r.id))}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setSelectedExistingRequestIds(selectableRequests.map(r => r.id));
                    } else {
                      setSelectedExistingRequestIds([]);
                    }
                  }}
                />
                <Label htmlFor="select-all-requests" className="text-xs font-semibold cursor-pointer">
                  Select All ({selectableRequests.length})
                </Label>
              </div>
              {selectedExistingRequestIds.length > 0 && (
                <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold text-[11px]">
                  {selectedExistingRequestIds.length} selected
                </Badge>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-1.5 space-y-2.5 max-h-[60vh] sm:max-h-[65vh]">
            {selectableRequests.length === 0 ? (
              <div className="text-center py-12 border rounded-lg bg-muted/20">
                <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-2 opacity-50" />
                <p className="text-sm font-medium text-muted-foreground">No matching requests found</p>
                <p className="text-xs text-muted-foreground mt-1">Try refining your search terms.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectableRequests.map((req) => {
                  const total =
                    req.totalCost && req.totalCost > 0
                      ? req.totalCost
                      : (req.items || []).reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);
                  const isPending = req.status === "Pending";
                  const isSelected = selectedExistingRequestIds.includes(req.id);

                  const isForStockReq =
                    req.requestAssociation === "FOR_STOCK" ||
                    (!req.requestAssociation && (req.jobOrderId === "FOR_STOCK" || Boolean(req.isPurchaseForStock)));
                  const isFromStockReq =
                    !isForStockReq && (
                      req.requestAssociation === "FROM_STOCK" ||
                      (!req.requestAssociation && (req.jobOrderId === "FROM_STOCK" || Boolean(req.isStockRequisition)))
                    );

                  return (
                    <div
                      key={req.id}
                      onClick={() => {
                        setSelectedExistingRequestIds(prev =>
                          prev.includes(req.id) ? prev.filter(x => x !== req.id) : [...prev, req.id]
                        );
                      }}
                      className={cn(
                        "p-3.5 border rounded-lg transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card cursor-pointer",
                        isSelected
                          ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 ring-1 ring-emerald-500/50"
                          : "hover:border-emerald-400 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/10"
                      )}
                    >
                      <div className="flex items-start gap-3 flex-1">
                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={(checked) => {
                              setSelectedExistingRequestIds(prev =>
                                checked ? [...prev, req.id] : prev.filter(x => x !== req.id)
                              );
                            }}
                          />
                        </div>
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-foreground">
                              #{req.purchaseOrderNumber || req.id.substring(0, 8)}
                            </span>
                            <Badge variant="outline" className="text-xs font-normal">
                              {isFromStockReq ? "—" : (req.vendorName || "Various / Staff")}
                            </Badge>
                            {/* Lifecycle Badges: Pending -> Approved (Needs Confirmation) -> Confirmed Received / Completed */}
                            {isPending ? (
                              <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 text-xs font-medium">
                                Pending Approval
                              </Badge>
                            ) : req.status === "Approved" && !req.receivedByName && !req.isReceived ? (
                              <>
                                <Badge className="bg-emerald-600 text-white text-xs font-medium">
                                  Approved
                                </Badge>
                                <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 text-xs font-medium flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-amber-600" /> Needs Receipt Confirmation
                                </Badge>
                              </>
                            ) : (req.receivedByName || req.isReceived || req.status === "Completed") ? (
                              <>
                                <Badge className="bg-emerald-600/15 text-emerald-800 border-emerald-300 dark:text-emerald-300 text-xs font-medium flex items-center gap-1">
                                  <CheckCircle className="h-3 w-3 text-emerald-600" /> Confirmed Received
                                </Badge>
                                <Badge variant="secondary" className="text-xs font-medium">
                                  Completed
                                </Badge>
                              </>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                {req.status || "Approved"}
                              </Badge>
                            )}
                            {req.isDeskItem && (
                              <Badge variant="outline" className="text-emerald-600 border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-medium">
                                On Desk
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {req.description?.replace(/\[(PENDING VERBAL APPROVAL|VERBAL DISBURSAL)\]/g, "").trim() ||
                              (req.items && req.items[0]
                                ? `${(req.items[0] as any).description || req.items[0].name}${req.items.length > 1 ? ` (+${req.items.length - 1} more items)` : ""}`
                                : "Requisition / Expense")}
                          </div>
                          <div className="text-[11px] text-muted-foreground flex items-center gap-2">
                            <Clock className="h-3 w-3" />
                            {req.date ? format(new Date(req.date), "dd MMM yyyy") : "Date N/A"}
                            {(() => {
                              const reqUser = users.find((u) => u.id === req.requestedById)?.name;
                              const assignedUser = (req.assignedToIds || [])
                                .map((id) => users.find((u) => u.id === id)?.name)
                                .filter(Boolean)
                                .join(", ");
                              const approverUser = users.find((u) => u.id === req.approvedById)?.name;
                              return (
                                <>
                                  {reqUser ? <span>· Request For: {reqUser}</span> : null}
                                  {assignedUser && (
                                    <span className="inline-flex items-center gap-1">
                                      · Assigned: {assignedUser}
                                      {approverUser && approverUser !== assignedUser && (
                                        <>
                                          <ArrowRight className="h-2.5 w-2.5 inline text-emerald-600" />
                                          <span className="text-emerald-600 font-semibold">{approverUser}</span>
                                        </>
                                      )}
                                    </span>
                                  )}
                                  {!assignedUser && approverUser && (
                                    <span>· Approver: {approverUser}</span>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 pl-7 sm:pl-0">
                        <div className="text-right">
                          <div className="text-xs text-muted-foreground">Amount</div>
                          <div className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                            {isFromStockReq ? (
                              "—"
                            ) : (
                              (() => {
                                const effectiveReqCurrency = req.currency || (req.jobOrderId ? jobOrders.find((j) => j.id === req.jobOrderId)?.currency : undefined) || currency || 'NGN';
                                const effectiveReqRate = req.exchangeRate || (req.jobOrderId ? jobOrders.find((j) => j.id === req.jobOrderId)?.exchangeRate : undefined) || (exchangeRates && exchangeRates[effectiveReqCurrency]) || 1;
                                return (
                                  <>
                                    <div>{getCurrencySymbol(effectiveReqCurrency)} {total.toLocaleString()}</div>
                                    {effectiveReqCurrency !== currency && (
                                      <div className="text-[10px] text-muted-foreground font-mono">
                                        ≈ {currency} {convertToBaseCurrency(total, effectiveReqCurrency, currency, exchangeRates, effectiveReqRate).baseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </div>
                                    )}
                                  </>
                                );
                              })()
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2"
                            title="Permanently Delete Request from Database"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPermanentRequestToDelete(req);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            disabled={isFacilitatingRequest}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectExistingRequest(req);
                            }}
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs shrink-0"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {req.isDeskItem ? "Re-open on Desk" : "Select & Prompt Boss"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter className="pt-3 border-t mt-auto shrink-0 flex items-center justify-between gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsSelectExistingRequestModalOpen(false);
                setSelectedExistingRequestIds([]);
              }}
            >
              Close
            </Button>
            {selectedExistingRequestIds.length > 0 && (
              <Button
                onClick={handleBatchBringRequestsToDesk}
                disabled={isBatchFacilitating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-semibold text-xs shadow-xs"
              >
                {isBatchFacilitating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Bring ({selectedExistingRequestIds.length}) Requests to Desk</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isAdmin && (
        <MergeRequestsDialog
          open={isMergeExpenseDialogOpen}
          onOpenChange={setIsMergeExpenseDialogOpen}
          selectedRequests={requests.filter((r) => selectedExpenseIds.includes(r.id))}
          onSuccess={() => {
            setIsMergeExpenseDialogOpen(false);
            setSelectedExpenseIds([]);
          }}
        />
      )}

      <RequisitionImportExportModal
        isOpen={isImportExportModalOpen}
        onClose={() => setIsImportExportModalOpen(false)}
        filteredRequests={requests}
        selectedRequests={requests.filter((r) => selectedExpenseIds.includes(r.id))}
      />

      {isAdmin && (
        <MergeJobOrdersDialog
          open={isMergeJobOrderDialogOpen}
          onOpenChange={setIsMergeJobOrderDialogOpen}
          selectedJobOrders={jobOrders.filter((j) => selectedInvoiceIds.includes(j.id))}
          onSuccess={() => {
            setIsMergeJobOrderDialogOpen(false);
            setSelectedInvoiceIds([]);
          }}
        />
      )}

      <InventoryPosPickerModal
        isOpen={isInventoryPosOpen}
        onClose={() => setIsInventoryPosOpen(false)}
        onConfirm={handleConfirmPosPicks}
        title={
          expenseRequestAssociation === "FOR_STOCK"
            ? "Select Stock Items to Restock (POS)"
            : "Select Request Items from Stock"
        }
        description={
          expenseRequestAssociation === "FOR_STOCK"
            ? "Browse warehouse inventory, switch between Grid and List POS view, and pick items with prices to restock."
            : "Browse warehouse inventory, switch between Grid and List POS view, and pick items to issue from stock."
        }
        hidePrice={expenseRequestAssociation === "FROM_STOCK"}
        isRestock={expenseRequestAssociation === "FOR_STOCK"}
        initialItems={expenseItems}
      />

      <InventoryPosPickerModal
        isOpen={isInvoicePosOpen}
        onClose={() => setIsInvoicePosOpen(false)}
        onConfirm={handleConfirmInvoicePosPicks}
        hidePrice={!canUserViewFinancials(loggedInUser)}
        title={
          invoiceType === "Rental"
            ? "Select Rental Equipment from Inventory (POS)"
            : "Select Quote Items from Inventory (POS)"
        }
        description={
          invoiceType === "Rental"
            ? "Browse warehouse equipment and tools to add for rental."
            : "Browse warehouse items, choose quantities and unit prices for this quote."
        }
        initialItems={
          invoiceItems.map((it) => ({
            inventoryItemId: it.inventoryItemId || null,
            name: it.description,
            quantity: it.quantity,
            price: it.price || 0,
          }))
        }
      />

      {/* Invoice / Job Order Sheet Paste Modal */}
      <SheetPasteModal
        isOpen={isInvoiceSheetModalOpen}
        onClose={() => setIsInvoiceSheetModalOpen(false)}
        onSave={handleSaveInvoiceSheetItems}
        existingItems={invoiceItems.map((it, idx) => ({
          sn: it.serialNumber || String(idx + 1),
          description: it.description,
          unitPrice: it.price || 0,
          quantity: it.quantity || 1,
        }))}
        currency={invoiceCurrency || currency || "NGN"}
        title="Invoice / Job Order Sheet Items (Spreadsheet Option)"
        description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row. Existing items are displayed so you can paste more below."
      />

      {/* Fast Request / Expense Sheet Paste Modal */}
      <SheetPasteModal
        isOpen={isExpenseSheetModalOpen}
        onClose={() => setIsExpenseSheetModalOpen(false)}
        onSave={handleSaveExpenseSheetItems}
        existingItems={expenseItems.map((it, idx) => ({
          sn: String(idx + 1),
          description: it.name,
          unitPrice: it.price || 0,
          quantity: it.quantity || 1,
        }))}
        currency={expenseCurrency || currency || "NGN"}
        title="Fast Request Sheet Items (Spreadsheet Option)"
        description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row. Existing items are displayed so you can paste more below."
      />
    </div>
  );
}
