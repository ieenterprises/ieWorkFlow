
"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { format } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useSettings } from "@/hooks/use-settings";
import { Request, RequestItem, DocumentReference, InventoryItem, Payment, PaymentStatus, Supplier, ExpenseCategory, GeneratedDocumentRecord, RequestMergeOptions, getRequestSupportingDocuments, User } from "@/lib/types";
import { mergePdfWithAttachments, printPdfBlob, inferDocumentMimeType } from "@/lib/pdf-merge-utils";
import { MultiDocumentPreviewModal, PreviewableDocItem } from "@/components/multi-document-preview-modal";
import { RequestDocumentSignatoriesCard } from "@/components/request-document-signatories-card";
import {
  canPerformSignatoryWorkflowAction,
  getRequisitionWorkflowTab,
  RequisitionWorkflowTab,
  moveRequestToReview,
  submitReviewedForApproval,
  returnRequestForReReview,
  cancelRequestAtReview,
  performRequestReviewAction,
  performRequestApprovalAction,
  performRequestReceiptAction,
  buildSerialReviewTrail,
  formatSerialReviewTrailSummary,
} from "@/lib/request-signatory-actions";
import {
  RequestStandardPoPanel,
  PoStandardDetailsState,
  EMPTY_PO_STANDARD_DETAILS,
  buildInitialPoDetails,
  buildPoDetailsFromHistory,
} from "@/components/request-standard-po-panel";
import {
  RequestMergeDocumentsControls,
  RequestMergedPreviewSheets,
  RequestSupportingDocsSection,
  getOrderedRequestMergeEntries,
  uploadRequestCategoryFiles,
  removeRequestCategoryFile,
} from "@/components/request-merge-documents-panel";
import { collection, addDoc, updateDoc, deleteDoc, doc, writeBatch, query, where, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { PlusCircle, MoreHorizontal, Edit, Trash2, XCircle, UploadCloud, Loader2, Paperclip, Printer, FileDown, ExternalLink, Check, ChevronsUpDown, ShoppingCart, Download, Import, Settings, RefreshCw, Eye, FileSpreadsheet, Store, PackagePlus, Clock, UserCheck, CheckCircle, FolderCheck, FolderUp, Unlink, Percent, History, FolderSync, CalendarCheck, ChevronDown, FileArchive, AlertTriangle, ClipboardList, Sparkles, FileSignature, RotateCcw, Send, Save } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequisitionReviewActionModal, ReviewModalActionMode } from "@/components/requisition-review-action-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { downloadBlob, createReportZip, formatBytes, compressImageToJpeg } from "@/lib/report-export-utils";
import { Checkbox } from "@/components/ui/checkbox";
import { ReconcilePaymentModal } from "@/components/reconcile-payment-modal";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { SheetPasteModal, SheetItemResult } from "@/components/sheet-paste-modal";
import { RequestPreviewCompanion } from "@/components/request-preview-companion";
import { Progress } from "@/components/ui/progress";
import { uploadFile, getPublicUrl } from "@/lib/firebase-storage";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { PrintableRequest } from "@/components/printable-request";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DataTable } from "@/components/data-table";
import { DataTableToolbar } from "@/components/data-table-toolbar";
import { getColumns, type RequisitionRow } from "./columns";
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { PDFDocument } from 'pdf-lib';
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { printHtmlElement } from '@/lib/print-utils';
import { cn, sanitizeFirestoreData } from "@/lib/utils";
import { useRouter, usePathname } from "next/navigation";
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { generatePurchaseOrderNumber } from "@/lib/numbering";
import { syncRequestItemsWithInventory } from "@/lib/inventory-reversal-utils";
import { canUserViewFinancials } from "@/lib/merge-utils";
import { hasActionPermission } from "@/lib/permissions";
import { MergeRequestsDialog } from "@/components/merge-requests-dialog";
import { RequisitionImportExportModal } from "@/components/requisition-import-export-modal";
import { SUPPORTED_CURRENCIES, getCurrencySymbol, convertCurrency, convertToBaseCurrency } from "@/lib/currency";


const uid = () => `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const EMPTY_REQUISITION: Partial<Request> = {
  purchaseOrderNumber: '',
  requestAssociation: 'GENERAL_EXPENSE',
  jobOrderId: "",
  requestedById: "",
  assignedToIds: [],
  vendorName: "",
  vendorId: "",
  vendorAddress: "",
  date: new Date().toISOString(),
  status: "Pending",
  paymentStatus: "Unpaid",
  payments: [],
  items: [],
  totalCost: 0,
  requestDocuments: [],
  description: "",
  isStockRequisition: false,
};

const EMPTY_REQUISITION_ITEM: RequestItem = {
  id: uid(),
  name: "",
  quantity: 1,
  price: 0,
  inventoryItemId: null,
};

const EMPTY_PAYMENT: Payment = {
    id: uid(),
    amount: 0,
    date: new Date().toISOString(),
    method: 'Cash',
};

const PreviewContent = ({ fileUrl, fileType }: { fileUrl: string, fileType: string }) => {
    const isOfficeDoc = fileType.includes('officedocument') || fileType.includes('msword') || fileType.includes('mspowerpoint') || fileType.includes('msexcel') || fileType === 'application/pdf';

    if (fileType.startsWith('image/')) {
        return <img src={fileUrl} alt="File preview" className="max-w-full max-h-[80vh] mx-auto" />;
    }
    if (fileType.startsWith('video/')) {
        return <video controls src={fileUrl} className="w-full max-h-[80vh]" />;
    }
    if (fileType.startsWith('audio/')) {
        return <audio controls src={fileUrl} className="w-full" />;
    }
    if (isOfficeDoc) {
        const googleDocsUrl = `https://docs.google.com/gview?url=${encodeURIComponent(fileUrl)}&embedded=true`;
        return <iframe src={googleDocsUrl} className="w-full h-full border-0" title="Document Preview" />;
    }

    return (
        <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <p className="text-lg font-semibold mb-4">Preview not available</p>
            <p className="text-muted-foreground mb-6">This file type cannot be previewed directly in the browser.</p>
            <Button asChild>
                <a href={fileUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Open in New Tab
                </a>
            </Button>
        </div>
    );
};


export default function RequisitionsPage() {
  const { requests, setRequests, inventory, inventoryCategories, addInventoryCategory, setInventory, expenseCategories = [], addExpenseCategory, users, loggedInUser, currency, businessProfile, updateBusinessProfile, jobOrders, paymentTypes, suppliers, addSupplier, deleteRequest, setRequests: setRequisitions, departments = [], requisitionsNotificationCount, exchangeRates } = useSettings();
  
  const currentUserRole = useMemo(() => {
    return (departments || []).find((d: any) => d.name === loggedInUser?.department);
  }, [departments, loggedInUser]);

  const canApproveRequisitions = useMemo(() => {
    return hasActionPermission(loggedInUser, "APPROVE_REQUISITIONS", currentUserRole);
  }, [loggedInUser, currentUserRole]);

  const [isRequisitionDialogOpen, setIsRequisitionDialogOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Partial<Request> | null>(null);
  const [isDirectAmount, setIsDirectAmount] = useState(false);
  const [syncPaymentWithReqDate, setSyncPaymentWithReqDate] = useState(true);
  const [reconcileModalReq, setReconcileModalReq] = useState<Request | null>(null);
  
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [requisitionToPrint, setRequisitionToPrint] = useState<Request | null>(null);
  const [selectedPrintCurrency, setSelectedPrintCurrency] = useState<string>('NGN');
  const [splitPercentage, setSplitPercentage] = useState<number>(100);
  const [printHeaderStyle, setPrintHeaderStyle] = useState<'standard' | 'banner'>('standard');
  const [isRequestMode, setIsRequestMode] = useState<boolean>(false);
  const [isVendorMode, setIsVendorMode] = useState<boolean>(false);
  const [isCompanionOpen, setIsCompanionOpen] = useState(false);
  const [initiatorName, setInitiatorName] = useState<string>('');
  const [initiatorEmail, setInitiatorEmail] = useState<string>('');
  const [requesterSignatory, setRequesterSignatory] = useState<string>('');
  const [requesterSignatoryTitle, setRequesterSignatoryTitle] = useState<string>('');
  const [requesterSignerName, setRequesterSignerName] = useState<string>('');
  const [requesterSignatureUrl, setRequesterSignatureUrl] = useState<string>('');
  const [reviewerSignatory, setReviewerSignatory] = useState<string>('');
  const [reviewerSignatoryTitle, setReviewerSignatoryTitle] = useState<string>('');
  const [reviewerSignerName, setReviewerSignerName] = useState<string>('');
  const [reviewerSignatureUrl, setReviewerSignatureUrl] = useState<string>('');
  const [poStandardDetails, setPoStandardDetails] = useState<PoStandardDetailsState>(EMPTY_PO_STANDARD_DETAILS);
  const [isSavingPoDetails, setIsSavingPoDetails] = useState(false);
  const [isSavingDefaultPoTerms, setIsSavingDefaultPoTerms] = useState(false);
  const [authorizerSignatory, setAuthorizerSignatory] = useState<string>('');
  const [authorizerSignatoryTitle, setAuthorizerSignatoryTitle] = useState<string>('');
  const [authorizerSignerName, setAuthorizerSignerName] = useState<string>('');
  const [authorizerSignatureUrl, setAuthorizerSignatureUrl] = useState<string>('');
  const [receivedBySignatory, setReceivedBySignatory] = useState<string>('');
  const [receivedBySignatoryTitle, setReceivedBySignatoryTitle] = useState<string>('');
  const [receivedBySignerName, setReceivedBySignerName] = useState<string>('');
  const [receivedBySignatureUrl, setReceivedBySignatureUrl] = useState<string>('');
  const [activeHistoryRecord, setActiveHistoryRecord] = useState<GeneratedDocumentRecord<RequestItem> | null>(null);
  const [sessionHistoryId, setSessionHistoryId] = useState<string | null>(null);
  const [isSavingHistory, setIsSavingHistory] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
  const [requestMergeOptions, setRequestMergeOptions] = useState<RequestMergeOptions>({ paymentMade: false, supplierReceipt: false });
  const [activePoNumber, setActivePoNumber] = useState<string>('');
  const [isSavingPoNumber, setIsSavingPoNumber] = useState(false);
  const [isUploadingPaymentDoc, setIsUploadingPaymentDoc] = useState(false);
  const [isUploadingSupplierDoc, setIsUploadingSupplierDoc] = useState(false);
  const [isPreparingMergePrint, setIsPreparingMergePrint] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [isGeneratingDossier, setIsGeneratingDossier] = useState(false);
  const [dossierResult, setDossierResult] = useState<{
    pdfBlob: Blob;
    pdfFileName: string;
    zipBlob: Blob;
    zipFileName: string;
    pdfSize: string;
    zipSize: string;
    publicUrl?: string;
  } | null>(null);
  const [isUploadingToCloud, setIsUploadingToCloud] = useState(false);
  const [dossierProgress, setDossierProgress] = useState<{
    current: number;
    total: number;
    stepText: string;
    percent: number;
  }>({ current: 0, total: 0, stepText: '', percent: 0 });
  const [dossierActiveRequisition, setDossierActiveRequisition] = useState<Request | null>(null);
  const cancelDossierRef = useRef(false);
  const dossierPrintRef = useRef<HTMLDivElement>(null);
  const dossierSummaryRef = useRef<HTMLDivElement>(null);

  const activeRequestCurrency = editingRequisition?.currency || currency || 'NGN';
  const activeRequestSymbol = getCurrencySymbol(activeRequestCurrency);

  const printConversion = useMemo(() => {
    if (!requisitionToPrint) return { rate: 1, convertedAmount: 0 };
    const originalCurrency = requisitionToPrint.currency || currency || 'NGN';
    return convertCurrency(1, originalCurrency, selectedPrintCurrency, exchangeRates, currency);
  }, [requisitionToPrint, selectedPrintCurrency, exchangeRates, currency]);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RequestItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isManualItem, setIsManualItem] = useState(true);
  const [itemTotalPrice, setItemTotalPrice] = useState(0);
  const [isInventoryPosOpen, setIsInventoryPosOpen] = useState(false);
  const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);

  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadContext, setUploadContext] = useState<{ jobOrder?: any, requisition?: any } | null>(null);
  
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [jobOrderPopover, setJobOrderPopover] = useState(false);
  const [inventoryPopover, setInventoryPopover] = useState(false);
  const [inventorySearch, setInventorySearch] = useState("");
  
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
  const [requestToPreview, setRequestToPreview] = useState<Request | null>(null);
  const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
  const [previewFiles, setPreviewFiles] = useState<PreviewableDocItem[]>([]);
  const [previewFileIndex, setPreviewFileIndex] = useState<number>(0);
  
  const [vendorPopoverOpen, setVendorPopoverOpen] = useState(false);
  const [newVendorName, setNewVendorName] = useState('');
  const [isNewVendorDialogOpen, setIsNewVendorDialogOpen] = useState(false);

  // Approval Status Mode
  const [approvalMode, setApprovalMode] = useState<"ALREADY_APPROVED" | "PENDING_APPROVAL">("PENDING_APPROVAL");
  const [approvedById, setApprovedById] = useState<string>("");

  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const canViewFinancials = useMemo(() => canUserViewFinancials(loggedInUser), [loggedInUser]);
  const isPrivilegedUser = useMemo(() => canUserViewFinancials(loggedInUser), [loggedInUser]);

  const isAdmin = useMemo(() => {
    if (!loggedInUser) return false;
    const adminRoles = ['Owner', 'Administrator', 'Accountant'];
    return (
      adminRoles.includes(loggedInUser.department) ||
      loggedInUser.department?.toLowerCase().includes('admin') ||
      loggedInUser.department?.toLowerCase().includes('owner') ||
      Boolean(loggedInUser.isSuperAdmin)
    );
  }, [loggedInUser]);

  const isOwnerOrAccountant = useMemo(() => {
    if (!loggedInUser) return false;
    const dept = (loggedInUser.department || '').trim().toLowerCase();
    const portfolio = (loggedInUser.portfolio || '').trim().toLowerCase();
    const isOwner =
      dept.includes('owner') ||
      dept.includes('admin') ||
      portfolio.includes('owner') ||
      portfolio.includes('admin') ||
      Boolean(loggedInUser.isSuperAdmin) ||
      (businessProfile?.owner_id && businessProfile.owner_id === loggedInUser.id);
    const isAccountant =
      dept.includes('accountant') ||
      dept.includes('accounting') ||
      dept.includes('finance') ||
      portfolio.includes('accountant') ||
      portfolio.includes('accounting');
    return isOwner || isAccountant;
  }, [loggedInUser, businessProfile]);

  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState(false);
  const [isMergeDialogOpen, setIsMergeDialogOpen] = useState(false);
  const [requestsToMerge, setRequestsToMerge] = useState<Request[]>([]);
  const [selectedRequisitions, setSelectedRequisitions] = useState<Request[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | RequisitionWorkflowTab>('all');
  const [reviewActionModal, setReviewActionModal] = useState<{ request: Request; mode: ReviewModalActionMode } | null>(null);

  const tableData = useMemo<RequisitionRow[]>(() => {
    return requests
      .filter(req => !req.excludeFromRequisitions)
      .map(req => {
        const isNonCurrentAsset =
          req.requestAssociation === 'NON_CURRENT_ASSET' ||
          req.expenditureType === 'CAPEX' ||
          req.expenseCategoryId === 'MANUAL_ASSET' ||
          req.expenseCategoryName?.toLowerCase().includes('non-current asset');
        const isFromStock =
          !isNonCurrentAsset && (
            req.requestAssociation === 'FROM_STOCK' ||
            req.jobOrderId === 'FROM_STOCK' ||
            Boolean(req.isStockRequisition)
          );
        const isForStock =
          !isNonCurrentAsset && !isFromStock && (
            req.requestAssociation === 'FOR_STOCK' ||
            req.jobOrderId === 'FOR_STOCK' ||
            Boolean(req.isPurchaseForStock)
          );
        const reqAssoc =
          req.requestAssociation ||
          (isNonCurrentAsset ? 'NON_CURRENT_ASSET' : isFromStock ? 'FROM_STOCK' : isForStock ? 'FOR_STOCK' : 'GENERAL_EXPENSE');

        let jobOrderNumber = '—';
        if (
          !isNonCurrentAsset &&
          !isForStock &&
          req.jobOrderId &&
          req.jobOrderId !== 'FROM_STOCK' &&
          req.jobOrderId !== 'FOR_STOCK' &&
          req.jobOrderId !== 'NON_CURRENT_ASSET' &&
          req.jobOrderId !== 'GENERAL_EXPENSE'
        ) {
          const jobOrder = jobOrders.find(jo => jo.id === req.jobOrderId);
          if (jobOrder) {
            jobOrderNumber = `#${jobOrder.jobOrderNumber} - ${jobOrder.customerName || ''}`;
          }
        }

        const amountPaid = (req.payments || []).reduce((acc, p) => acc + p.amount, 0);
        
        const assignedNames = (req.assignedToIds || [])
            .map(id => users.find(u => u.id === id)?.name)
            .filter((name): name is string => Boolean(name));

        const approverUser = req.approvedById ? users.find(u => u.id === req.approvedById) : null;
        let approverCleanName = approverUser?.name || null;
        if (!approverCleanName && req.approvals && req.approvals.length > 0) {
          const raw = req.approvals[req.approvals.length - 1].userName || "";
          approverCleanName = raw.replace(/\s*\([^)]*\)/g, "").trim() || raw;
        }

        const movementSteps: { name: string; isFinalApprover: boolean }[] = [];
        assignedNames.forEach(name => {
          movementSteps.push({ name, isFinalApprover: false });
        });

        const isApprovedOrDone = req.status === 'Approved' || req.status === 'Completed' || Boolean((req as any).isTreated) || Boolean(req.approvals && req.approvals.length > 0);

        if (isApprovedOrDone && approverCleanName) {
          const existingIdx = movementSteps.findIndex(s => s.name.toLowerCase() === approverCleanName!.toLowerCase());
          if (existingIdx !== -1) {
            movementSteps[existingIdx].isFinalApprover = true;
          } else {
            movementSteps.push({ name: approverCleanName, isFinalApprover: true });
          }
        } else if (!isApprovedOrDone && approverCleanName && assignedNames.length === 0) {
          movementSteps.push({ name: approverCleanName, isFinalApprover: false });
        }

        const reviewTrail = buildSerialReviewTrail(req, users);
        const fullAssigneeName = reviewTrail.length > 0
          ? formatSerialReviewTrailSummary(reviewTrail)
          : '—';
        
        const approvedByName = approverCleanName || (isApprovedOrDone ? 'Approved' : 'Pending');
        const createdByName = req.createdBy ? (users.find(u => u.id === req.createdBy)?.name || 'N/A') : (users.find(u => u.id === req.requestedById)?.name || 'N/A');

        return {
          ...req,
          requestAssociation: reqAssoc,
          amountPaid,
          jobOrderNumber: jobOrderNumber,
          requesterName: req.requestedById ? (users.find(u => u.id === req.requestedById)?.name || 'Nobody') : 'Nobody',
          createdByName,
          assigneeName: fullAssigneeName,
          approvedByName,
          currentAssigneeNames: assignedNames,
          movementSteps,
          reviewTrail,
        }
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [requests, jobOrders, users]);

  const tabCounts = useMemo(() => {
    const counts = {
      all: tableData.length,
      request: 0,
      review: 0,
      pending_approval: 0,
      approved: 0,
      cancelled: 0,
    };
    tableData.forEach((row) => {
      const stage = getRequisitionWorkflowTab(row);
      counts[stage] += 1;
    });
    return counts;
  }, [tableData]);

  const filteredTableData = useMemo(() => {
    if (activeTab === 'all') return tableData;
    return tableData.filter((row) => getRequisitionWorkflowTab(row) === activeTab);
  }, [tableData, activeTab]);
  
  const generateNewPurchaseNumber = useCallback(() => {
    return generatePurchaseOrderNumber({
      date: editingRequisition?.date || new Date(),
      existingRequests: requests,
    });
  }, [requests, editingRequisition?.date]);

  const handleGeneratePurchaseNumber = useCallback(() => {
      setEditingRequisition(prev => ({...prev, purchaseOrderNumber: generateNewPurchaseNumber()}));
  }, [generateNewPurchaseNumber]);

  const handleOpenRequisitionDialog = useCallback((requisition: Partial<Request> | null) => {
    const nextPoNumber = generateNewPurchaseNumber();
    let initialRequisition: Partial<Request>;
    if (requisition) {
      const isNonCurrentAsset =
        requisition.requestAssociation === 'NON_CURRENT_ASSET' ||
        requisition.expenditureType === 'CAPEX' ||
        requisition.expenseCategoryId === 'MANUAL_ASSET' ||
        requisition.expenseCategoryName?.toLowerCase().includes('non-current asset');
      const isFromStock =
        !isNonCurrentAsset && (
          requisition.requestAssociation === 'FROM_STOCK' ||
          requisition.jobOrderId === 'FROM_STOCK' ||
          Boolean(requisition.isStockRequisition)
        );
      const isForStock =
        !isNonCurrentAsset && !isFromStock && (
          requisition.requestAssociation === 'FOR_STOCK' ||
          requisition.jobOrderId === 'FOR_STOCK' ||
          Boolean(requisition.isPurchaseForStock)
        );
      const reqAssoc =
        requisition.requestAssociation || (isNonCurrentAsset ? 'NON_CURRENT_ASSET' : isFromStock ? 'FROM_STOCK' : isForStock ? 'FOR_STOCK' : 'GENERAL_EXPENSE');
      const realJobId =
        !isNonCurrentAsset &&
        !isForStock &&
        requisition.jobOrderId &&
        requisition.jobOrderId !== 'FROM_STOCK' &&
        requisition.jobOrderId !== 'FOR_STOCK' &&
        requisition.jobOrderId !== 'NON_CURRENT_ASSET' &&
        requisition.jobOrderId !== 'GENERAL_EXPENSE'
          ? requisition.jobOrderId
          : '';

      initialRequisition = {
        ...requisition,
        requestAssociation: reqAssoc,
        jobOrderId: realJobId,
      };
      setApprovalMode(requisition.status === 'Approved' || requisition.status === 'Completed' ? "ALREADY_APPROVED" : "PENDING_APPROVAL");
      const initialApprover = requisition.approvedById || "";
      setApprovedById(initialApprover);
    } else {
      initialRequisition = {
        ...EMPTY_REQUISITION,
        requestAssociation: 'GENERAL_EXPENSE',
        jobOrderId: '',
        requestedById: loggedInUser?.id || '',
        assignedToIds: [],
        purchaseOrderNumber: nextPoNumber,
        currency: currency || 'NGN',
        paymentStatus: 'Unpaid',
        payments: [],
      };
      setApprovalMode("PENDING_APPROVAL");
      setApprovedById("");
    }
    setEditingRequisition(initialRequisition);
    setSyncPaymentWithReqDate(true);
    setIsDirectAmount(initialRequisition.items?.length === 1 && initialRequisition.items[0]?.name === initialRequisition.description);
    setIsRequisitionDialogOpen(true);
  }, [loggedInUser?.id, generateNewPurchaseNumber, users]);
  
  const calculateRequisitionGrossSubtotal = (req: Partial<Request> | null) => {
    if (!req) return 0;
    if (isDirectAmount) {
      return (req.totalCost || 0) + (req.discount || 0);
    }
    return (req.items || []).reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
  };

  const handleRequisitionDiscountPercentageChange = (pctValue: string) => {
    if (!editingRequisition) return;
    if (pctValue === '') {
      setEditingRequisition(prev => prev ? ({
        ...prev,
        discountPercentage: undefined,
      }) : null);
      return;
    }
    const pct = parseFloat(pctValue);
    const subtotal = calculateRequisitionGrossSubtotal(editingRequisition);
    const amt = (!isNaN(pct) && subtotal > 0)
      ? Math.round(((subtotal * pct) / 100) * 100) / 100
      : undefined;

    setEditingRequisition(prev => prev ? ({
      ...prev,
      discountPercentage: !isNaN(pct) ? pct : undefined,
      discount: amt !== undefined ? amt : undefined,
      totalCost: amt !== undefined ? Math.max(0, subtotal - amt) : subtotal,
    }) : null);
  };

  const handleRequisitionDiscountAmountChange = (amtValue: string) => {
    if (!editingRequisition) return;
    if (amtValue === '') {
      const subtotal = calculateRequisitionGrossSubtotal(editingRequisition);
      setEditingRequisition(prev => prev ? ({
        ...prev,
        discount: undefined,
        discountPercentage: undefined,
        totalCost: subtotal,
      }) : null);
      return;
    }
    const amt = parseFloat(amtValue);
    const subtotal = calculateRequisitionGrossSubtotal(editingRequisition);
    const accuratePct = (!isNaN(amt) && subtotal > 0)
      ? parseFloat(((amt / subtotal) * 100).toFixed(2))
      : undefined;

    setEditingRequisition(prev => prev ? ({
      ...prev,
      discount: !isNaN(amt) ? amt : undefined,
      discountPercentage: accuratePct,
      totalCost: !isNaN(amt) ? Math.max(0, subtotal - amt) : subtotal,
    }) : null);
  };

  const handleRemoveRequisitionDiscountPercentage = () => {
    setEditingRequisition(prev => prev ? ({
      ...prev,
      discountPercentage: undefined,
    }) : null);
  };

  const handleSaveRequisition = async () => {
    if (!editingRequisition || !loggedInUser?.businessId) {
      toast({ title: "Error", description: "User or business not identified.", variant: "destructive" });
      return;
    }
    
    if (!editingRequisition.description) {
        toast({ title: "Description Required", description: "Please provide a description for this requisition.", variant: "destructive" });
        return;
    }
    
    let finalItems: RequestItem[] = editingRequisition.items || [];
    let finalTotalCost: number;

    const isNonCurrentAsset =
      editingRequisition.requestAssociation === 'NON_CURRENT_ASSET' ||
      editingRequisition.expenditureType === 'CAPEX';
    const isForStock =
      !isNonCurrentAsset && (
        editingRequisition.requestAssociation === 'FOR_STOCK' ||
        (!editingRequisition.requestAssociation && (editingRequisition.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition.isPurchaseForStock)))
      );
    const isFromStock =
      !isNonCurrentAsset && !isForStock && (
        editingRequisition.requestAssociation === 'FROM_STOCK' ||
        (!editingRequisition.requestAssociation && (editingRequisition.jobOrderId === 'FROM_STOCK' || Boolean(editingRequisition.isStockRequisition)))
      );

    if (isDirectAmount) {
        finalTotalCost = isFromStock ? 0 : (editingRequisition.totalCost || 0);
        const normName = (editingRequisition.description || "").trim().toLowerCase();
        const matched = inventory.find(
          inv => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
        );
        let directInvItemId = matched?.id || null;

        if (!directInvItemId && normName && (isFromStock || isForStock) && loggedInUser?.businessId) {
          try {
            const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
            const targetCatId = uncategorizedCat?.id || 'uncategorized';
            const newInvRef = await addDoc(collection(db, "inventory"), {
              name: editingRequisition.description.trim(),
              quantity: 0,
              price: matched?.price || (editingRequisition.totalCost || 0),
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

        finalItems = [{
            id: uid(),
            name: editingRequisition.description,
            quantity: 1,
            price: isFromStock ? (matched?.price || 0) : finalTotalCost,
            inventoryItemId: directInvItemId,
        }];
    } else if (isFromStock) {
        if (finalItems.length === 0) {
            toast({ title: "Items Required", description: "Please pick items from stock using the POS catalog or add items.", variant: "destructive" });
            return;
        }
        finalItems = finalItems.map((it) => {
          const unitPrice = (it.price && it.price > 0)
            ? it.price
            : inventory.find(inv => inv.id === it.inventoryItemId || inv.name?.trim().toLowerCase() === it.name?.trim().toLowerCase())?.price || 0;
          return { ...it, price: unitPrice };
        });
        finalTotalCost = finalItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

        if (loggedInUser?.businessId) {
          const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
          const targetCatId = uncategorizedCat?.id || 'uncategorized';
          for (let i = 0; i < finalItems.length; i++) {
            const it = finalItems[i];
            if (!it.inventoryItemId) {
              const normName = (it.name || "").trim().toLowerCase();
              const matched = inventory.find(
                inv => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
              );
              if (matched) {
                finalItems[i] = { ...it, inventoryItemId: matched.id };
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
                  finalItems[i] = { ...it, inventoryItemId: newInvRef.id };
                } catch (err) {
                  console.error("Error auto-registering item into inventory:", err);
                }
              }
            }
          }
        }
    } else {
        if (finalItems.length === 0) {
            toast({ title: "Items Required", description: "Please add at least one item to the requisition.", variant: "destructive" });
            return;
        }
        const calculatedItemsTotal = finalItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
        const discountAmt = editingRequisition.discount || (editingRequisition.discountPercentage ? (calculatedItemsTotal * editingRequisition.discountPercentage) / 100 : 0);
        finalTotalCost = Math.max(0, calculatedItemsTotal - discountAmt);

        if (isForStock && loggedInUser?.businessId) {
          const uncategorizedCat = inventoryCategories.find(c => c.name.toLowerCase() === 'uncategorized' || c.id === 'uncategorized');
          const targetCatId = uncategorizedCat?.id || 'uncategorized';
          for (let i = 0; i < finalItems.length; i++) {
            const it = finalItems[i];
            if (!it.inventoryItemId) {
              const normName = (it.name || "").trim().toLowerCase();
              const matched = inventory.find(
                inv => (inv.name || "").trim().toLowerCase() === normName && !inv.isNonCurrentAsset
              );
              if (matched) {
                finalItems[i] = { ...it, inventoryItemId: matched.id };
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
                  finalItems[i] = { ...it, inventoryItemId: newInvRef.id };
                } catch (err) {
                  console.error("Error auto-registering item into inventory:", err);
                }
              }
            }
          }
        }
    }
    
    const totalPaid = (editingRequisition.payments || []).reduce((acc, p) => acc + p.amount, 0);

    let paymentStatus: PaymentStatus = editingRequisition.paymentStatus || 'Unpaid';
    if (finalTotalCost > 0 && totalPaid >= finalTotalCost) {
        paymentStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
        paymentStatus = 'Partially Paid';
    } else {
        paymentStatus = editingRequisition.paymentStatus || 'Unpaid';
    }
    
    const createdById = (editingRequisition.id && editingRequisition.createdBy) 
        ? editingRequisition.createdBy 
        : (editingRequisition.requestedById !== loggedInUser.id ? loggedInUser.id : undefined);

    const isAlreadyApproved = approvalMode === "ALREADY_APPROVED";
    if (isAlreadyApproved && !canApproveRequisitions) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to grant financial approval on purchase requisitions.",
        variant: "destructive",
      });
      return;
    }
    
    const finalAssignedToIds = (editingRequisition.assignedToIds || []).filter((id) => id && id !== "NONE");
    const finalApprovedById = (isAlreadyApproved && approvedById && approvedById !== "NONE") ? approvedById : "";
    const approver = finalApprovedById ? users.find((u) => u.id === finalApprovedById) : null;
    const approverName = approver?.name || "Admin";

    let assetExpCatId = editingRequisition.expenseCategoryId;
    let assetExpCatName = editingRequisition.expenseCategoryName;
    if (isNonCurrentAsset) {
      let assetCat = expenseCategories.find((c: any) => c.type === "Non-Current Asset (for Balance Sheet)");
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
            businessId: loggedInUser.businessId,
          };
        } catch {}
      }
      assetExpCatId = assetCat?.id || "NON_CURRENT_ASSET_DEFAULT";
      assetExpCatName = assetCat?.name || "Non-Current Assets";
    }

    const originalReq = editingRequisition.id
      ? (requests.find(r => r.id === editingRequisition.id) || (editingRequisition as Request))
      : null;

    const preservedStatus = originalReq
      ? (originalReq.status === 'Pending' && isAlreadyApproved ? 'Approved' : (originalReq.status || editingRequisition.status || 'Pending'))
      : (isAlreadyApproved ? 'Approved' : 'Pending');

    const preservedApprovals = originalReq
      ? ((originalReq.approvals && originalReq.approvals.length > 0)
          ? originalReq.approvals
          : (originalReq.status === 'Pending' && isAlreadyApproved && finalApprovedById
              ? [{
                  userId: finalApprovedById,
                  userName: isFromStock ? `${approverName} (Stock Request Approval)` : `${approverName} (Verbal Request)`,
                  date: new Date().toISOString(),
                }]
              : []))
      : (isAlreadyApproved && finalApprovedById
          ? [{
              userId: finalApprovedById,
              userName: isFromStock ? `${approverName} (Stock Request Approval)` : `${approverName} (Verbal Request)`,
              date: new Date().toISOString(),
            }]
          : []);

    const requisitionData: Partial<Omit<Request, 'id'>> = {
        purchaseOrderNumber: editingRequisition.purchaseOrderNumber || generateNewPurchaseNumber(),
        requestAssociation: editingRequisition.requestAssociation || (isNonCurrentAsset ? 'NON_CURRENT_ASSET' : isFromStock ? 'FROM_STOCK' : isForStock ? 'FOR_STOCK' : 'GENERAL_EXPENSE'),
        jobOrderId: (isNonCurrentAsset || isForStock)
          ? (isNonCurrentAsset ? 'NON_CURRENT_ASSET' : 'FOR_STOCK')
          : (editingRequisition.jobOrderId || (editingRequisition.requestAssociation || "GENERAL_EXPENSE")),
        requestedById: (editingRequisition.requestedById && editingRequisition.requestedById !== "NONE") ? editingRequisition.requestedById : "",
        assignedToIds: finalAssignedToIds,
        vendorName: isFromStock ? "—" : (editingRequisition.vendorName || ""),
        vendorId: isFromStock ? "" : (editingRequisition.vendorId || ""),
        vendorAddress: isFromStock ? "" : (editingRequisition.vendorAddress || ""),
        date: editingRequisition.date || originalReq?.date || new Date().toISOString(),
        status: preservedStatus,
        approvals: preservedApprovals,
        paymentStatus: isFromStock ? ("—" as any) : paymentStatus,
        payments: isFromStock ? [] : (editingRequisition.payments || []),
        currency: editingRequisition.currency || currency || 'NGN',
        exchangeRate: editingRequisition.exchangeRate || (exchangeRates && editingRequisition.currency ? exchangeRates[editingRequisition.currency] : undefined),
        items: finalItems,
        totalCost: isFromStock ? 0 : finalTotalCost,
        discount: editingRequisition.discount !== undefined ? editingRequisition.discount : null,
        discountPercentage: editingRequisition.discountPercentage !== undefined ? editingRequisition.discountPercentage : null,
        requestDocuments: editingRequisition.requestDocuments || [],
        paymentMadeDocuments: editingRequisition.paymentMadeDocuments || [],
        supplierReceiptDocuments: editingRequisition.supplierReceiptDocuments || [],
        description: editingRequisition.description || "",
        isStockRequisition: isFromStock,
        isMovedFromStock: editingRequisition.isMovedFromStock || false,
        isMovedToInventory: isNonCurrentAsset ? true : (editingRequisition.isMovedToInventory || false),
        businessId: loggedInUser.businessId,
        isPurchaseForStock: isForStock,
        ...(isNonCurrentAsset ? {
          expenditureType: 'CAPEX' as const,
          expenseCategoryId: assetExpCatId,
          expenseCategoryName: assetExpCatName,
        } : {}),
    };

    if (originalReq?.approvedById || (isAlreadyApproved && finalApprovedById)) {
      requisitionData.approvedById = originalReq?.approvedById || finalApprovedById;
    }

    if (originalReq) {
      if (originalReq.workflowStage) requisitionData.workflowStage = originalReq.workflowStage;
      if (originalReq.reviewedById !== undefined) requisitionData.reviewedById = originalReq.reviewedById;
      if (originalReq.reviewedByName !== undefined) requisitionData.reviewedByName = originalReq.reviewedByName;
      if (originalReq.reviewedAt !== undefined) requisitionData.reviewedAt = originalReq.reviewedAt;
      if (originalReq.reviewNote !== undefined) requisitionData.reviewNote = originalReq.reviewNote;
      if (originalReq.returnedForReviewReason !== undefined) requisitionData.returnedForReviewReason = originalReq.returnedForReviewReason;
      if (originalReq.returnedById !== undefined) requisitionData.returnedById = originalReq.returnedById;
      if (originalReq.returnedByName !== undefined) requisitionData.returnedByName = originalReq.returnedByName;
      if (originalReq.returnedAt !== undefined) requisitionData.returnedAt = originalReq.returnedAt;
      if (originalReq.cancelledReason !== undefined) requisitionData.cancelledReason = originalReq.cancelledReason;
      if (originalReq.cancelledById !== undefined) requisitionData.cancelledById = originalReq.cancelledById;
      if (originalReq.cancelledByName !== undefined) requisitionData.cancelledByName = originalReq.cancelledByName;
      if (originalReq.cancelledAt !== undefined) requisitionData.cancelledAt = originalReq.cancelledAt;
    }

    if (createdById) {
      requisitionData.createdBy = createdById;
    }

    // Synchronize request items with Out of Stock inventory table for Store requests
    if ((isForStock || isFromStock) && loggedInUser?.businessId) {
      try {
        const syncResult = await syncRequestItemsWithInventory({
          originalReq: originalReq,
          updatedItems: finalItems,
          requestAssociation: requisitionData.requestAssociation,
          businessId: loggedInUser.businessId,
          inventoryCatalog: inventory,
          defaultCategoryId: inventoryCategories[0]?.id || "uncategorized",
        });
        requisitionData.items = syncResult.updatedItems;
        if (syncResult.removedInventoryIds.length > 0) {
          setInventory(prev => prev.filter(inv => !syncResult.removedInventoryIds.includes(inv.id)));
        }
      } catch (syncErr) {
        console.warn("Could not sync items with inventory:", syncErr);
      }
    }

    // Filter out any undefined fields so Firestore never rejects the document
    const cleanRequisitionData: Record<string, any> = {};
    for (const [k, v] of Object.entries(requisitionData)) {
      if (v !== undefined) cleanRequisitionData[k] = v;
    }

    try {
        if (editingRequisition.id) {
            await updateDoc(doc(db, 'requests', editingRequisition.id), cleanRequisitionData);
            toast({ title: "Requisition Updated" });
        } else {
            await addDoc(collection(db, 'requests'), cleanRequisitionData);
            if (isNonCurrentAsset) {
                let nonCurrentInvCat = inventoryCategories.find(
                  c => c.name.trim().toLowerCase() === "non-current assets" || c.name.trim().toLowerCase() === "fixed assets"
                );
                let invCatId = nonCurrentInvCat?.id;
                if (!invCatId) {
                  const newCatRef = await addDoc(collection(db, "inventory_categories"), {
                    name: "Non-Current Assets",
                    businessId: loggedInUser.businessId,
                  });
                  invCatId = newCatRef.id;
                }
                for (const it of finalItems) {
                  const qtyToAdd = Math.max(1, it.quantity || 1);
                  const existingInv = inventory.find(
                    inv => inv.name.trim().toLowerCase() === it.name.trim().toLowerCase() && (inv.inventoryCategoryId === invCatId || Boolean(inv.isNonCurrentAsset))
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
            toast({ title: isNonCurrentAsset ? "Non-Current Asset Requisition Created" : "Requisition Created" });
        }
        setIsRequisitionDialogOpen(false);
        setEditingRequisition(null);
    } catch(error: any) {
          console.error("Application error:", error);
       toast({ title: "Error saving requisition", description: error.message, variant: "destructive" });
    }
  };

  const [requisitionToDelete, setRequisitionToDelete] = useState<Request | null>(null);
  const [bulkRequisitionsToDelete, setBulkRequisitionsToDelete] = useState<string[] | null>(null);

  const promptDeleteRequisition = (requisitionId: string) => {
    const target = requests.find(r => r.id === requisitionId || r.purchaseOrderNumber === requisitionId);
    if (target) {
      setRequisitionToDelete(target);
    } else {
      handleDeleteRequisition(requisitionId);
    }
  };

  const promptBulkDelete = (selectedIds: string[]) => {
    setBulkRequisitionsToDelete(selectedIds);
  };

  const handleDeleteRequisition = async (requisitionId: string) => {
    try {
        setRequests(prev => prev.filter(r => r.id !== requisitionId && r.purchaseOrderNumber !== requisitionId));
        await deleteRequest(requisitionId);
        toast({ title: "Requisition Deleted", variant: "destructive" });
    } catch (error: any) {
        console.error("Application error:", error);
        toast({ title: "Error deleting requisition", description: error.message, variant: "destructive" });
    }
  };
  
  const handleBulkDelete = async (selectedIds: string[]) => {
    setRequests(prev => prev.filter(r => !selectedIds.includes(r.id) && !selectedIds.includes(r.purchaseOrderNumber || "")));
    try {
      await Promise.all(selectedIds.map(id => deleteRequest(id)));
      toast({
        title: `${selectedIds.length} requisition(s) deleted`,
        variant: "destructive",
      });
    } catch (error: any) {
      console.error("Application error:", error);
      toast({
        title: "Error deleting requisitions",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenItemDialog = (item: RequestItem | null) => {
    const newItem = item ? { ...item } : { ...EMPTY_REQUISITION_ITEM, id: uid() };
    
    let initialIsManual = true;
    if (editingRequisition?.items && editingRequisition.items.length > 0 && editingRequisition.items.every(i => i.inventoryItemId)) {
        initialIsManual = false;
    }

    setEditingItem(newItem);
    setItemTotalPrice((newItem.price || 0) * (newItem.quantity || 0));
    setIsManualItem(item ? !item.inventoryItemId : initialIsManual);
    setIsItemDialogOpen(true);
  };
  
   const handleUnitPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newPrice = parseFloat(e.target.value) || 0;
    if (editingItem) {
        setEditingItem(prev => ({...prev!, price: newPrice}));
        setItemTotalPrice(newPrice * editingItem.quantity);
    }
  };

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newQuantity = parseInt(e.target.value, 10) || 0;
      if (editingItem) {
        setEditingItem(prev => ({...prev!, quantity: newQuantity}));
        setItemTotalPrice(newQuantity * (editingItem.price || 0));
      }
  };
  
  const handleTotalPriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newTotal = parseFloat(e.target.value) || 0;
      setItemTotalPrice(newTotal);
      if (editingItem?.quantity && editingItem.quantity > 0) {
          const newPrice = newTotal / editingItem.quantity;
          setEditingItem(prev => ({...prev!, price: parseFloat(newPrice.toFixed(2))}));
      }
  };


  const handleSaveItem = () => {
    if (!editingItem || !editingRequisition) return;
    
    let updatedItems = [...(editingRequisition.items || [])];
    const existingIndex = updatedItems.findIndex(i => i.id === editingItem.id);

    if (existingIndex > -1) {
        updatedItems[existingIndex] = editingItem;
    } else {
        updatedItems.push(editingItem);
    }

    const isFromStock =
      editingRequisition.requestAssociation === 'FROM_STOCK' ||
      editingRequisition.jobOrderId === 'FROM_STOCK' ||
      Boolean(editingRequisition.isStockRequisition);
    const newTotal = isFromStock ? 0 : updatedItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);

    setEditingRequisition(prev => ({ ...prev, items: updatedItems, totalCost: newTotal }));
    setIsItemDialogOpen(false);
    setEditingItem(null);
  };

  const handleInventoryItemSelect = (itemId: string) => {
    const selectedInventoryItem = inventory.find(i => i.id === itemId);
    if (selectedInventoryItem && editingItem) {
        const updatedItem = {
            ...editingItem,
            name: selectedInventoryItem.name,
            price: selectedInventoryItem.price,
            inventoryItemId: selectedInventoryItem.id,
        };
        setEditingItem(updatedItem);
        setItemTotalPrice(updatedItem.price * updatedItem.quantity);
        setInventoryPopover(false);
    }
  };
  
  const handleDeleteItem = (itemId: string) => {
    if (!editingRequisition) return;
    const updated = editingRequisition?.items?.filter(i => i.id !== itemId) || [];
    const isFromStock =
      editingRequisition.requestAssociation === 'FROM_STOCK' ||
      editingRequisition.jobOrderId === 'FROM_STOCK' ||
      Boolean(editingRequisition.isStockRequisition);
    const newTotal = isFromStock ? 0 : updated.reduce((sum, it) => sum + (it.price * it.quantity), 0);
    setEditingRequisition(prev => ({
        ...prev,
        items: updated,
        totalCost: newTotal,
    }));
  };

  const handleSaveSheetItems = (sheetItems: SheetItemResult[]) => {
    if (!editingRequisition) return;

    const isFromStock =
      editingRequisition.requestAssociation === 'FROM_STOCK' ||
      editingRequisition.jobOrderId === 'FROM_STOCK' ||
      Boolean(editingRequisition.isStockRequisition);

    const mappedItems: RequestItem[] = sheetItems.map((si, idx) => ({
      id: `sheet-item-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
      name: si.description,
      quantity: si.quantity > 0 ? si.quantity : 1,
      price: si.unitPrice || 0,
      inventoryItemId: null,
    }));

    const newTotal = isFromStock ? 0 : mappedItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);

    setEditingRequisition(prev => prev ? ({
      ...prev,
      items: mappedItems,
      totalCost: newTotal,
    }) : prev);

    toast({
      title: "Sheet Items Applied!",
      description: `Loaded ${mappedItems.length} line item(s) into requisition.`,
    });
  };

  const handleSetManualItem = (manual: boolean) => {
    setIsManualItem(manual);
    if (!manual) {
      setIsInventoryPosOpen(true);
    }
    if (manual && editingItem) {
        setEditingItem(prev => ({
            ...prev!,
            name: '',
            price: 0,
            inventoryItemId: null
        }));
        setItemTotalPrice(0);
    }
  };

  const handleConfirmPosPicks = (picks: SelectedInventoryPick[]) => {
    if (!editingRequisition) return;
    const isFromStock =
      editingRequisition.requestAssociation === 'FROM_STOCK' ||
      editingRequisition.jobOrderId === 'FROM_STOCK' ||
      Boolean(editingRequisition.isStockRequisition);
    const existing = editingRequisition.items || [];

    const newItems: RequestItem[] = picks.map((p) => ({
      id: uid(),
      name: p.name,
      quantity: p.quantity,
      price: isFromStock ? 0 : (p.price || 0),
      inventoryItemId: p.inventoryItemId,
    }));

    if (isItemDialogOpen && editingItem) {
      const filtered = existing.filter(i => i.id !== editingItem.id);
      const combined = [...filtered, ...newItems];
      const newTotal = isFromStock ? 0 : combined.reduce((sum, it) => sum + (it.price * it.quantity), 0);
      setEditingRequisition(prev => ({
        ...prev,
        items: combined,
        totalCost: newTotal,
      }));
      setIsItemDialogOpen(false);
      setEditingItem(null);
    } else {
      const merged = [...existing];
      newItems.forEach(newItem => {
        const idx = merged.findIndex(m => m.inventoryItemId && m.inventoryItemId === newItem.inventoryItemId);
        if (idx > -1) {
          merged[idx] = { 
            ...merged[idx], 
            quantity: merged[idx].quantity + newItem.quantity,
            price: isFromStock ? 0 : (newItem.price || merged[idx].price || 0)
          };
        } else {
          merged.push(newItem);
        }
      });
      const newTotal = isFromStock ? 0 : merged.reduce((sum, it) => sum + (it.price * it.quantity), 0);
      setEditingRequisition(prev => ({
        ...prev,
        items: merged,
        totalCost: newTotal,
      }));
    }

    setIsInventoryPosOpen(false);
    toast({
      title: isFromStock ? "Inventory Stock Selected" : "Restock Items Added",
      description: `Added ${picks.length} item(s) to requisition.`,
    });
  };
  
  const handleOpenUploadDialog = () => {
    if (!editingRequisition) return;
    setUploadContext({ requisition: editingRequisition });
    setIsUploadDialogOpen(true);
  };
  
  const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
      if (!editingRequisition) return;
      setEditingRequisition(prev => ({ ...prev, requestDocuments: [...(prev?.requestDocuments || []), ...uploadedPaths] }));
  };

  const handleUnlinkComplete = (updatedDocs: DocumentReference[]) => {
    if (editingRequisition) {
      setEditingRequisition(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
    }
    if (requestToPreview) {
      setRequestToPreview(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled: updatedDocs.length > 0 } : null);
    }
    if (uploadContext?.requisition?.id) {
      const reqId = uploadContext.requisition.id;
      setRequests(prev => prev.map(r => r.id === reqId ? { ...r, requestDocuments: updatedDocs, isFiled: updatedDocs.length > 0 } : r));
    }
  };

  const handleUnlinkDocumentFromRequisition = async (reqId: string, docPath: string) => {
    try {
      const targetReq = requests.find(r => r.id === reqId) || requestToPreview;
      if (!targetReq) return;

      const currentDocs = (targetReq.requestDocuments || []) as (DocumentReference | string)[];
      const updatedDocs = currentDocs.filter(d => (typeof d === "string" ? d : d.path) !== docPath) as DocumentReference[];

      await updateDoc(doc(db, "requests", reqId), {
        requestDocuments: updatedDocs,
        isFiled: updatedDocs.length > 0 ? (targetReq.isFiled ?? true) : false,
        filedFolderPath: updatedDocs.length > 0 ? targetReq.filedFolderPath : null,
      });

      setRequests(prev => prev.map(r => r.id === reqId ? { ...r, requestDocuments: updatedDocs, isFiled: updatedDocs.length > 0 } : r));
      if (requestToPreview && requestToPreview.id === reqId) {
        setRequestToPreview(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled: updatedDocs.length > 0 } : null);
      }
      if (editingRequisition && editingRequisition.id === reqId) {
        setEditingRequisition(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
      }

      toast({
        title: "Document Unlinked / Unattached",
        description: "The document has been detached from this requisition. The original file remains in File Manager.",
      });
    } catch (err: any) {
      console.error("Error unlinking document:", err);
      toast({
        variant: "destructive",
        title: "Unlink Failed",
        description: err.message || "Failed to unlink document.",
      });
    }
  };

  const handleRemoveDocFromEditing = (docPath: string) => {
    if (!editingRequisition) return;
    const updatedDocs = (editingRequisition.requestDocuments || []).filter(d => (typeof d === "string" ? d : d.path) !== docPath);
    setEditingRequisition(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
  };

  const syncUpdatedRequestLocal = (updatedReq: Request) => {
    setRequests(prev => prev.map(r => (r.id === updatedReq.id ? updatedReq : r)));
    setRequestToPreview(prev => (prev && prev.id === updatedReq.id ? updatedReq : prev));
    setRequisitionToPrint(prev => {
      if (!prev || prev.id !== updatedReq.id) return prev;
      return {
        ...prev,
        purchaseOrderNumber: updatedReq.purchaseOrderNumber,
        paymentMadeDocuments: updatedReq.paymentMadeDocuments,
        supplierReceiptDocuments: updatedReq.supplierReceiptDocuments,
        requestDocuments: updatedReq.requestDocuments,
      };
    });
  };

  const handleUploadSupportingFiles = async (
    targetReq: Request,
    files: FileList,
    category: 'paymentMade' | 'supplierReceipt'
  ) => {
    if (!loggedInUser?.businessId || !files || files.length === 0) return;
    if (category === 'paymentMade') setIsUploadingPaymentDoc(true);
    else setIsUploadingSupplierDoc(true);
    try {
      const updatedReq = await uploadRequestCategoryFiles({
        request: targetReq,
        businessId: loggedInUser.businessId,
        files,
        category,
        uploadedByName: loggedInUser.name,
      });
      syncUpdatedRequestLocal(updatedReq);
      setRequestMergeOptions(prev => ({
        ...prev,
        [category]: true,
      }));
      toast({
        title: category === 'paymentMade' ? 'Payment Proof Uploaded' : 'Supplier Receipt / Invoice Uploaded',
        description: `${files.length} file(s) uploaded and linked successfully.`,
      });
    } catch (err: any) {
      console.error('Upload error:', err);
      toast({
        title: 'Upload Failed',
        description: err.message || 'Could not upload supporting document(s).',
        variant: 'destructive',
      });
    } finally {
      if (category === 'paymentMade') setIsUploadingPaymentDoc(false);
      else setIsUploadingSupplierDoc(false);
    }
  };

  const handleDeleteSupportingFile = async (
    targetReq: Request,
    docPath: string,
    category: 'paymentMade' | 'supplierReceipt'
  ) => {
    if (!loggedInUser?.businessId) return;
    try {
      const updatedReq = await removeRequestCategoryFile({
        request: targetReq,
        businessId: loggedInUser.businessId,
        docPath,
        category,
      });
      syncUpdatedRequestLocal(updatedReq);
      toast({
        title: 'Document Removed',
        description: 'Supporting document unlinked successfully.',
      });
    } catch (err: any) {
      toast({
        title: 'Remove Failed',
        description: err.message || 'Could not remove document.',
        variant: 'destructive',
      });
    }
  };

  const handleUpdatePrintPoNumber = async () => {
    if (!requisitionToPrint) return;
    const trimmed = activePoNumber.trim();
    const targetRequest = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    setIsSavingPoNumber(true);
    try {
      await updateDoc(doc(db, 'requests', targetRequest.id), {
        purchaseOrderNumber: trimmed,
      });
      const updatedReq: Request = {
        ...targetRequest,
        purchaseOrderNumber: trimmed,
      };
      syncUpdatedRequestLocal(updatedReq);
      setRequisitionToPrint(prev => (prev ? { ...prev, purchaseOrderNumber: trimmed } : prev));
      toast({
        title: 'PO Number Updated',
        description: trimmed ? `PO Number saved as "${trimmed}".` : 'PO Number cleared.',
      });
    } catch (err: any) {
      toast({
        title: 'Failed to Update PO Number',
        description: err.message || 'Could not save PO number.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingPoNumber(false);
    }
  };

  const handleOpenPrintDialog = (requisition: Request) => {
    setActiveHistoryRecord(null);
    setSessionHistoryId(null);
    setSplitPercentage(100);
    setIsRequestMode(false);
    setIsVendorMode(false);
    setIsCompanionOpen(false);
    setInitiatorName(loggedInUser?.name || '');
    setInitiatorEmail(loggedInUser?.email || '');
    setRequestMergeOptions({ paymentMade: false, supplierReceipt: false });
    setActivePoNumber(requisition.purchaseOrderNumber || '');
    setPrintHeaderStyle(businessProfile?.headerStyle || (businessProfile?.headerBannerUrl ? 'banner' : 'standard'));
    setRequisitionToPrint(requisition);
    setSelectedPrintCurrency(requisition.currency || currency || 'NGN');

    // Default Requester
    const reqUser = users.find(u => u.id === requisition.requestedById) || (requisition.createdBy ? users.find(u => u.id === requisition.createdBy) : null);
    const reqName = reqUser ? reqUser.name : '';
    setRequesterSignatory(reqName);
    setRequesterSignatoryTitle(reqUser?.portfolio || reqUser?.department || 'Requester');
    setRequesterSignerName(reqName);
    setRequesterSignatureUrl(reqUser?.signatureUrl || '');

    // Default Reviewer
    const reviewApproval = (requisition.approvals || []).find(a => (a?.userName || '').includes('(Reviewed)'));
    const rawReviewName = reviewApproval ? reviewApproval.userName.replace(/\s*\(Reviewed\)\s*$/, '').trim() : '';
    const reviewerUser = requisition.reviewedById ? users.find(u => u.id === requisition.reviewedById) : null;
    const revName = requisition.reviewedByName || reviewerUser?.name || rawReviewName || '';
    const matchedRevUser = users.find(u => u.name === revName || u.id === requisition.reviewedById);
    setReviewerSignatory(revName);
    setReviewerSignatoryTitle(matchedRevUser?.portfolio || matchedRevUser?.department || (revName ? 'Reviewer' : ''));
    setReviewerSignerName(revName);
    setReviewerSignatureUrl(matchedRevUser?.signatureUrl || '');

    setPoStandardDetails(buildInitialPoDetails(requisition, suppliers, businessProfile?.defaultPoTerms));

    // Default Authorizer / Approver
    const verbalApproval = (requisition.approvals || []).find(a => (a?.userName || '').includes('Verbal Consent'));
    const approverUser = requisition.approvedById ? users.find(u => u.id === requisition.approvedById) : null;
    const authName = verbalApproval
      ? verbalApproval.userName
      : approverUser
      ? approverUser.name
      : (requisition.approvals && requisition.approvals.length > 0)
      ? requisition.approvals[requisition.approvals.length - 1]?.userName || ''
      : '';
    const matchedAuthUser = users.find(u => u.name === authName || u.id === requisition.approvedById);
    setAuthorizerSignatory(authName);
    setAuthorizerSignatoryTitle(matchedAuthUser?.portfolio || matchedAuthUser?.department || (authName ? 'Authorizer / Approver' : ''));
    setAuthorizerSignerName(authName);
    setAuthorizerSignatureUrl(matchedAuthUser?.signatureUrl || '');

    // Default Received By
    const recUser = requisition.receivedById ? users.find(u => u.id === requisition.receivedById) : null;
    const recName = requisition.receivedByName || recUser?.name || '';
    const matchedRecUser = users.find(u => u.name === recName || u.id === requisition.receivedById);
    setReceivedBySignatory(recName);
    setReceivedBySignatoryTitle(matchedRecUser?.portfolio || matchedRecUser?.department || (recName ? 'Received By' : ''));
    setReceivedBySignerName(recName);
    setReceivedBySignatureUrl(matchedRecUser?.signatureUrl || '');

    setIsPrintDialogOpen(true);
  };

  const handleReviewerSignatoryUpdate = async (name: string, title: string, matchedUser?: User | null) => {
    setReviewerSignatory(name);
    setReviewerSignatoryTitle(title);
    if (!name || !requisitionToPrint || activeHistoryRecord) return;
    const liveTarget = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    try {
      const result = await performRequestReviewAction({
        request: liveTarget,
        reviewerUser: matchedUser || users.find(u => u.name === name) || null,
        reviewerName: name,
        actorUser: loggedInUser,
        role: currentUserRole,
      });
      if (result.performed) {
        setRequests(prev => prev.map(r => (r.id === result.updatedRequest.id ? result.updatedRequest : r)));
        setRequisitionToPrint(prev => (prev && prev.id === result.updatedRequest.id ? result.updatedRequest : prev));
        toast({
          title: "Review Action Recorded",
          description: `Requisition #${liveTarget.purchaseOrderNumber || liveTarget.id.substring(0, 7)} marked For Review by ${name}.`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Review Action Failed",
        description: err.message || "Could not record review action.",
        variant: "destructive",
      });
    }
  };

  const handleRowReviewRequest = async (targetRequest: Request) => {
    if (!loggedInUser) return;
    try {
      const result = await performRequestReviewAction({
        request: targetRequest,
        reviewerUser: loggedInUser,
        reviewerName: loggedInUser.name || 'Reviewer',
        actorUser: loggedInUser,
        role: currentUserRole,
      });
      if (result.performed) {
        setRequests(prev => prev.map(r => (r.id === result.updatedRequest.id ? result.updatedRequest : r)));
        toast({
          title: "Marked For Review",
          description: `Requisition #${targetRequest.purchaseOrderNumber || targetRequest.id.substring(0, 7)} reviewed by ${loggedInUser.name}. Ready for final approval.`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Review Failed",
        description: err.message || "You may not have permission to review requisitions.",
        variant: "destructive",
      });
    }
  };

  const handleConfirmReviewModalAction = async ({
    mode,
    selectedUserId,
    note,
  }: {
    mode: ReviewModalActionMode;
    selectedUserId?: string;
    note: string;
  }) => {
    if (!reviewActionModal?.request || !loggedInUser) return;
    const targetReq = requests.find((r) => r.id === reviewActionModal.request.id) || reviewActionModal.request;
    const targetUser = selectedUserId ? users.find((u) => u.id === selectedUserId) : undefined;
    try {
      let updated: Request | null = null;
      if (mode === "move_to_review") {
        if (!targetUser) return;
        updated = await moveRequestToReview({
          request: targetReq,
          reviewerUser: targetUser,
          actorUser: loggedInUser,
          note,
        });
        toast({
          title: "Moved for Review",
          description: `Sent to ${targetUser.name}'s Dashboard and moved to the Review tab.`,
        });
      } else if (mode === "move_to_approval") {
        if (!targetUser) return;
        updated = await submitReviewedForApproval({
          request: targetReq,
          approverUser: targetUser,
          reviewerUser: loggedInUser,
          actorUser: loggedInUser,
          reviewNote: note,
        });
        toast({
          title: "Moved for Approval",
          description: `Reviewed by ${loggedInUser.name} and sent to ${targetUser.name} for Approval.`,
        });
      } else if (mode === "return_to_review") {
        if (!targetUser) return;
        updated = await returnRequestForReReview({
          request: targetReq,
          reviewerUser: targetUser,
          actorUser: loggedInUser,
          reason: note,
        });
        toast({
          title: "Returned to Review",
          description: `Sent back to ${targetUser.name}'s Dashboard for a second review.`,
        });
      } else if (mode === "cancel_request") {
        updated = await cancelRequestAtReview({
          request: targetReq,
          actorUser: loggedInUser,
          reason: note,
        });
        toast({
          title: "Request Cancelled",
          description: "Moved to the Cancelled tab and cleared from active review queues.",
          variant: "destructive",
        });
      }

      if (updated) {
        syncUpdatedRequestLocal(updated);
        if (requestToPreview && requestToPreview.id === updated.id) {
          setRequestToPreview(updated);
        }
      }
    } catch (err: any) {
      toast({
        title: "Action Failed",
        description: err.message || "Could not update workflow stage.",
        variant: "destructive",
      });
    }
  };

  const handleQuickApproveRequisition = async (targetRequest: Request) => {
    if (!loggedInUser) return;
    if (!canPerformSignatoryWorkflowAction(loggedInUser, currentUserRole)) {
      toast({
        title: "Permission Denied",
        description: "Your role does not have permission to approve requisitions.",
        variant: "destructive",
      });
      return;
    }
    try {
      const result = await performRequestApprovalAction({
        request: targetRequest,
        approverUser: loggedInUser,
        approverName: loggedInUser.name || "Approver",
        actorUser: loggedInUser,
        role: currentUserRole,
      });
      if (result.performed) {
        syncUpdatedRequestLocal(result.updatedRequest);
        if (requestToPreview && requestToPreview.id === result.updatedRequest.id) {
          setRequestToPreview(result.updatedRequest);
        }
        toast({
          title: "Request Approved",
          description: `Moved to the Approved tab (approved by ${loggedInUser.name}).`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Approval Failed",
        description: err.message || "Could not approve request.",
        variant: "destructive",
      });
    }
  };

  const handleSavePoDetailsToRequest = async () => {
    if (!requisitionToPrint || activeHistoryRecord) return;
    setIsSavingPoDetails(true);
    const liveTarget = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    try {
      const updates: Partial<Request> = {
        vendorId: poStandardDetails.vendorId.trim() || '',
        vendorName: poStandardDetails.vendorName.trim() || '',
        vendorAddress: poStandardDetails.vendorAddress.trim() || null,
        shipToName: poStandardDetails.shipToName.trim() || null,
        shipToAddress: poStandardDetails.shipToAddress.trim() || null,
        quoteRefNumber: poStandardDetails.quoteRefNumber.trim() || null,
        validityPeriod: poStandardDetails.validityPeriod.trim() || null,
        vendorContactPerson: poStandardDetails.vendorContactPerson.trim() || null,
        vendorPhone: poStandardDetails.vendorPhone.trim() || null,
        vendorEmail: poStandardDetails.vendorEmail.trim() || null,
        vendorCode: poStandardDetails.vendorCode.trim() || null,
        termsAndConditions: poStandardDetails.termsAndConditions.trim() || null,
        poDisplayMode: poStandardDetails.displayMode || 'supplier_and_terms',
      };
      await updateDoc(doc(db, 'requests', liveTarget.id), sanitizeFirestoreData(updates));
      const updatedReq: Request = { ...liveTarget, ...updates };
      syncUpdatedRequestLocal(updatedReq);
      setRequisitionToPrint(updatedReq);
      toast({
        title: "PO Details Saved",
        description: "Ship To, supplier contact, quote ref, and terms saved to this requisition.",
      });
    } catch (err: any) {
      toast({
        title: "Save Failed",
        description: err.message || "Could not save PO details.",
        variant: "destructive",
      });
    } finally {
      setIsSavingPoDetails(false);
    }
  };

  const handleSaveDefaultPoTerms = async (terms: string) => {
    setIsSavingDefaultPoTerms(true);
    try {
      await updateBusinessProfile({ defaultPoTerms: terms.trim() || null });
      toast({
        title: "Company Default PO Terms Updated",
        description: "All new Purchase Orders will automatically pre-fill with these terms.",
      });
    } catch (err: any) {
      toast({
        title: "Update Failed",
        description: err.message || "Could not save default PO terms to Settings.",
        variant: "destructive",
      });
    } finally {
      setIsSavingDefaultPoTerms(false);
    }
  };

  const handleAuthorizerSignatoryUpdate = async (name: string, title: string, matchedUser?: User | null) => {
    setAuthorizerSignatory(name);
    setAuthorizerSignatoryTitle(title);
    if (!name || !requisitionToPrint || activeHistoryRecord) return;
    const liveTarget = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    try {
      const result = await performRequestApprovalAction({
        request: liveTarget,
        approverUser: matchedUser || users.find(u => u.name === name) || null,
        approverName: name,
        actorUser: loggedInUser,
        role: currentUserRole,
      });
      if (result.performed) {
        setRequests(prev => prev.map(r => (r.id === result.updatedRequest.id ? result.updatedRequest : r)));
        setRequisitionToPrint(prev => (prev && prev.id === result.updatedRequest.id ? result.updatedRequest : prev));
        toast({
          title: "Approval Action Recorded",
          description: `Requisition #${liveTarget.purchaseOrderNumber || liveTarget.id.substring(0, 7)} approved by ${name}.`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Approval Action Failed",
        description: err.message || "Could not record approval action.",
        variant: "destructive",
      });
    }
  };

  const handleReceivedBySignatoryUpdate = async (name: string, title: string, matchedUser?: User | null) => {
    setReceivedBySignatory(name);
    setReceivedBySignatoryTitle(title);
    if (!name || !requisitionToPrint || activeHistoryRecord) return;
    const liveTarget = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    try {
      const result = await performRequestReceiptAction({
        request: liveTarget,
        receiverUser: matchedUser || users.find(u => u.name === name) || null,
        receiverName: name,
        actorUser: loggedInUser,
        role: currentUserRole,
        inventoryCatalog: inventory,
        inventoryCategories,
      });
      if (result.performed) {
        setRequests(prev => prev.map(r => (r.id === result.updatedRequest.id ? result.updatedRequest : r)));
        setRequisitionToPrint(prev => (prev && prev.id === result.updatedRequest.id ? result.updatedRequest : prev));
        toast({
          title: result.modeLabel || "Receipt Action Recorded",
          description: `Confirmed received by ${name}${result.didIssueStock ? " (Stock released from store)" : ""}.`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Receipt Action Failed",
        description: err.message || "Could not record receipt / issuance.",
        variant: "destructive",
      });
    }
  };

  const saveGeneratedRequestToHistory = async (
    actionType: 'PDF' | 'Excel' | 'Saved',
    extra?: { pdfUrl?: string; pdfPath?: string; forceNew?: boolean }
  ) => {
    if (!requisitionToPrint) return null;
    const targetRequest = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    const recordId = (!extra?.forceNew && (activeHistoryRecord?.id || sessionHistoryId)) ? (activeHistoryRecord?.id || sessionHistoryId)! : `gen_req_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

    const sanitizedSnapshotItems: RequestItem[] = (targetRequest.items || []).map(it => {
      const clean: Record<string, any> = { ...it };
      for (const [k, v] of Object.entries(clean)) {
        if (v === undefined) clean[k] = null;
      }
      return clean as RequestItem;
    });

    const hasMerge = Boolean(requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt);

    const reqSnapshot: Partial<Request> = {
      id: targetRequest.id,
      purchaseOrderNumber: activePoNumber.trim() || targetRequest.purchaseOrderNumber,
      date: targetRequest.date,
      totalCost: targetRequest.totalCost,
      currency: targetRequest.currency,
      items: sanitizedSnapshotItems,
      requestedById: targetRequest.requestedById,
      assignedToIds: targetRequest.assignedToIds,
      approvals: targetRequest.approvals,
      reviewedById: targetRequest.reviewedById || null,
      reviewedByName: targetRequest.reviewedByName || null,
      reviewedAt: targetRequest.reviewedAt || null,
      vendorId: poStandardDetails.vendorId || targetRequest.vendorId || undefined,
      vendorName: poStandardDetails.vendorName || targetRequest.vendorName || undefined,
      vendorAddress: poStandardDetails.vendorAddress || targetRequest.vendorAddress || null,
      vendorContactPerson: poStandardDetails.vendorContactPerson || targetRequest.vendorContactPerson || null,
      vendorPhone: poStandardDetails.vendorPhone || targetRequest.vendorPhone || null,
      vendorEmail: poStandardDetails.vendorEmail || targetRequest.vendorEmail || null,
      vendorCode: poStandardDetails.vendorCode || targetRequest.vendorCode || null,
      shipToName: poStandardDetails.shipToName || targetRequest.shipToName || null,
      shipToAddress: poStandardDetails.shipToAddress || targetRequest.shipToAddress || null,
      quoteRefNumber: poStandardDetails.quoteRefNumber || targetRequest.quoteRefNumber || null,
      validityPeriod: poStandardDetails.validityPeriod || targetRequest.validityPeriod || null,
      termsAndConditions: poStandardDetails.termsAndConditions || targetRequest.termsAndConditions || null,
      poDisplayMode: poStandardDetails.displayMode || targetRequest.poDisplayMode || 'supplier_and_terms',
    };

    const newRecord: GeneratedDocumentRecord<RequestItem> = {
      id: recordId,
      type: 'Requisition',
      date: (!extra?.forceNew && activeHistoryRecord?.date) ? activeHistoryRecord.date : new Date().toISOString(),
      generatedById: loggedInUser?.id || null,
      generatedByName: loggedInUser?.name || 'Staff',
      documentNumber: activePoNumber.trim() || targetRequest.purchaseOrderNumber || `REQ-${targetRequest.id.substring(0, 8).toUpperCase()}`,
      items: sanitizedSnapshotItems,
      action: actionType,
      pdfUrl: extra?.pdfUrl || activeHistoryRecord?.pdfUrl || null,
      pdfPath: extra?.pdfPath || activeHistoryRecord?.pdfPath || null,
      displayCurrency: selectedPrintCurrency || targetRequest.currency || currency || 'NGN',
      conversionRate: printConversion.rate,
      splitPercentage: (splitPercentage && splitPercentage > 0 && splitPercentage !== 100) ? splitPercentage : null,
      totalItemsInJob: (targetRequest.items || []).length,
      headerStyle: printHeaderStyle,
      requestSnapshot: reqSnapshot,
      hidePrices: isRequestMode,
      isVendorMode: isVendorMode,
      initiatorName: initiatorName || loggedInUser?.name || null,
      initiatorEmail: initiatorEmail || loggedInUser?.email || null,
      mergedAttachments: hasMerge
        ? {
            paymentMade: Boolean(requestMergeOptions.paymentMade),
            supplierReceipt: Boolean(requestMergeOptions.supplierReceipt),
          }
        : null,
      requesterSignatory: requesterSignatory || null,
      requesterSignatoryTitle: requesterSignatoryTitle || null,
      requesterSignerName: requesterSignerName || null,
      requesterSignatureUrl: requesterSignatureUrl || null,
      reviewerSignatory: reviewerSignatory || null,
      reviewerSignatoryTitle: reviewerSignatoryTitle || null,
      reviewerSignerName: reviewerSignerName || null,
      reviewerSignatureUrl: reviewerSignatureUrl || null,
      authorizerSignatory: authorizerSignatory || null,
      authorizerSignatoryTitle: authorizerSignatoryTitle || null,
      authorizerSignerName: authorizerSignerName || null,
      authorizerSignatureUrl: authorizerSignatureUrl || null,
      receivedBySignatory: receivedBySignatory || null,
      receivedBySignatoryTitle: receivedBySignatoryTitle || null,
      receivedBySignerName: receivedBySignerName || null,
      receivedBySignatureUrl: receivedBySignatureUrl || null,
      poShipToName: poStandardDetails.shipToName || null,
      poShipToAddress: poStandardDetails.shipToAddress || null,
      poQuoteRef: poStandardDetails.quoteRefNumber || null,
      poValidity: poStandardDetails.validityPeriod || null,
      poTermsAndConditions: poStandardDetails.termsAndConditions || null,
      poDisplayMode: poStandardDetails.displayMode || 'supplier_and_terms',
    };

    const existingHistory = targetRequest.generatedHistory || [];
    const updatedHistory: GeneratedDocumentRecord<RequestItem>[] = existingHistory.some(h => h.id === recordId)
      ? existingHistory.map(h => h.id === recordId ? newRecord : h)
      : [...existingHistory, newRecord];

    try {
      const safeData = sanitizeFirestoreData({
        generatedHistory: updatedHistory,
      });
      await updateDoc(doc(db, 'requests', targetRequest.id), safeData);
      const updatedReq = { ...targetRequest, generatedHistory: updatedHistory };
      syncUpdatedRequestLocal(updatedReq);
      setRequisitionToPrint(updatedReq);
      if (requestToPreview && requestToPreview.id === targetRequest.id) {
        setRequestToPreview(updatedReq);
      }
      setSessionHistoryId(recordId);
      setActiveHistoryRecord(newRecord);
      return newRecord;
    } catch (err: any) {
      console.error("Error saving requisition to generated history:", err);
      return null;
    }
  };

  const buildMergedRequestPdfIfSelected = async (): Promise<{ blob: Blob; attachedCount: number; skippedNames: string[] } | null> => {
    if (!printRef.current || !requisitionToPrint || !loggedInUser?.businessId) return null;
    const liveReq = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    const entries = getOrderedRequestMergeEntries(liveReq, requestMergeOptions);
    if (entries.length === 0) return null;

    const pdf = await renderElementToSmartJsPdf(printRef.current, { margin: 10, scale: 2 });
    const basePdfBuffer = pdf.output('arraybuffer');

    const attachments = entries.map(entry => ({
      url: entry.docRef.url,
      path: entry.docRef.path,
      name: entry.docRef.name || entry.docRef.path.split('/').pop() || entry.category,
      mimeType: inferDocumentMimeType(entry.docRef.name || entry.docRef.path, (entry.docRef as any).mimeType || (entry.docRef as any).type),
      category: entry.category,
    }));

    return mergePdfWithAttachments({
      basePdfBuffer,
      attachments,
      businessId: loggedInUser.businessId,
    });
  };

  const handleUpdateHistoryRecord = async () => {
    if (!requisitionToPrint || !activeHistoryRecord) return;
    setIsSavingHistory(true);
    try {
      const hasMerge = Boolean(requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt);
      let pdfUrl: string | undefined;
      let pdfPath: string | undefined;

      if (hasMerge && printRef.current && loggedInUser?.businessId) {
        const merged = await buildMergedRequestPdfIfSelected();
        if (merged && merged.attachedCount > 0) {
          const safeDocNum = (activePoNumber.trim() || requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0, 7)).replace(/[^a-zA-Z0-9_-]/g, '_');
          const fileName = `Requisition-${safeDocNum}-Merged-${Date.now()}.pdf`;
          const filePath = `generated_documents/${fileName}`;
          await uploadFile(
            loggedInUser.businessId,
            'generated_documents',
            new File([merged.blob], fileName, { type: 'application/pdf' }),
            () => {}
          );
          pdfUrl = await getPublicUrl(loggedInUser.businessId, filePath);
          pdfPath = filePath;
        }
      }

      const updated = await saveGeneratedRequestToHistory('Saved', { forceNew: false, pdfUrl, pdfPath });
      if (updated) {
        toast({
          title: hasMerge && pdfUrl ? "Saved Print Preview Updated (with Merged PDF)" : "Saved Print Preview Updated",
          description: `${updated.documentNumber || updated.id} has been updated in Generated History.`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Update Failed",
        description: err.message || "Could not update saved print preview.",
        variant: "destructive",
      });
    } finally {
      setIsSavingHistory(false);
    }
  };

  const handleSaveToHistoryOnly = async (forceNew = false) => {
    setIsSavingHistory(true);
    try {
      const hasMerge = Boolean(requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt);
      let pdfUrl: string | undefined;
      let pdfPath: string | undefined;

      if (hasMerge && printRef.current && requisitionToPrint && loggedInUser?.businessId) {
        const merged = await buildMergedRequestPdfIfSelected();
        if (merged && merged.attachedCount > 0) {
          const safeDocNum = (activePoNumber.trim() || requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0, 7)).replace(/[^a-zA-Z0-9_-]/g, '_');
          const fileName = `Requisition-${safeDocNum}-Merged-${Date.now()}.pdf`;
          const filePath = `generated_documents/${fileName}`;
          await uploadFile(
            loggedInUser.businessId,
            'generated_documents',
            new File([merged.blob], fileName, { type: 'application/pdf' }),
            () => {}
          );
          pdfUrl = await getPublicUrl(loggedInUser.businessId, filePath);
          pdfPath = filePath;
        }
      }

      const saved = await saveGeneratedRequestToHistory('Saved', { forceNew, pdfUrl, pdfPath });
      if (saved) {
        toast({
          title: hasMerge && pdfUrl ? "Saved Merged Packet to History" : "Saved to Generated History",
          description: hasMerge && pdfUrl
            ? "Requisition snapshot and merged PDF packet have been recorded in Generated History."
            : "Requisition snapshot has been recorded in Generated History.",
        });
      }
    } finally {
      setIsSavingHistory(false);
    }
  };

  const handleReopenGeneratedRequestHistory = (record: GeneratedDocumentRecord<RequestItem>, req: Request) => {
    setActiveHistoryRecord(record);
    setSessionHistoryId(record.id);
    setSelectedPrintCurrency(record.displayCurrency || req.currency || currency || 'NGN');
    setSplitPercentage(record.splitPercentage && record.splitPercentage > 0 ? record.splitPercentage : 100);
    setIsRequestMode(Boolean(record.hidePrices));
    setIsVendorMode(Boolean(record.isVendorMode));
    setIsCompanionOpen(false);
    setInitiatorName(record.initiatorName || record.generatedByName || loggedInUser?.name || '');
    setInitiatorEmail(record.initiatorEmail || users.find(u => u.name === (record.initiatorName || record.generatedByName))?.email || loggedInUser?.email || '');
    setRequestMergeOptions({
      paymentMade: Boolean(record.mergedAttachments?.paymentMade),
      supplierReceipt: Boolean(record.mergedAttachments?.supplierReceipt),
    });
    setActivePoNumber(record.documentNumber || record.requestSnapshot?.purchaseOrderNumber || req.purchaseOrderNumber || '');

    // Restore Signatories from snapshot (defaulting Requester to Requesting For user if absent)
    const fallbackReqUser = users.find(u => u.id === (record.requestSnapshot?.requestedById || req.requestedById)) || (req.createdBy ? users.find(u => u.id === req.createdBy) : null);
    const resolvedReqSig = record.requesterSignatory || fallbackReqUser?.name || '';
    setRequesterSignatory(resolvedReqSig);
    setRequesterSignatoryTitle(record.requesterSignatoryTitle || fallbackReqUser?.portfolio || fallbackReqUser?.department || (resolvedReqSig ? 'Requester' : ''));
    setRequesterSignerName(record.requesterSignerName || resolvedReqSig);
    setRequesterSignatureUrl(record.requesterSignatureUrl || fallbackReqUser?.signatureUrl || '');

    setReviewerSignatory(record.reviewerSignatory || '');
    setReviewerSignatoryTitle(record.reviewerSignatoryTitle || '');
    setReviewerSignerName(record.reviewerSignerName || record.reviewerSignatory || '');
    setReviewerSignatureUrl(record.reviewerSignatureUrl || '');

    setPoStandardDetails(buildPoDetailsFromHistory(record, req, suppliers, businessProfile?.defaultPoTerms));

    setAuthorizerSignatory(record.authorizerSignatory || record.authorizedSignatory || '');
    setAuthorizerSignatoryTitle(record.authorizerSignatoryTitle || record.authorizedSignatoryTitle || '');
    setAuthorizerSignerName(record.authorizerSignerName || record.signerName || record.authorizerSignatory || record.authorizedSignatory || '');
    setAuthorizerSignatureUrl(record.authorizerSignatureUrl || record.signerSignatureUrl || '');

    setReceivedBySignatory(record.receivedBySignatory || '');
    setReceivedBySignatoryTitle(record.receivedBySignatoryTitle || '');
    setReceivedBySignerName(record.receivedBySignerName || record.receivedBySignatory || '');
    setReceivedBySignatureUrl(record.receivedBySignatureUrl || '');

    // Restore Header Style faithfully from snapshot
    if (record.headerStyle) {
      setPrintHeaderStyle(record.headerStyle);
    } else {
      setPrintHeaderStyle(businessProfile?.headerStyle || (businessProfile?.headerBannerUrl ? 'banner' : 'standard'));
    }

    // Reconstruct the exact historical requisition snapshot
    const snap = record.requestSnapshot || {};
    const snapshotItems: RequestItem[] = (record.items && record.items.length > 0)
      ? record.items
      : (snap.items || req.items || []);
    const snapshotTotalCost = snap.totalCost !== undefined 
      ? snap.totalCost 
      : snapshotItems.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

    const historicalReq: Request = {
      ...req,
      ...snap,
      items: snapshotItems,
      totalCost: snapshotTotalCost,
      purchaseOrderNumber: record.documentNumber || snap.purchaseOrderNumber || req.purchaseOrderNumber,
    };

    setRequisitionToPrint(historicalReq);
    setIsPreviewDialogOpen(false);
    setIsPrintDialogOpen(true);
  };

  const handleDeleteGeneratedRequestHistory = async (recordId: string, reqId: string) => {
    const targetReq = requests.find(r => r.id === reqId) || requestToPreview;
    if (!targetReq) return;
    try {
      const updatedHistory = (targetReq.generatedHistory || []).filter(h => h.id !== recordId);
      await updateDoc(doc(db, 'requests', targetReq.id), {
        generatedHistory: updatedHistory,
      });
      const updatedReq = { ...targetReq, generatedHistory: updatedHistory };
      if (requestToPreview && requestToPreview.id === targetReq.id) {
        setRequestToPreview(updatedReq);
      }
      if (requisitionToPrint && requisitionToPrint.id === targetReq.id) {
        setRequisitionToPrint(updatedReq);
      }
      toast({
        title: "History Entry Deleted",
        description: "Document snapshot was removed from Generated History.",
      });
    } catch (err: any) {
      toast({
        title: "Delete Failed",
        description: err.message,
        variant: "destructive",
      });
    }
  };

  const handlePrintDocument = async () => {
    if (!printRef.current || !requisitionToPrint) return;
    const docTitle = `Requisition-${activePoNumber.trim() || requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0, 7)}`;
    const hasMerge = Boolean(requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt);

    if (!hasMerge) {
      printHtmlElement(printRef.current, docTitle);
      return;
    }

    const liveReq = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
    const entries = getOrderedRequestMergeEntries(liveReq, requestMergeOptions);
    if (entries.length === 0) {
      toast({
        title: "No Uploaded Documents Selected",
        description: "Upload Payment Made to Supplier or Receipt / Invoice from Supplier first, or print without merging.",
      });
      printHtmlElement(printRef.current, docTitle);
      return;
    }

    setIsPreparingMergePrint(true);
    try {
      const merged = await buildMergedRequestPdfIfSelected();
      if (merged) {
        if (merged.skippedNames.length > 0) {
          toast({
            title: "Some attachments could not be merged",
            description: `${merged.attachedCount} file(s) attached; ${merged.skippedNames.length} skipped (${merged.skippedNames.join(', ')}).`,
          });
        }
        printPdfBlob(merged.blob, docTitle);
      } else {
        printHtmlElement(printRef.current, docTitle);
      }
    } catch (err: any) {
      console.error("Merged print error:", err);
      toast({
        title: "Merged Print Failed",
        description: err.message || "Falling back to standard print.",
        variant: "destructive",
      });
      printHtmlElement(printRef.current, docTitle);
    } finally {
      setIsPreparingMergePrint(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (!printRef.current || !requisitionToPrint || !loggedInUser?.businessId) return;

    setIsGeneratingPdf(true);
    try {
      const hasMerge = Boolean(requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt);
      let pdfBlob: Blob;
      let attachedCount = 0;

      if (hasMerge) {
        const merged = await buildMergedRequestPdfIfSelected();
        if (merged && merged.attachedCount > 0) {
          pdfBlob = merged.blob;
          attachedCount = merged.attachedCount;
          if (merged.skippedNames.length > 0) {
            toast({
              title: "Partial Document Merge",
              description: `${merged.attachedCount} attachment(s) merged; ${merged.skippedNames.length} skipped (${merged.skippedNames.join(', ')}).`,
            });
          }
        } else {
          const pdf = await renderElementToSmartJsPdf(printRef.current, { margin: 10, scale: 2 });
          pdfBlob = pdf.output('blob');
        }
      } else {
        const pdf = await renderElementToSmartJsPdf(printRef.current, { margin: 10, scale: 2 });
        pdfBlob = pdf.output('blob');
      }

      const fileName = attachedCount > 0
        ? `request-${requisitionToPrint.id.substring(0, 7)}-Merged-${Date.now()}.pdf`
        : `request-${requisitionToPrint.id.substring(0, 7)}.pdf`;
      const filePath = `generated_documents/${fileName}`;

      await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});

      const url = await getPublicUrl(loggedInUser.businessId, filePath);

      await saveGeneratedRequestToHistory('PDF', { pdfUrl: url, pdfPath: filePath });

      sessionStorage.setItem('pdfUrl', url);
      sessionStorage.setItem('returnPath', pathname);
      router.push('/pdf-viewer');
    } catch (error: any) {
      console.error("PDF Generation/Upload Error: ", error);
      toast({
        title: "Error Processing PDF",
        description: `An unexpected error occurred: ${error.message}`,
        variant: "destructive"
      });
    } finally {
      setIsGeneratingPdf(false);
      setIsPrintDialogOpen(false);
    }
  };

  const handleGenerateExcel = async () => {
    if (!printRef.current || !requisitionToPrint) return;
    
    setIsGeneratingExcel(true);
    try {
        const content = printRef.current.innerHTML;
        const excelHeader = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
            <head>
                <meta charset="utf-8">
                <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Sheet1</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
                <style>
                    table { border-collapse: collapse; width: 100%; }
                    th, td { border: 1px solid black; padding: 5px; }
                    .no-border { border: none; }
                </style>
            </head>
            <body>${content}</body>
            </html>
        `;
        const blob = new Blob([excelHeader], { type: 'application/vnd.ms-excel' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Requisition-${requisitionToPrint.purchaseOrderNumber || requisitionToPrint.id.substring(0,7)}.xls`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        await saveGeneratedRequestToHistory('Excel');
        toast({ title: "Excel Downloaded & Saved to History", description: "Your requisition has been exported to Excel and saved to Generated History." });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
    } finally {
        setIsGeneratingExcel(false);
    }
  };

  const handleExportTemplate = async () => {
    if (!loggedInUser?.businessId) return;
    const headers = ["Item Name", "Quantity", "Unit Price", "Total Price"];
    const csv = Papa.unparse([headers]);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const fileName = "requisition_items_template.csv";
    const filePath = `generated_documents/${fileName}`;

    try {
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
        const url = await getPublicUrl(loggedInUser.businessId, filePath);
        sessionStorage.setItem('pdfUrl', url);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Template Generation Failed", description: error.message, variant: "destructive" });
    }
  };

  const handleImportItems = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !editingRequisition) return;

    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
            try {
                const newItems = results.data.map((row: any, index: number) => {
                    const name = row["Item Name"];
                    const quantity = parseInt(row["Quantity"], 10);
                    const unitPrice = parseFloat(row["Unit Price"]);
                    const totalPrice = parseFloat(row["Total Price"]);

                    if (!name || isNaN(quantity)) {
                        throw new Error(`Row ${index + 2}: 'Item Name' and 'Quantity' are required.`);
                    }

                    let finalPrice = 0;
                    if (!isNaN(unitPrice)) {
                        finalPrice = unitPrice;
                    } else if (!isNaN(totalPrice) && quantity > 0) {
                        finalPrice = parseFloat((totalPrice / quantity).toFixed(2));
                    } else {
                        throw new Error(`Row ${index + 2}: You must provide either 'Unit Price' or 'Total Price'.`);
                    }

                    return {
                        id: uid(),
                        name,
                        quantity,
                        price: finalPrice,
                        inventoryItemId: null,
                    };
                });

                const combinedItems = [...(editingRequisition.items || []), ...newItems];
                setEditingRequisition(prev => ({ ...prev, items: combinedItems }));
                toast({ title: "Import Successful", description: `${newItems.length} items have been added.` });
                setIsItemDialogOpen(false);

            } catch (error: any) {
                  console.error("Application error:", error);
                toast({ title: "Import Error", description: error.message, variant: "destructive" });
            }
        },
        error: (error: any) => {
            toast({ title: "Import Error", description: error.message, variant: "destructive" });
        }
    });

    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };
  
  const getEditingRequisitionNetTotal = (req: Partial<Request> | null): number => {
    if (!req) return 0;
    const gross = calculateRequisitionGrossSubtotal(req);
    const discountAmt = req.discount || (req.discountPercentage ? (gross * req.discountPercentage) / 100 : 0);
    const net = Math.max(0, gross - discountAmt);
    return net > 0 ? net : (req.totalCost || 0);
  };

  const handleRequestPaymentStatusChange = (newStatus: PaymentStatus) => {
    if (!editingRequisition) return;
    const netTotal = getEditingRequisitionNetTotal(editingRequisition);
    const defaultMethod = paymentTypes[0]?.name || 'Cash';

    if (newStatus === 'Fully Paid') {
      const fullPayment: Payment = {
        id: uid(),
        date: editingRequisition.date || new Date().toISOString(),
        amount: netTotal,
        method: defaultMethod,
      };
      setEditingRequisition(prev => ({
        ...prev!,
        paymentStatus: 'Fully Paid',
        payments: [fullPayment],
      }));
    } else if (newStatus === 'Partially Paid') {
      const existingPayments = editingRequisition.payments || [];
      const existingTotal = existingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      
      if (existingPayments.length === 0 || existingTotal === 0 || (netTotal > 0 && existingTotal >= netTotal)) {
        const partialPayment: Payment = {
          id: uid(),
          date: editingRequisition.date || new Date().toISOString(),
          amount: 0,
          method: defaultMethod,
        };
        setEditingRequisition(prev => ({
          ...prev!,
          paymentStatus: 'Partially Paid',
          payments: [partialPayment],
        }));
      } else {
        setEditingRequisition(prev => ({
          ...prev!,
          paymentStatus: 'Partially Paid',
        }));
      }
    } else {
      // Unpaid
      setEditingRequisition(prev => ({
        ...prev!,
        paymentStatus: 'Unpaid',
        payments: [],
      }));
    }
  };

  const handleAddPayment = () => {
    if (!editingRequisition) return;
    const netTotal = getEditingRequisitionNetTotal(editingRequisition);
    const defaultMethod = paymentTypes[0]?.name || 'Cash';
    const newPayment: Payment = {
      id: uid(),
      date: editingRequisition.date || new Date().toISOString(),
      amount: 0,
      method: defaultMethod,
    };
    const newPayments = [...(editingRequisition.payments || []), newPayment];
    const sum = newPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    let derivedStatus: PaymentStatus = editingRequisition.paymentStatus || 'Partially Paid';
    if (netTotal > 0 && sum >= netTotal) {
      derivedStatus = 'Fully Paid';
    } else {
      derivedStatus = 'Partially Paid';
    }
    setEditingRequisition(prev => ({ ...prev!, paymentStatus: derivedStatus, payments: newPayments }));
  };

  const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
    if (!editingRequisition) return;
    const updatedPayments = (editingRequisition.payments || []).map(p => {
      if (p.id === paymentId) {
        return { ...p, [field]: value };
      }
      return p;
    });
    const netTotal = getEditingRequisitionNetTotal(editingRequisition);
    const totalPaid = updatedPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    let derivedStatus: PaymentStatus = editingRequisition.paymentStatus || 'Unpaid';
    if (netTotal > 0 && totalPaid >= netTotal) {
      derivedStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
      derivedStatus = 'Partially Paid';
    } else if (updatedPayments.length > 0) {
      derivedStatus = 'Partially Paid';
    } else {
      derivedStatus = 'Unpaid';
    }
    setEditingRequisition(prev => ({ ...prev!, paymentStatus: derivedStatus, payments: updatedPayments }));
  };

  const handleRemovePayment = (paymentId: string) => {
    if (!editingRequisition) return;
    const updatedPayments = (editingRequisition.payments || []).filter(p => p.id !== paymentId);
    const netTotal = getEditingRequisitionNetTotal(editingRequisition);
    const totalPaid = updatedPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    let derivedStatus: PaymentStatus = 'Unpaid';
    if (netTotal > 0 && totalPaid >= netTotal) {
      derivedStatus = 'Fully Paid';
    } else if (totalPaid > 0) {
      derivedStatus = 'Partially Paid';
    } else if (updatedPayments.length > 0) {
      derivedStatus = 'Partially Paid';
    } else {
      derivedStatus = 'Unpaid';
    }
    setEditingRequisition(prev => ({ ...prev!, paymentStatus: derivedStatus, payments: updatedPayments }));
  };

  const handleGenerateRequisitionReport = async () => {
    if (!canViewFinancials) {
      toast({ title: "Access Restricted", description: "You do not have permission to generate reports.", variant: "destructive" });
      return;
    }
    if (!loggedInUser?.businessId) {
      toast({ title: "Error", description: "Business not identified.", variant: "destructive" });
      return;
    }

    setIsGeneratingReport(true);
    try {
      const baseList = selectedRequisitions.length > 0
        ? selectedRequisitions
        : requests.filter(req => !req.excludeFromRequisitions);

      const activeRequisitions = [...baseList].sort((a, b) => {
        const timeA = a.date ? new Date(a.date).getTime() : 0;
        const timeB = b.date ? new Date(b.date).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.purchaseOrderNumber || "").localeCompare(a.purchaseOrderNumber || "");
      });

      if (activeRequisitions.length === 0) {
        toast({ title: "No Records", description: "There are no requisitions to export.", variant: "destructive" });
        return;
      }

      // Pre-resolve URLs with a cache to avoid duplicate network calls
      const urlCache = new Map<string, string>();
      const resolveUrl = async (pathOrUrl: string | null | undefined): Promise<string> => {
        if (!pathOrUrl) return "";
        if (
          pathOrUrl.startsWith("http://") ||
          pathOrUrl.startsWith("https://") ||
          pathOrUrl.startsWith("data:") ||
          pathOrUrl.startsWith("blob:")
        ) {
          return pathOrUrl;
        }
        if (urlCache.has(pathOrUrl)) {
          return urlCache.get(pathOrUrl)!;
        }
        try {
          const resolved = await getPublicUrl(loggedInUser.businessId, pathOrUrl);
          urlCache.set(pathOrUrl, resolved);
          return resolved;
        } catch {
          urlCache.set(pathOrUrl, pathOrUrl);
          return pathOrUrl;
        }
      };

      // Collect and resolve URLs for each requisition
      const rows = await Promise.all(
        activeRequisitions.map(async (req, index) => {
          const isNonCurrentAsset =
            req.requestAssociation === 'NON_CURRENT_ASSET' ||
            req.expenditureType === 'CAPEX' ||
            req.expenseCategoryId === 'MANUAL_ASSET' ||
            req.expenseCategoryName?.toLowerCase().includes('non-current asset');
          const isFromStock =
            !isNonCurrentAsset && (
              req.requestAssociation === 'FROM_STOCK' ||
              req.jobOrderId === 'FROM_STOCK' ||
              Boolean(req.isStockRequisition)
            );
          const isForStock =
            !isNonCurrentAsset && !isFromStock && (
              req.requestAssociation === 'FOR_STOCK' ||
              req.jobOrderId === 'FOR_STOCK' ||
              Boolean(req.isPurchaseForStock)
            );
          
          let associationLabel = "General Expenses";
          if (isNonCurrentAsset) associationLabel = "Non-Current Asset (CAPEX)";
          else if (isFromStock) associationLabel = "From Stock (Store Issue)";
          else if (isForStock) associationLabel = "For Stock (Restocking)";

          let jobOrderRef = "—";
          if (
            !isNonCurrentAsset &&
            !isForStock &&
            req.jobOrderId &&
            req.jobOrderId !== 'FROM_STOCK' &&
            req.jobOrderId !== 'FOR_STOCK' &&
            req.jobOrderId !== 'NON_CURRENT_ASSET' &&
            req.jobOrderId !== 'GENERAL_EXPENSE'
          ) {
            const jo = jobOrders.find(j => j.id === req.jobOrderId);
            jobOrderRef = jo ? `#${jo.jobOrderNumber} (${jo.customerName || ''})` : req.jobOrderId;
          }

          const reqCurrency = req.currency || currency || 'NGN';
          const totalCost = Number(req.totalCost) || 0;
          const discountVal = Number(req.discount) || 0;
          const grossAmount = totalCost + discountVal;

          const paymentsList = req.payments || [];
          const paymentsSum = paymentsList.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
          const totalPaid = paymentsSum > 0
            ? paymentsSum
            : typeof (req as any).amountPaid === 'number' && (req as any).amountPaid > 0
            ? (req as any).amountPaid
            : req.paymentStatus === 'Fully Paid'
            ? totalCost
            : 0;
          const balanceDue = isFromStock ? 0 : Math.max(0, totalCost - totalPaid);

          // Format detailed items
          const itemsSummary = (req.items || []).map((it, idx) => {
            return `${idx + 1}. ${it.name} (Qty: ${it.quantity || 1} @ ${reqCurrency} ${(it.price || 0).toLocaleString()})`;
          }).join(" | ");

          // Format payment history
          const paymentDetails = paymentsList.length > 0
            ? paymentsList.map(p => {
                const dStr = p.date ? (() => { try { return format(new Date(p.date), 'yyyy-MM-dd'); } catch { return p.date; } })() : '-';
                return `${dStr}: ${reqCurrency} ${(Number(p.amount) || 0).toLocaleString()} via ${p.method || 'Cash'}`;
              }).join(" | ")
            : (totalPaid > 0 ? `${reqCurrency} ${totalPaid.toLocaleString()} (Direct/Full)` : "No payments recorded");

          // Requested by & Approved by
          const requester = req.requesterName || users.find(u => u.id === req.requestedById)?.name || req.requestedById || "—";
          const approvalsStr = (req.approvals && req.approvals.length > 0)
            ? req.approvals.map(a => `${a.userName} (${(() => { try { return format(new Date(a.date), 'yyyy-MM-dd'); } catch { return a.date; } })()})`).join(" | ")
            : (req.approvedById ? (users.find(u => u.id === req.approvedById)?.name || req.approvedById) : "Pending Approval");

          // Stock movement info
          let stockMovement = "Operational Expense";
          if (isFromStock) stockMovement = "Store Issue (Stock Deducted)";
          else if (isForStock) stockMovement = "Restock Purchase (Added to Store)";
          else if (isNonCurrentAsset) stockMovement = "Capitalized Fixed Asset";

          // Generated Document History (URLs/links to generated document records)
          const historyRecords = req.generatedHistory || [];
          const historyLinks = await Promise.all(historyRecords.map(async (h) => {
            const url = await resolveUrl(h.pdfUrl || h.pdfPath);
            const dateStr = h.date ? (() => { try { return format(new Date(h.date), 'yyyy-MM-dd'); } catch { return h.date; } })() : '';
            return url ? `${url} (${h.action || 'Saved'} ${dateStr})` : (h.pdfPath || `${h.type} ${dateStr}`);
          }));
          const generatedHistoryColumn = historyLinks.filter(Boolean).join(" | ");

          // Attached Files (URLs/links to receipts, invoices, supporting documents)
          const docRefs = (req.requestDocuments || []) as (DocumentReference | string)[];
          const attachedLinks = await Promise.all(docRefs.map(async (d) => {
            const pathOrUrl = typeof d === 'string' ? d : (d.url || d.path);
            return await resolveUrl(pathOrUrl);
          }));
          if (req.invoicePath) {
            const invUrl = await resolveUrl(req.invoicePath);
            if (invUrl && !attachedLinks.includes(invUrl)) attachedLinks.push(invUrl);
          }
          const attachedFilesColumn = attachedLinks.filter(Boolean).join(" | ");

          return {
            "S/N": index + 1,
            "Requisition / PO No.": req.purchaseOrderNumber || `REQ-${req.id.substring(0, 8).toUpperCase()}`,
            "Date": req.date ? (() => { try { return format(new Date(req.date), 'yyyy-MM-dd'); } catch { return req.date; } })() : "—",
            "Association": associationLabel,
            "Job Order Association": jobOrderRef,
            "Category / Department": req.expenseCategoryName || "Operations",
            "Vendor / Supplier": req.vendorName || "—",
            "Description": req.description || "—",
            "Items Summary": itemsSummary || "—",
            "Currency": reqCurrency,
            "Gross Amount": grossAmount.toFixed(2),
            "Discount": discountVal.toFixed(2),
            "Net Total Cost": totalCost.toFixed(2),
            "Total Paid": totalPaid.toFixed(2),
            "Balance Due": balanceDue.toFixed(2),
            "Payment Status": isFromStock ? "Store Issue" : (req.paymentStatus || "Unpaid"),
            "Payment History": paymentDetails,
            "Approval Status": req.status || "Pending",
            "Requested By": requester,
            "Approved By": approvalsStr,
            "Stock / Asset Movement": stockMovement,
            "Generated Document History": generatedHistoryColumn || "—",
            "Attached File": attachedFilesColumn || "—",
          };
        })
      );

      const csvString = Papa.unparse(rows);
      const blob = new Blob(["\uFEFF" + csvString], { type: "text/csv;charset=utf-8;" });
      const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
      const fileName = `Requisition_Operations_Report_${nowFormatted}.csv`;
      const filePath = `generated_documents/${fileName}`;

      await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
      const publicUrl = await getPublicUrl(loggedInUser.businessId, filePath);

      sessionStorage.setItem('pdfUrl', publicUrl);
      sessionStorage.setItem('returnPath', pathname);
      router.push('/pdf-viewer');
    } catch (err: any) {
      console.error("Error generating requisition report:", err);
      toast({
        title: "Report Generation Failed",
        description: err.message || "An error occurred while generating the CSV report.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const activeDossierRequisitions = useMemo(() => {
    const baseList = selectedRequisitions.length > 0
      ? selectedRequisitions
      : requests.filter(req => !req.excludeFromRequisitions);

    return baseList
      .map(req => {
        if (editingRequisition && editingRequisition.id === req.id) {
          return {
            ...req,
            ...editingRequisition,
            requestDocuments: editingRequisition.requestDocuments || req.requestDocuments || [],
          };
        }
        return req;
      })
      .sort((a, b) => {
        const timeA = a.date ? new Date(a.date).getTime() : 0;
        const timeB = b.date ? new Date(b.date).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (b.purchaseOrderNumber || "").localeCompare(a.purchaseOrderNumber || "");
      });
  }, [requests, editingRequisition, selectedRequisitions]);

  const dossierTotals = useMemo(() => {
    let gross = 0;
    let discount = 0;
    let net = 0;
    let paid = 0;
    let balance = 0;

    activeDossierRequisitions.forEach(req => {
      const totalCost = Number(req.totalCost) || 0;
      const discountVal = Number(req.discount) || 0;
      const grossAmount = totalCost + discountVal;
      const pSum = (req.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      const totalPaid = pSum > 0 ? pSum : req.paymentStatus === 'Fully Paid' ? totalCost : 0;
      const balDue = Math.max(0, totalCost - totalPaid);
      const reqCurr = req.currency || currency || 'NGN';
      const rate = req.exchangeRate;

      const convGross = convertToBaseCurrency(grossAmount, reqCurr, currency, exchangeRates, rate);
      const convDiscount = convertToBaseCurrency(discountVal, reqCurr, currency, exchangeRates, rate);
      const convNet = convertToBaseCurrency(totalCost, reqCurr, currency, exchangeRates, rate);
      const convPaid = convertToBaseCurrency(totalPaid, reqCurr, currency, exchangeRates, rate);
      const convBalance = convertToBaseCurrency(balDue, reqCurr, currency, exchangeRates, rate);

      gross += convGross.baseAmount;
      discount += convDiscount.baseAmount;
      net += convNet.baseAmount;
      paid += convPaid.baseAmount;
      balance += convBalance.baseAmount;
    });

    return { gross, discount, net, paid, balance };
  }, [activeDossierRequisitions, currency, exchangeRates]);

  const handleUploadAndOpenViewer = async () => {
    if (!dossierResult || !loggedInUser?.businessId) return;
    try {
      setIsUploadingToCloud(true);
      const filePath = `generated_documents/${dossierResult.pdfFileName}`;
      await uploadFile(loggedInUser.businessId, 'generated_documents', new File([dossierResult.pdfBlob], dossierResult.pdfFileName, { type: 'application/pdf' }), () => {});
      const publicUrl = await getPublicUrl(loggedInUser.businessId, filePath);
      sessionStorage.setItem('pdfUrl', publicUrl);
      sessionStorage.setItem('returnPath', pathname);
      router.push('/pdf-viewer');
    } catch (err: any) {
      console.error("Cloud upload error:", err);
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsUploadingToCloud(false);
    }
  };

  const handleGenerateMasterPdfDossier = async (formatPreference: 'pdf' | 'zip' | 'cloud' = 'pdf') => {
    if (!canViewFinancials) {
      toast({ title: "Access Restricted", description: "You do not have permission to generate reports.", variant: "destructive" });
      return;
    }
    if (!loggedInUser?.businessId) {
      toast({ title: "Error", description: "Business not identified.", variant: "destructive" });
      return;
    }

    if (activeDossierRequisitions.length === 0) {
      toast({ title: "No Records", description: "There are no active requisitions to compile.", variant: "destructive" });
      return;
    }

    setIsGeneratingDossier(true);
    setDossierResult(null);
    cancelDossierRef.current = false;
    setDossierProgress({
      current: 0,
      total: activeDossierRequisitions.length,
      stepText: "Initializing audit dossier...",
      percent: 2,
    });

    // Helper to slice an HTML element into a multi-page jsPDF buffer with aggressive compression
    const sliceHtmlToJsPdfBuffer = async (element: HTMLElement): Promise<ArrayBuffer> => {
      const tempPdf = await renderElementToSmartJsPdf(element, { 
        margin: 10, 
        scale: 1.5, 
        imageType: 'JPEG', 
        imageQuality: 0.82 
      });
      return tempPdf.output('arraybuffer');
    };

    // Helper to embed an image into a PDFDocument page with downscaling & compression
    const embedImageIntoPdfDoc = async (doc: PDFDocument, buffer: ArrayBuffer) => {
      let embeddedImg: any = null;
      try {
        embeddedImg = await doc.embedJpg(buffer);
      } catch {
        try {
          const compressed = await compressImageToJpeg(buffer, 1600, 0.8);
          if (compressed) {
            embeddedImg = await doc.embedJpg(compressed.buffer);
          } else {
            embeddedImg = await doc.embedPng(buffer);
          }
        } catch {
          try {
            embeddedImg = await doc.embedPng(buffer);
          } catch (e) {
            console.warn("Could not decode image fallback:", e);
          }
        }
      }

      if (embeddedImg) {
        const a4Width = 595.28;
        const a4Height = 841.89;
        const margin = 28.35; // 10mm
        const usableW = a4Width - (margin * 2);
        const usableH = a4Height - (margin * 2);
        const dims = embeddedImg.scaleToFit(usableW, usableH);

        const page = doc.addPage([a4Width, a4Height]);
        const x = margin + (usableW - dims.width) / 2;
        const y = margin + (usableH - dims.height) / 2;
        page.drawImage(embeddedImg, {
          x,
          y,
          width: dims.width,
          height: dims.height,
        });
      }
    };

    const urlCache = new Map<string, string>();
    const resolveUrl = async (pathOrUrl: string | null | undefined): Promise<string> => {
      if (!pathOrUrl) return "";
      if (
        pathOrUrl.startsWith("http://") ||
        pathOrUrl.startsWith("https://") ||
        pathOrUrl.startsWith("data:") ||
        pathOrUrl.startsWith("blob:")
      ) {
        return pathOrUrl;
      }
      if (urlCache.has(pathOrUrl)) {
        return urlCache.get(pathOrUrl)!;
      }
      try {
        const resolved = await getPublicUrl(loggedInUser.businessId, pathOrUrl);
        urlCache.set(pathOrUrl, resolved);
        return resolved;
      } catch {
        urlCache.set(pathOrUrl, pathOrUrl);
        return pathOrUrl;
      }
    };

    try {
      const masterPdf = await PDFDocument.create();

      // 1. Render & Append Executive Summary Table (Page 1+)
      setDossierProgress({
        current: 0,
        total: activeDossierRequisitions.length,
        stepText: "Rendering Master Executive Summary Table...",
        percent: 5,
      });
      await new Promise(r => setTimeout(r, 120));

      if (dossierSummaryRef.current) {
        try {
          const summaryBuffer = await sliceHtmlToJsPdfBuffer(dossierSummaryRef.current);
          const summaryPdf = await PDFDocument.load(summaryBuffer);
          const summaryPages = await masterPdf.copyPages(summaryPdf, summaryPdf.getPageIndices());
          summaryPages.forEach(p => masterPdf.addPage(p));
        } catch (e) {
          console.warn("Could not capture executive summary table:", e);
        }
      }

      // 2. Loop sequentially through each requisition
      for (let i = 0; i < activeDossierRequisitions.length; i++) {
        if (cancelDossierRef.current) {
          toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
          return;
        }

        const req = activeDossierRequisitions[i];
        const reqPoOrId = req.purchaseOrderNumber || req.id.slice(0, 7).toUpperCase();
        const basePercent = 5 + Math.round(((i) / activeDossierRequisitions.length) * 90);

        // 2a. Render Printable Voucher
        setDossierProgress({
          current: i + 1,
          total: activeDossierRequisitions.length,
          stepText: `Requisition ${i + 1} of ${activeDossierRequisitions.length} (#${reqPoOrId}): Rendering printable voucher...`,
          percent: basePercent,
        });

        setDossierActiveRequisition(req);
        // Give React time to render the offscreen voucher
        await new Promise(r => setTimeout(r, 90));

        if (dossierPrintRef.current) {
          try {
            const voucherBuffer = await sliceHtmlToJsPdfBuffer(dossierPrintRef.current);
            const voucherPdf = await PDFDocument.load(voucherBuffer);
            const voucherPages = await masterPdf.copyPages(voucherPdf, voucherPdf.getPageIndices());
            voucherPages.forEach(p => masterPdf.addPage(p));
          } catch (err) {
            console.warn(`Failed to render voucher for requisition ${reqPoOrId}:`, err);
          }
        }

        if (cancelDossierRef.current) {
          toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
          return;
        }

        // 2b. Attached Invoice / Supporting Receipt Documents
        const rawDocs = [...(req.requestDocuments || [])];
        if (req.invoicePath && !rawDocs.some(d => (typeof d === 'string' ? d : d.path) === req.invoicePath)) {
          rawDocs.push({ path: req.invoicePath, name: 'Invoice' } as DocumentReference);
        }

        if (rawDocs.length > 0) {
          setDossierProgress({
            current: i + 1,
            total: activeDossierRequisitions.length,
            stepText: `Requisition ${i + 1} of ${activeDossierRequisitions.length} (#${reqPoOrId}): Fetching attached invoice/receipt...`,
            percent: Math.min(95, basePercent + Math.round(90 / activeDossierRequisitions.length / 2)),
          });

          for (const docItem of rawDocs) {
            if (cancelDossierRef.current) break;
            const docPath = typeof docItem === 'string' ? docItem : docItem.path;
            const docUrl = typeof docItem === 'object' && docItem.url ? docItem.url : '';
            const targetUrl = docUrl || await resolveUrl(docPath);
            if (!targetUrl) continue;

            try {
              let buffer: ArrayBuffer | null = null;

              // 1. Try direct fetch
              try {
                const directRes = await fetch(targetUrl);
                if (directRes.ok) {
                  buffer = await directRes.arrayBuffer();
                }
              } catch (directErr) {
                console.warn("Direct attachment fetch failed (likely browser CORS), trying server proxy...", directErr);
              }

              // 2. Fallback to /api/download-proxy to bypass browser CORS
              if (!buffer) {
                try {
                  const proxyUrl = `/api/download-proxy?url=${encodeURIComponent(targetUrl)}`;
                  const proxyRes = await fetch(proxyUrl);
                  if (proxyRes.ok) {
                    buffer = await proxyRes.arrayBuffer();
                  }
                } catch (proxyErr) {
                  console.warn("Proxy fetch failed:", proxyErr);
                }
              }

              // 3. If targetUrl failed and docPath exists, re-resolve a fresh URL via getPublicUrl and fetch via proxy
              if (!buffer && docPath) {
                try {
                  const freshUrl = await getPublicUrl(loggedInUser.businessId, docPath);
                  if (freshUrl && freshUrl !== targetUrl) {
                    const freshProxyUrl = `/api/download-proxy?url=${encodeURIComponent(freshUrl)}`;
                    const freshRes = await fetch(freshProxyUrl);
                    if (freshRes.ok) {
                      buffer = await freshRes.arrayBuffer();
                    }
                  }
                } catch (freshErr) {
                  console.warn("Re-resolving fresh attachment URL failed:", freshErr);
                }
              }

              if (!buffer) {
                console.warn(`Could not retrieve file bytes for attachment on requisition ${reqPoOrId}:`, targetUrl);
                continue;
              }

              const header = new Uint8Array(buffer.slice(0, 4));
              const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46; // %PDF

              if (isPdf) {
                try {
                  const attachedPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
                  const attachedPages = await masterPdf.copyPages(attachedPdf, attachedPdf.getPageIndices());
                  attachedPages.forEach(p => masterPdf.addPage(p));
                } catch (pdfErr) {
                  console.warn("Could not load attached PDF:", pdfErr);
                }
              } else {
                // Image (JPEG, PNG, WebP)
                try {
                  await embedImageIntoPdfDoc(masterPdf, buffer);
                } catch (imgErr) {
                  console.warn("Could not embed attached image:", imgErr);
                }
              }
            } catch (fetchErr) {
              console.warn(`Could not fetch attachment for ${reqPoOrId}:`, fetchErr);
            }
          }
        }
      }

      if (cancelDossierRef.current) {
        toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
        return;
      }

      // 3. Finalize and trigger download
      setDossierProgress({
        current: activeDossierRequisitions.length,
        total: activeDossierRequisitions.length,
        stepText: "Compressing and packaging report dossier...",
        percent: 98,
      });

      const mergedPdfBytes = await masterPdf.save({ useObjectStreams: true });
      const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
      const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
      const fileName = `Requisitions_Master_Audit_Dossier_${nowFormatted}.pdf`;
      const zipFileName = `Requisitions_Master_Report_${nowFormatted}.zip`;

      // Generate CSV summary for the report
      const csvSummaryRows = activeDossierRequisitions.map((req, idx) => ({
        "S/N": idx + 1,
        "PO Number": req.purchaseOrderNumber || req.id.slice(0, 7),
        "Date": req.date ? (() => { try { return format(new Date(req.date), "yyyy-MM-dd"); } catch { return ""; } })() : "",
        "Description": req.description || "",
        "Category": req.expenseCategoryName || "",
        "Type": req.requestAssociation || "GENERAL_EXPENSE",
        "Total Cost": Number(req.totalCost) || 0,
        "Amount Paid": (req.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
        "Payment Status": req.paymentStatus || "Unpaid",
        "Status": req.status || "Pending",
        "Created By": users.find(u => u.id === (req as any).createdBy)?.name || "N/A",
        "Reviewed By": formatSerialReviewTrailSummary(buildSerialReviewTrail(req, users)) || "—",
        "Approved By": users.find(u => u.id === req.approvedById)?.name || "Pending",
      }));
      const csvSummaryText = Papa.unparse(csvSummaryRows);

      // Create compressed ZIP archive
      const zipBlob = await createReportZip({
        pdfBlob: blob,
        pdfFileName: fileName,
        csvContent: csvSummaryText,
        csvFileName: `Requisitions_Summary_${nowFormatted}.csv`,
        additionalFiles: [
          {
            name: "README.txt",
            content: `Requisitions Master Audit Report Dossier\nGenerated: ${new Date().toLocaleString()}\nTotal Records: ${activeDossierRequisitions.length}\nCompressed PDF File: ${fileName} (${formatBytes(blob.size)})\n`
          }
        ]
      });

      const pdfSize = formatBytes(blob.size);
      const zipSize = formatBytes(zipBlob.size);

      setDossierResult({
        pdfBlob: blob,
        pdfFileName: fileName,
        zipBlob: zipBlob,
        zipFileName: zipFileName,
        pdfSize,
        zipSize,
      });

      // If cloud viewer was explicitly requested, upload to storage
      if (formatPreference === 'cloud') {
        setDossierProgress({
          current: activeDossierRequisitions.length,
          total: activeDossierRequisitions.length,
          stepText: `Saving compressed PDF (${pdfSize}) to cloud storage...`,
          percent: 99,
        });
        const filePath = `generated_documents/${fileName}`;
        await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'application/pdf' }), () => {});
        const publicUrl = await getPublicUrl(loggedInUser.businessId, filePath);
        sessionStorage.setItem('pdfUrl', publicUrl);
        sessionStorage.setItem('returnPath', pathname);
        router.push('/pdf-viewer');
        return;
      }

      // Direct instant download without cloud wait
      if (formatPreference === 'zip') {
        downloadBlob(zipBlob, zipFileName);
        toast({
          title: "ZIP Download Started",
          description: `Compressed ZIP archive (${zipSize}) downloaded directly to your device.`,
        });
      } else {
        downloadBlob(blob, fileName);
        toast({
          title: "PDF Download Started",
          description: `Compressed PDF (${pdfSize}) downloaded directly to your device.`,
        });
      }

      setDossierProgress({
        current: activeDossierRequisitions.length,
        total: activeDossierRequisitions.length,
        stepText: `Complete! PDF: ${pdfSize} | ZIP: ${zipSize}`,
        percent: 100,
      });
    } catch (error: any) {
      console.error("Error generating master PDF dossier:", error);
      toast({
        title: "Generation Failed",
        description: error.message || "An error occurred while compiling the master PDF report.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingDossier(false);
      setDossierActiveRequisition(null);
    }
  };
  
  const handlePreviewRequest = (request: Request) => {
    setRequestToPreview(request);
    setIsPreviewDialogOpen(true);
  };
  
  const handlePreviewMultipleDocuments = async (docs: (DocumentReference | string)[], initialIdx = 0) => {
    if (!loggedInUser?.businessId || !docs || docs.length === 0) return;
    try {
      const resolved: PreviewableDocItem[] = await Promise.all(
        docs.map(async (rawDoc) => {
          const docObj: DocumentReference = typeof rawDoc === 'string' ? { path: rawDoc } : rawDoc;
          let url = (docObj.url && docObj.url.startsWith('http')) ? docObj.url : '';
          if (!url) {
            url = await getPublicUrl(loggedInUser.businessId!, docObj.path);
          }
          const name = docObj.name || docObj.path.split('/').pop() || 'Document';
          const mimeType = inferDocumentMimeType(name || docObj.path, (docObj as any).mimeType || (docObj as any).type);
          return {
            url,
            name,
            type: mimeType,
            path: docObj.path,
            category: (docObj as any).category,
          };
        })
      );
      setPreviewFiles(resolved);
      setPreviewFileIndex(Math.min(Math.max(0, initialIdx), resolved.length - 1));
      setIsDocPreviewOpen(true);
    } catch (error: any) {
      console.error("Application error:", error);
      toast({ variant: 'destructive', title: 'Error Loading Document', description: error.message });
    }
  };

  const handlePreviewDocument = async (docItem: DocumentReference) => {
    await handlePreviewMultipleDocuments([docItem], 0);
  };


  const handleMoveToInventory = async (requisitionId: string) => {
    try {
        await updateDoc(doc(db, 'requests', requisitionId), { isPurchaseForStock: true });
        toast({ title: "Requisition Marked for Stocking", description: "This will now appear in the inventory page." });
    } catch (error: any) {
          console.error("Application error:", error);
        toast({ title: "Error", description: "Could not mark requisition for stocking.", variant: "destructive" });
    }
  };


  const { isInventorySource, isManualSource } = useMemo(() => {
    if (!editingRequisition?.items || editingRequisition.items.length === 0) {
      return { isInventorySource: false, isManualSource: false };
    }
    const hasInventoryItem = editingRequisition.items.some(i => i.inventoryItemId);
    const hasManualItem = editingRequisition.items.some(i => !i.inventoryItemId);
    return { isInventorySource: hasInventoryItem, isManualSource: hasManualItem };
  }, [editingRequisition?.items]);

  const handleGenerateRestockFromRequest = useCallback((sourceReq: Request) => {
    const nextPoNumber = generateNewPurchaseNumber();
    const restockItems: RequestItem[] = (sourceReq.items || []).map(item => {
      const matchedInv = inventory.find(i => i.id === item.inventoryItemId || i.name === item.name);
      const defQty = matchedInv && matchedInv.quantity < 0 ? Math.abs(matchedInv.quantity) : item.quantity;
      return {
        id: uid(),
        name: item.name,
        quantity: Math.max(1, defQty || item.quantity || 1),
        price: matchedInv?.price || item.price || 0,
        inventoryItemId: matchedInv?.id || item.inventoryItemId || null,
      };
    });

    const restockReq: Partial<Request> = {
      ...EMPTY_REQUISITION,
      requestAssociation: 'FOR_STOCK',
      isPurchaseForStock: true,
      jobOrderId: sourceReq.jobOrderId && sourceReq.jobOrderId !== 'FROM_STOCK' && sourceReq.jobOrderId !== 'GENERAL_EXPENSE' ? sourceReq.jobOrderId : '',
      requestedById: loggedInUser?.id,
      purchaseOrderNumber: nextPoNumber,
      description: `Restock Requisition for Issue #${sourceReq.purchaseOrderNumber || sourceReq.id.slice(0, 6)} (${sourceReq.description || 'Warehouse replenishment'})`.trim(),
      items: restockItems,
      totalCost: restockItems.reduce((acc, it) => acc + (it.price * it.quantity), 0),
    };

    setEditingRequisition(restockReq);
    setIsDirectAmount(false);
    setIsRequisitionDialogOpen(true);
    toast({
      title: "Restock Requisition Prepared",
      description: `Loaded ${restockItems.length} item(s) to restock. Review vendor and pricing, then save.`,
    });
  }, [generateNewPurchaseNumber, inventory, loggedInUser?.id, toast]);

  const handleToggleOperationsAccount = async (req: Request) => {
    try {
      const willRemove = req.operationsAccountStatus === 'Added';
      const newStatus = willRemove ? 'Removed' : 'Added';

      const paymentsSum = (req.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
      const totalPaid = paymentsSum > 0
        ? paymentsSum
        : typeof (req as any).amountPaid === 'number' && (req as any).amountPaid > 0
        ? (req as any).amountPaid
        : req.paymentStatus === 'Fully Paid'
        ? Number(req.totalCost) || 0
        : 0;
      const totalCost = Number(req.totalCost) || 0;
      const pendingAmount = Math.max(0, totalCost - totalPaid);
      const isFullyPaid = req.paymentStatus === 'Fully Paid' || (totalPaid >= totalCost && totalCost > 0);
      const paidStr = `${currency || ""}${totalPaid.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const pendingStr = `${currency || ""}${pendingAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      await updateDoc(doc(db, 'requests', req.id), {
        operationsAccountStatus: newStatus,
      });

      if (willRemove) {
        toast({
          title: "Removed from Operations Account",
          description: `Request #${req.purchaseOrderNumber || req.id.slice(0, 6)} (${paidStr}) has been removed from Operations Account.`,
        });
      } else {
        toast({
          title: "Moved to Operations Account",
          description: isFullyPaid
            ? `Full payment of ${paidStr} for Request #${req.purchaseOrderNumber || req.id.slice(0, 6)} moved to Operations Account.`
            : `Part payment of ${paidStr} for Request #${req.purchaseOrderNumber || req.id.slice(0, 6)} moved to Operations Account (${pendingStr} yet to be moved).`,
        });
      }
    } catch (error: any) {
      console.error("Error toggling Operations Account status:", error);
      toast({
        variant: "destructive",
        title: "Error Updating Operations Account Status",
        description: error.message,
      });
    }
  };

  const columns = useMemo(() => getColumns({
    currency,
    exchangeRates,
    isPrivilegedUser,
    loggedInUser,
    handleOpenRequisitionDialog,
    handleOpenPrintDialog,
    handleDeleteRequisition: promptDeleteRequisition,
    onPreviewRequest: handlePreviewRequest,
    onToggleOperationsAccount: handleToggleOperationsAccount,
    onGenerateRestock: handleGenerateRestockFromRequest,
    onUploadDocuments: (req: Request) => {
      setUploadContext({ requisition: req });
      setIsUploadDialogOpen(true);
    },
    onReconcilePayment: (req: Request) => setReconcileModalReq(req),
    onReviewRequest: handleRowReviewRequest,
    onMoveToReview: (req: Request) => setReviewActionModal({ request: req, mode: "move_to_review" }),
    onMoveToApproval: (req: Request) => setReviewActionModal({ request: req, mode: "move_to_approval" }),
    onReturnToReview: (req: Request) => setReviewActionModal({ request: req, mode: "return_to_review" }),
    onCancelRequest: (req: Request) => setReviewActionModal({ request: req, mode: "cancel_request" }),
    onApproveRequest: canPerformSignatoryWorkflowAction(loggedInUser, currentUserRole) ? handleQuickApproveRequisition : undefined,
  }), [currency, exchangeRates, isPrivilegedUser, loggedInUser, currentUserRole, handleGenerateRestockFromRequest]);
  
  const handleSelectVendor = (vendorId: string) => {
    const vendor = suppliers.find(s => s.id === vendorId);
    if (vendor) {
        setEditingRequisition(prev => {
            if (!prev) return null;
            
            const currentIds = (prev.vendorId?.split(',') || []).filter(Boolean);
            const currentNames = (prev.vendorName?.split(', ') || []).filter(Boolean);
            const currentAddresses = (prev.vendorAddress?.split('; ') || []).filter(Boolean);
            
            const isSelected = currentIds.includes(vendorId);

            const newIds = isSelected
                ? currentIds.filter(id => id !== vendorId)
                : [...currentIds, vendorId];

            const newNames = isSelected
                ? currentNames.filter(name => name !== vendor.name)
                : [...currentNames, vendor.name];
            
            const newAddresses = isSelected
                ? currentAddresses.filter(addr => addr !== vendor.address)
                : [...currentAddresses, vendor.address || ''];

            return {
                ...prev,
                vendorId: newIds.join(','),
                vendorName: newNames.join(', '),
                vendorAddress: newAddresses.filter(Boolean).join('; '),
            };
        });
    }
  };

  const handleCreateNewVendor = (name: string) => {
    setNewVendorName(name);
    setIsNewVendorDialogOpen(true);
  };
  
  const handleSaveNewVendor = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;
    const phone = formData.get("phone") as string;
    const address = formData.get("address") as string;
    const contactPerson = (formData.get("contactPerson") as string) || '';
    const vendorCode = (formData.get("vendorCode") as string) || '';
  
    if (!name) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    try {
      await addSupplier({ name, email, phone, address, contactPerson: contactPerson.trim() || null, vendorCode: vendorCode.trim() || null });
      
      toast({ title: "Supplier Created", description: `"${name}" has been added to your client base.` });
      
      setIsNewVendorDialogOpen(false);
      setVendorPopoverOpen(false);
      
      const newSupplier = suppliers.find(s => s.name === name);
      if (newSupplier) {
          handleSelectVendor(newSupplier.id);
      }
      setNewVendorName('');

    } catch (error: any) {
          console.error("Application error:", error);
      toast({ title: "Error creating supplier", description: error.message, variant: "destructive" });
    }
  };


  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PageHeader title="Requisitions/Purchases Order" description="Create and manage all material and service requisitions/purchase orders.">
          {requisitionsNotificationCount > 0 && (
            <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Purchase requisitions awaiting review or approval">
              <Clock className="h-3.5 w-3.5 text-amber-600 animate-pulse" />
              <span>{requisitionsNotificationCount} Pending Approval</span>
            </Badge>
          )}
        </PageHeader>
        <div className="w-full overflow-x-auto pb-1 scrollbar-none">
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as 'all' | RequisitionWorkflowTab)} className="w-full">
            <TabsList className="inline-flex h-9 items-center justify-start rounded-lg bg-muted/80 p-1 text-muted-foreground gap-1">
              <TabsTrigger value="all" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>All</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold">{tabCounts.all}</Badge>
              </TabsTrigger>
              <TabsTrigger value="request" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>Request</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200">{tabCounts.request}</Badge>
              </TabsTrigger>
              <TabsTrigger value="review" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>In Review</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200">{tabCounts.review}</Badge>
              </TabsTrigger>
              <TabsTrigger value="pending_approval" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>Pending Approval</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">{tabCounts.pending_approval}</Badge>
              </TabsTrigger>
              <TabsTrigger value="approved" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>Approved</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">{tabCounts.approved}</Badge>
              </TabsTrigger>
              <TabsTrigger value="cancelled" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                <span>Cancelled</span>
                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200">{tabCounts.cancelled}</Badge>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>
      
      <DataTable 
        columns={columns} 
        data={filteredTableData}
        onSelectionChange={(selected) => setSelectedRequisitions(selected as Request[])}
      >
        <DataTableToolbar 
          filterColumn="description"
          onDelete={promptBulkDelete}
          hideExport={true}
          onMerge={isAdmin ? (selectedRows) => {
            setRequestsToMerge(selectedRows as Request[]);
            setIsMergeDialogOpen(true);
          } : undefined}
        >
            <div className="flex items-center gap-2">
                {isOwnerOrAccountant && (
                  <Button
                    variant="outline"
                    onClick={() => setIsImportExportModalOpen(true)}
                    title="Import & Export Requisitions (Owner & Accountant Only)"
                    className="border-indigo-600/40 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/30 gap-1.5 shadow-xs"
                  >
                    <FolderSync className="mr-0 lg:mr-1.5 h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span className="hidden lg:inline">Import / Export</span>
                  </Button>
                )}
                {canViewFinancials && (
                  <>
                    <Button 
                      variant="outline" 
                      onClick={handleGenerateRequisitionReport} 
                      disabled={isGeneratingReport || isGeneratingDossier}
                      title={selectedRequisitions.length > 0 
                        ? `Generate CSV Report for ${selectedRequisitions.length} selected requisition(s)` 
                        : "Generate Requisition Operational & Accounting Report (CSV)"}
                    >
                      {isGeneratingReport ? (
                        <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin text-emerald-600" />
                      ) : (
                        <FileSpreadsheet className="mr-0 lg:mr-2 h-4 w-4 text-emerald-600" />
                      )}
                      <span className="hidden lg:inline">
                        {isGeneratingReport 
                          ? "Generating CSV..." 
                          : selectedRequisitions.length > 0 
                          ? `Generate CSV (${selectedRequisitions.length})` 
                          : "Generate CSV Report"}
                      </span>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button 
                          variant="outline" 
                          disabled={isGeneratingDossier || isGeneratingReport}
                          className="border-red-200 hover:bg-red-50 text-red-700 hover:text-red-800 dark:border-red-900/60 dark:hover:bg-red-950/40"
                          title={selectedRequisitions.length > 0 
                            ? `Generate Master Dossier Report for ${selectedRequisitions.length} selected requisition(s)` 
                            : "Generate Master Multi-Page Report (Compressed PDF or Zipped Archive)"}
                        >
                          {isGeneratingDossier ? (
                            <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin text-red-600" />
                          ) : (
                            <FileDown className="mr-0 lg:mr-2 h-4 w-4 text-red-600" />
                          )}
                          <span className="hidden lg:inline">
                            {isGeneratingDossier 
                              ? "Compiling..." 
                              : selectedRequisitions.length > 0 
                              ? `Generate Report (${selectedRequisitions.length})` 
                              : "Generate PDF / ZIP Report"}
                          </span>
                          <ChevronDown className="ml-1 h-3.5 w-3.5 opacity-70 hidden lg:inline" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('zip')} className="gap-2 cursor-pointer">
                          <FileArchive className="h-4 w-4 text-amber-600" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-xs">Download Compressed ZIP (.zip)</span>
                            <span className="text-[10px] text-muted-foreground">Smallest size (PDF + CSV summary)</span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('pdf')} className="gap-2 cursor-pointer">
                          <FileDown className="h-4 w-4 text-red-600" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-xs">Download Compressed PDF</span>
                            <span className="text-[10px] text-muted-foreground">Direct instant download (90% smaller)</span>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('cloud')} className="gap-2 cursor-pointer">
                          <ExternalLink className="h-4 w-4 text-blue-600" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-xs">Save to Cloud & Open Viewer</span>
                            <span className="text-[10px] text-muted-foreground">Upload to cloud storage link</span>
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                )}
                <Button onClick={() => handleOpenRequisitionDialog(null)} title="New Requisition">
                  <ShoppingCart className="mr-0 lg:mr-2 h-4 w-4" />
                  <span className="hidden lg:inline">New Requisition</span>
                </Button>
            </div>
        </DataTableToolbar>
      </DataTable>

      <MergeRequestsDialog
        open={isMergeDialogOpen}
        onOpenChange={setIsMergeDialogOpen}
        selectedRequests={requestsToMerge}
        onSuccess={() => {
          setIsMergeDialogOpen(false);
          setRequestsToMerge([]);
        }}
      />

      <RequisitionImportExportModal
        isOpen={isImportExportModalOpen}
        onClose={() => setIsImportExportModalOpen(false)}
        filteredRequests={requests.filter(req => !req.excludeFromRequisitions)}
        selectedRequests={selectedRequisitions}
      />

      <ReconcilePaymentModal
        isOpen={Boolean(reconcileModalReq)}
        onClose={() => setReconcileModalReq(null)}
        requisition={reconcileModalReq}
        currency={currency}
        paymentTypes={paymentTypes}
        onUpdated={(updatedReq) => {
          setRequests(prev => prev.map(r => r.id === updatedReq.id ? updatedReq : r));
          if (requisitionToPrint && requisitionToPrint.id === updatedReq.id) {
            setRequisitionToPrint(updatedReq);
          }
          if (editingRequisition && editingRequisition.id === updatedReq.id) {
            setEditingRequisition(prev => prev ? ({ ...prev, payments: updatedReq.payments, paymentStatus: updatedReq.paymentStatus }) : null);
          }
        }}
      />

      {/* Add/Edit Requisition Dialog */}
      <Dialog open={isRequisitionDialogOpen} onOpenChange={setIsRequisitionDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingRequisition?.id ? "Edit Requisition" : "Create New Requisition"}</DialogTitle>
             <DialogDescription>Create a requisition for items or services.</DialogDescription>
          </DialogHeader>
          {editingRequisition && (
            <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                <div className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="purchaseOrderNumber">Purchase No.</Label>
                        <div className="flex items-center gap-2">
                            <Input id="purchaseOrderNumber" value={editingRequisition.purchaseOrderNumber || ''} onChange={(e) => setEditingRequisition(prev => ({...prev, purchaseOrderNumber: e.target.value}))} />
                            <Button type="button" variant="outline" size="icon" onClick={handleGeneratePurchaseNumber}><RefreshCw className="h-4 w-4" /></Button>
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="req-date">Request Date</Label>
                            {editingRequisition.date && (
                                <span className="text-[11px] text-muted-foreground font-mono">
                                    {(() => {
                                        try {
                                            return format(new Date(editingRequisition.date), 'MMM d, yyyy');
                                        } catch {
                                            return '';
                                        }
                                    })()}
                                </span>
                            )}
                        </div>
                        <Input
                            id="req-date"
                            type="date"
                            value={editingRequisition.date ? (() => {
                                try {
                                    return format(new Date(editingRequisition.date), 'yyyy-MM-dd');
                                } catch {
                                    return '';
                                }
                            })() : ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const [y, m, d] = val.split('-').map(Number);
                                const existingDate = editingRequisition.date ? new Date(editingRequisition.date) : new Date();
                                existingDate.setFullYear(y, m - 1, d);
                                const newIso = existingDate.toISOString();
                                setEditingRequisition(prev => {
                                    if (!prev) return null;
                                    let updatedPayments = prev.payments;
                                    if (syncPaymentWithReqDate && prev.payments && prev.payments.length > 0) {
                                        updatedPayments = prev.payments.map(p => ({
                                            ...p,
                                            date: newIso,
                                        }));
                                    }
                                    return {
                                        ...prev,
                                        date: newIso,
                                        payments: updatedPayments,
                                    };
                                });
                            }}
                        />

                        {/* Payment Date Reconciliation Section */}
                        {editingRequisition.requestAssociation !== 'FROM_STOCK' && editingRequisition.jobOrderId !== 'FROM_STOCK' && !editingRequisition.isStockRequisition && (
                            <div className="p-2.5 rounded-lg border bg-muted/30 space-y-2 mt-1">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center space-x-2">
                                        <Checkbox
                                            id="sync-payment-date"
                                            checked={syncPaymentWithReqDate}
                                            onCheckedChange={(checked) => setSyncPaymentWithReqDate(Boolean(checked))}
                                        />
                                        <Label htmlFor="sync-payment-date" className="text-xs cursor-pointer select-none font-medium text-foreground">
                                            Sync payment date with request date
                                        </Label>
                                    </div>
                                    {editingRequisition.date && (editingRequisition.payments || []).length > 0 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 text-[11px] px-2 text-primary hover:bg-primary/10 gap-1"
                                            onClick={() => {
                                                const reqIso = editingRequisition.date;
                                                if (!reqIso) return;
                                                setEditingRequisition(prev => {
                                                    if (!prev) return null;
                                                    return {
                                                        ...prev,
                                                        payments: (prev.payments || []).map(p => ({ ...p, date: reqIso })),
                                                    };
                                                });
                                                toast({
                                                    title: "Payment Dates Reconciled",
                                                    description: "Payment date(s) updated to match request date.",
                                                });
                                            }}
                                        >
                                            <CalendarCheck className="h-3 w-3" />
                                            Reconcile Now
                                        </Button>
                                    )}
                                </div>

                                {(editingRequisition.payments || []).length === 1 && editingRequisition.payments?.[0] && (
                                    <div className="space-y-1 pt-1.5 border-t">
                                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                                            <span>Current Payment Date:</span>
                                            <span className="font-mono font-medium text-foreground">
                                                {editingRequisition.payments[0]?.date
                                                    ? (() => {
                                                        try {
                                                            return format(new Date(editingRequisition.payments![0].date), 'MMM d, yyyy');
                                                        } catch {
                                                            return 'N/A';
                                                        }
                                                    })()
                                                    : 'N/A'}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Input
                                                type="date"
                                                className="h-8 text-xs font-mono"
                                                value={editingRequisition.payments[0]?.date ? (() => {
                                                    try {
                                                        return format(new Date(editingRequisition.payments![0].date), 'yyyy-MM-dd');
                                                    } catch {
                                                        return '';
                                                    }
                                                })() : ''}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (!val || !editingRequisition.payments?.[0]) return;
                                                    const [y, m, d] = val.split('-').map(Number);
                                                    const cur = editingRequisition.payments[0].date ? new Date(editingRequisition.payments[0].date) : new Date();
                                                    cur.setFullYear(y, m - 1, d);
                                                    handlePaymentChange(editingRequisition.payments[0].id, 'date', cur.toISOString());
                                                }}
                                            />
                                            {editingRequisition.date && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8 text-xs shrink-0"
                                                    onClick={() => {
                                                        if (editingRequisition.date && editingRequisition.payments?.[0]) {
                                                            handlePaymentChange(editingRequisition.payments[0].id, 'date', editingRequisition.date);
                                                        }
                                                    }}
                                                >
                                                    Match Request Date
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {(editingRequisition.payments || []).length > 1 && (
                                    <div className="text-[11px] text-muted-foreground pt-1 border-t flex items-center justify-between">
                                        <span>{(editingRequisition.payments || []).length} payments recorded</span>
                                        <span className="text-[10px] italic">Managed under Payment History below</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="req-currency">Currency</Label>
                        <Select
                            value={editingRequisition.currency || currency || 'NGN'}
                            onValueChange={(val) => setEditingRequisition(prev => prev ? ({ ...prev, currency: val }) : null)}
                        >
                            <SelectTrigger id="req-currency">
                                <SelectValue placeholder="Select Currency" />
                            </SelectTrigger>
                            <SelectContent>
                                {SUPPORTED_CURRENCIES.map(curr => (
                                    <SelectItem key={curr.code} value={curr.code}>
                                        {curr.code} ({curr.symbol}) - {curr.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="request-association">Request Association</Label>
                        <Select
                            value={editingRequisition.requestAssociation || (editingRequisition.jobOrderId === 'FROM_STOCK' ? 'FROM_STOCK' : editingRequisition.jobOrderId === 'FOR_STOCK' ? 'FOR_STOCK' : 'GENERAL_EXPENSE')}
                            onValueChange={(value) => {
                                const isBalanceSheetAsset = value === 'NON_CURRENT_ASSET' || value === 'FOR_STOCK';
                                setEditingRequisition(prev => ({
                                    ...prev!,
                                    requestAssociation: value,
                                    jobOrderId: isBalanceSheetAsset ? '' : (prev?.jobOrderId || ''),
                                    isStockRequisition: value === 'FROM_STOCK',
                                    isPurchaseForStock: value === 'FOR_STOCK',
                                    ...(value === 'NON_CURRENT_ASSET' ? { expenditureType: 'CAPEX' as const } : {}),
                                }));
                                if (value === 'FROM_STOCK') {
                                    setIsDirectAmount(false);
                                }
                            }}
                        >
                            <SelectTrigger id="request-association"><SelectValue placeholder="Select type..." /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="GENERAL_EXPENSE">General Expenses</SelectItem>
                                <SelectItem value="FOR_STOCK">For Stock (Restocking)</SelectItem>
                                <SelectItem value="FROM_STOCK">From Stock (Issue from Store)</SelectItem>
                                <SelectItem value="NON_CURRENT_ASSET">Non-Current Asset (Fixed Asset / CAPEX)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {editingRequisition.requestAssociation !== 'NON_CURRENT_ASSET' &&
                      editingRequisition.requestAssociation !== 'FOR_STOCK' &&
                      editingRequisition.jobOrderId !== 'FOR_STOCK' && (
                        <div className="space-y-2">
                            <Label htmlFor="job-order">Job Association (Optional)</Label>
                            <Popover open={jobOrderPopover} onOpenChange={setJobOrderPopover}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={jobOrderPopover}
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                          {editingRequisition.jobOrderId && editingRequisition.jobOrderId !== 'FROM_STOCK' && editingRequisition.jobOrderId !== 'FOR_STOCK' && editingRequisition.jobOrderId !== 'NON_CURRENT_ASSET' && editingRequisition.jobOrderId !== 'GENERAL_EXPENSE' ? (() => {
                                              const jo = jobOrders.find(jo => jo.id === editingRequisition.jobOrderId);
                                              return jo ? `#${jo.jobOrderNumber} - ${jo.customerName}` : "None (No Job Linked)";
                                          })() : "None (No Job Linked)"}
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
                                                        setEditingRequisition(prev => ({...prev!, jobOrderId: ''}));
                                                        setJobOrderPopover(false);
                                                    }}
                                                >
                                                    <Check className={cn("mr-2 h-4 w-4", (!editingRequisition.jobOrderId || editingRequisition.jobOrderId === 'FROM_STOCK' || editingRequisition.jobOrderId === 'FOR_STOCK' || editingRequisition.jobOrderId === 'NON_CURRENT_ASSET' || editingRequisition.jobOrderId === 'GENERAL_EXPENSE') ? "opacity-100" : "opacity-0")}/>
                                                    None (No Job Linked)
                                                </CommandItem>
                                                <Separator className="my-1"/>
                                                {jobOrders.map(jo => (
                                                    <CommandItem
                                                        key={jo.id}
                                                        value={`${jo.jobOrderNumber} ${jo.customerName}`}
                                                        onSelect={() => {
                                                            setEditingRequisition(prev => ({...prev!, jobOrderId: jo.id}));
                                                            setJobOrderPopover(false);
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                "mr-2 h-4 w-4",
                                                                editingRequisition.jobOrderId === jo.id ? "opacity-100" : "opacity-0"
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

                    {canViewFinancials && editingRequisition.requestAssociation !== 'FROM_STOCK' && editingRequisition.jobOrderId !== 'FROM_STOCK' && (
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
                                            {editingRequisition.vendorName || "Select or create a supplier..."}
                                        </span>
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                    <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                        <CommandInput
                                            placeholder="Search or type to create..."
                                            onValueChange={(search) => setNewVendorName(search)}
                                        />
                                        <CommandList>
                                            <CommandEmpty>
                                                 <Button variant="ghost" className="w-full" onClick={() => handleCreateNewVendor(newVendorName)}>
                                                    Create "{newVendorName}"
                                                </Button>
                                            </CommandEmpty>
                                            <CommandGroup>
                                                {suppliers.map(s => {
                                                    const isSelected = (editingRequisition.vendorId?.split(',') || []).includes(s.id);
                                                    return (
                                                        <CommandItem
                                                            key={s.id}
                                                            value={s.name}
                                                            onSelect={() => handleSelectVendor(s.id)}
                                                        >
                                                            <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")}/>
                                                            {s.name}
                                                        </CommandItem>
                                                )})}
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
                                value={editingRequisition.vendorAddress || ''} 
                                onChange={(e) => setEditingRequisition(prev => ({...prev!, vendorAddress: e.target.value}))} 
                                placeholder="Vendor physical address..."
                                rows={2}
                            />
                        </div>
                      </>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="requesting-for">Requesting For (Requested by)</Label>
                        <Select
                            value={editingRequisition.requestedById || "NONE"}
                            onValueChange={(value) => setEditingRequisition(prev => ({...prev!, requestedById: value === "NONE" ? "" : value}))}
                        >
                            <SelectTrigger id="requesting-for"><SelectValue placeholder="Select requesting person..." /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="NONE" className="italic text-muted-foreground">-- Nobody --</SelectItem>
                                {loggedInUser && (
                                    <SelectItem value={loggedInUser.id}>Myself ({loggedInUser.name})</SelectItem>
                                )}
                                {users.filter(u => u.id !== loggedInUser?.id).map(user => (
                                    <SelectItem key={user.id} value={user.id}>{user.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="description">Description</Label>
                        <Textarea 
                            id="description"
                            placeholder="Provide a brief description for this requisition..."
                            value={editingRequisition.description || ""}
                            onChange={(e) => setEditingRequisition(prev => ({...prev, description: e.target.value}))}
                            required
                        />
                    </div>
                </div>
                <div className="space-y-2">
                   <div className="flex justify-between items-center">
                        <Label>Requested Items</Label>
                        <div className="flex items-center gap-2">
                            {(editingRequisition.requestAssociation === 'FROM_STOCK' || editingRequisition.jobOrderId === 'FROM_STOCK' || Boolean(editingRequisition.isStockRequisition) || editingRequisition.requestAssociation === 'FOR_STOCK' || editingRequisition.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition.isPurchaseForStock)) ? (
                                <>
                                    <Button size="sm" variant="default" type="button" onClick={() => setIsInventoryPosOpen(true)} className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs" title="Pick (POS)">
                                        <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                                        <span className="hidden lg:inline">Pick (POS)</span>
                                    </Button>
                                    {!isDirectAmount && (
                                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)} title="Add Item">
                                            <PlusCircle className="h-4 w-4 mr-0 lg:mr-2" />
                                            <span className="hidden lg:inline">Add</span>
                                        </Button>
                                    )}
                                    <div className="flex items-center space-x-2 ml-1">
                                        <Switch id="direct-amount-mode" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                        <Label htmlFor="direct-amount-mode" className="text-xs text-muted-foreground">Direct Amount</Label>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="flex items-center space-x-2">
                                        <Switch id="direct-amount-mode" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                        <Label htmlFor="direct-amount-mode" className="text-sm">Direct Amount</Label>
                                    </div>
                                    {!isDirectAmount && (
                                        <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)} title="Add Item">
                                            <PlusCircle className="h-4 w-4 mr-0 lg:mr-2" />
                                            <span className="hidden lg:inline">Add</span>
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                    
                    {isDirectAmount ? (
                        <div className="space-y-2 pt-2">
                            <Label htmlFor="direct-amount">Gross Amount ({activeRequestSymbol})</Label>
                            <Input
                                id="direct-amount"
                                type="number"
                                step="0.01"
                                placeholder="Enter gross amount"
                                value={((editingRequisition.totalCost || 0) + (editingRequisition.discount || 0)) || ''}
                                onChange={(e) => {
                                    const gross = parseFloat(e.target.value) || 0;
                                    let discountAmt = editingRequisition.discount || 0;
                                    const discPct = editingRequisition.discountPercentage;
                                    if (discPct && discPct > 0) {
                                        discountAmt = Math.round(((gross * discPct) / 100) * 100) / 100;
                                        setEditingRequisition(prev => prev ? ({ ...prev, discount: discountAmt, totalCost: Math.max(0, gross - discountAmt) }) : null);
                                    } else {
                                        setEditingRequisition(prev => prev ? ({ ...prev, totalCost: Math.max(0, gross - discountAmt) }) : null);
                                    }
                                }}
                            />
                        </div>
                    ) : (
                        <>
                        <div className="rounded-md border min-h-[150px] p-2 space-y-2">
                            {editingRequisition.items?.map(item => {
                                const isFromStock = editingRequisition.requestAssociation === 'FROM_STOCK' || editingRequisition.jobOrderId === 'FROM_STOCK' || Boolean(editingRequisition.isStockRequisition);
                                const isForStock = editingRequisition.requestAssociation === 'FOR_STOCK' || editingRequisition.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition.isPurchaseForStock);
                                return (
                                <div key={item.id} className="flex items-center justify-between text-sm p-2 bg-muted/50 rounded-md">
                                    <div>
                                        <div className="flex items-center gap-1.5">
                                            <p className="font-medium">{item.name}</p>
                                            {isForStock && (
                                                <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/40">
                                                    Restock
                                                </Badge>
                                            )}
                                        </div>
                                        {isFromStock || (!canViewFinancials && item.inventoryItemId) ? (
                                            <p className="text-xs text-muted-foreground font-medium">
                                                Quantity: {item.quantity} units {item.inventoryItemId ? <span className="text-blue-600 font-semibold">(Stock Item)</span> : <span className="text-emerald-600 font-semibold">(From Stock)</span>}
                                            </p>
                                        ) : (
                                            <p className="text-xs text-muted-foreground">{item.quantity} x {activeRequestSymbol}{item.price.toFixed(2)} = {activeRequestSymbol}{(item.quantity * item.price).toFixed(2)}</p>
                                        )}
                                    </div>
                                    <div>
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4"/></Button>
                                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDeleteItem(item.id)}><XCircle className="h-4 w-4 text-destructive"/></Button>
                                    </div>
                                </div>
                            );})}
                            {(!editingRequisition.items || editingRequisition.items.length === 0) && (
                                <p className="text-xs text-muted-foreground text-center p-4">No items added yet.</p>
                            )}
                        </div>
                        <div className="flex justify-end font-bold text-lg pr-2">
                            {(editingRequisition.requestAssociation === 'FROM_STOCK' || editingRequisition.jobOrderId === 'FROM_STOCK' || Boolean(editingRequisition.isStockRequisition)) ? (
                                <div className="text-right">
                                    <span className="text-base font-bold">
                                        Total Items: {editingRequisition.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} units
                                    </span>
                                    <span className="text-xs block font-normal text-muted-foreground">
                                        (From Stock - No Cost)
                                    </span>
                                </div>
                            ) : (
                                <div className="text-right">
                                    {canViewFinancials ? (
                                        <span>Subtotal: {activeRequestSymbol}{(editingRequisition.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}</span>
                                    ) : isDirectAmount ? (
                                        <span>Total: {activeRequestSymbol}{(editingRequisition.totalCost || 0).toFixed(2)}</span>
                                    ) : !editingRequisition.items?.some(it => it.inventoryItemId) && (editingRequisition.items || []).length > 0 ? (
                                        <span>Subtotal: {activeRequestSymbol}{(editingRequisition.items?.reduce((acc, item) => acc + item.price * item.quantity, 0) || 0).toFixed(2)}</span>
                                    ) : (
                                        <span className="text-base font-bold">
                                            Total Items: {editingRequisition.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} units
                                        </span>
                                    )}
                                    {(editingRequisition.requestAssociation === 'FOR_STOCK' || editingRequisition.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition.isPurchaseForStock)) && (
                                        <span className="text-xs block font-normal text-muted-foreground">
                                            ({editingRequisition.items?.reduce((acc, item) => acc + item.quantity, 0) || 0} restock units)
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                        </>
                    )}
                    {editingRequisition.requestAssociation !== 'FROM_STOCK' && editingRequisition.jobOrderId !== 'FROM_STOCK' && !editingRequisition.isStockRequisition && (
                        <>
                            <div className="bg-muted/30 border rounded-lg p-3 space-y-3 mt-3">
                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    <span>Gross Subtotal:</span>
                                    <span className="font-semibold text-foreground text-sm font-mono">
                                        {activeRequestSymbol}{calculateRequisitionGrossSubtotal(editingRequisition).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs flex items-center gap-1">
                                                <Percent className="h-3 w-3 text-muted-foreground" /> Discount Received (%)
                                            </Label>
                                            {editingRequisition.discountPercentage !== undefined && editingRequisition.discountPercentage !== null && editingRequisition.discountPercentage > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={handleRemoveRequisitionDiscountPercentage}
                                                    className="text-[10px] text-muted-foreground hover:text-red-600 underline font-medium"
                                                    title="Remove percentage and keep exact discount amount"
                                                >
                                                    Remove %
                                                </button>
                                            )}
                                        </div>
                                        <Input
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={editingRequisition.discountPercentage !== undefined && editingRequisition.discountPercentage !== null ? editingRequisition.discountPercentage : ''}
                                            onChange={(e) => handleRequisitionDiscountPercentageChange(e.target.value)}
                                            className="h-8 text-xs font-mono"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">Discount Amount ({activeRequestSymbol})</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={editingRequisition.discount !== undefined && editingRequisition.discount !== null ? editingRequisition.discount : ''}
                                            onChange={(e) => handleRequisitionDiscountAmountChange(e.target.value)}
                                            className="h-8 text-xs font-mono"
                                        />
                                    </div>
                                </div>
                                <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                                    <span>Net Requisition Total:</span>
                                    <span className="text-base text-primary font-mono">
                                        {activeRequestSymbol}{Math.max(0, calculateRequisitionGrossSubtotal(editingRequisition) - (editingRequisition.discount || 0)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                                {editingRequisition.currency && editingRequisition.currency !== currency && (
                                    <div className="text-xs text-right text-muted-foreground pt-0.5">
                                        ≈ {currency}{convertToBaseCurrency(Math.max(0, calculateRequisitionGrossSubtotal(editingRequisition) - (editingRequisition.discount || 0)), editingRequisition.currency, currency, exchangeRates).baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base Equivalent)
                                    </div>
                                )}
                            </div>
                            <Separator className="my-4" />
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <Label>Payment Status</Label>
                                    <Select value={editingRequisition.paymentStatus || 'Unpaid'} onValueChange={(value) => handleRequestPaymentStatusChange(value as PaymentStatus)}>
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent><SelectItem value="Unpaid">Unpaid</SelectItem><SelectItem value="Partially Paid">Partially Paid</SelectItem><SelectItem value="Fully Paid">Fully Paid</SelectItem></SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <Label>Payment History</Label>
                                        <div className="flex items-center gap-1.5">
                                            {editingRequisition.date && (editingRequisition.payments || []).length > 0 && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    type="button"
                                                    className="h-7 text-xs text-emerald-700 hover:bg-emerald-50 gap-1 px-2"
                                                    onClick={() => {
                                                        const reqIso = editingRequisition.date;
                                                        if (!reqIso) return;
                                                        setEditingRequisition(prev => prev ? ({
                                                            ...prev,
                                                            payments: (prev.payments || []).map(p => ({ ...p, date: reqIso })),
                                                        }) : null);
                                                        toast({
                                                            title: "Payment Dates Reconciled",
                                                            description: "All payment dates set to match request date.",
                                                        });
                                                    }}
                                                    title="Set all payment dates to match request date"
                                                >
                                                    <CalendarCheck className="h-3.5 w-3.5" />
                                                    <span className="hidden sm:inline">Sync All to Req Date</span>
                                                </Button>
                                            )}
                                            <Button size="sm" variant="outline" type="button" onClick={handleAddPayment} title="Add Payment">
                                                <PlusCircle className="mr-0 lg:mr-2 h-4 w-4"/>
                                                <span className="hidden lg:inline">Add Payment</span>
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="space-y-2 rounded-md border p-2 min-h-[60px]">
                                        {(editingRequisition.payments || []).length > 0 ? (
                                            (editingRequisition.payments || []).map(p => (
                                                <div key={p.id} className="flex items-center gap-2">
                                                    <Input
                                                        type="date"
                                                        value={p.date ? (() => {
                                                            try {
                                                                return format(new Date(p.date), 'yyyy-MM-dd');
                                                            } catch {
                                                                return '';
                                                            }
                                                        })() : ''}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (!val) return;
                                                            const [y, m, d] = val.split('-').map(Number);
                                                            const cur = p.date ? new Date(p.date) : new Date();
                                                            cur.setFullYear(y, m - 1, d);
                                                            handlePaymentChange(p.id, 'date', cur.toISOString());
                                                        }}
                                                        className="h-8 text-xs font-mono"
                                                        title="Payment Date"
                                                    />
                                                    <Input type="number" placeholder="Amount" value={p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8 font-mono text-xs" />
                                                    <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, 'method', value)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent>{paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name} className="text-xs">{pt.name}</SelectItem>)}</SelectContent></Select>
                                                    {editingRequisition.date && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 shrink-0"
                                                            onClick={() => handlePaymentChange(p.id, 'date', editingRequisition.date!)}
                                                            title="Match Request Date"
                                                        >
                                                            <CalendarCheck className="h-4 w-4" />
                                                        </Button>
                                                    )}
                                                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10 shrink-0" onClick={() => handleRemovePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                                                </div>
                                            ))
                                        ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                    <Separator className="my-4" />
                    <div className="space-y-2">
                        <div className="flex justify-between items-center"><Label>Supporting Documents</Label><Button size="sm" variant="outline" type="button" onClick={handleOpenUploadDialog} title="Upload Documents"><UploadCloud className="mr-0 lg:mr-2 h-4 w-4"/><span className="hidden lg:inline">Upload</span></Button></div>
                        <div className="space-y-1 rounded-md border p-2 min-h-[60px]">
                            {(editingRequisition.requestDocuments || []).length > 0 ? (
                                (editingRequisition.requestDocuments || []).map(doc => {
                                    const docPath = typeof doc === 'string' ? doc : doc.path;
                                    const docName = (typeof doc === 'object' && doc.name) || docPath.split('/').pop();
                                    return (
                                        <div key={docPath} className="flex items-center justify-between gap-2 text-xs p-1.5 bg-muted/20 hover:bg-muted/40 rounded border border-transparent hover:border-muted">
                                            <div className="flex items-center gap-2 truncate flex-1 min-w-0">
                                                <Paperclip className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                                                <span className="truncate font-medium">{docName}</span>
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 gap-1 shrink-0"
                                                onClick={() => handleRemoveDocFromEditing(docPath)}
                                                title="Unlink this document from requisition"
                                            >
                                                <Unlink className="h-3 w-3" />
                                                <span className="hidden sm:inline">Unlink</span>
                                            </Button>
                                        </div>
                                    )
                                })
                            ) : <p className="text-xs text-center text-muted-foreground p-2">No documents attached.</p>}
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
                          variant={approvalMode === "ALREADY_APPROVED" ? "default" : "outline"}
                          className={cn(
                            "text-xs font-semibold h-9",
                            approvalMode === "ALREADY_APPROVED" &&
                              "bg-emerald-600 hover:bg-emerald-700 text-white",
                            !canApproveRequisitions && "opacity-60 cursor-not-allowed"
                          )}
                          onClick={() => {
                            if (!canApproveRequisitions) {
                              toast({
                                title: "Permission Denied",
                                description: "Your role does not have permission to approve purchase orders & requisitions.",
                                variant: "destructive",
                              });
                              return;
                            }
                            setApprovalMode("ALREADY_APPROVED");
                          }}
                        >
                          <CheckCircle className="h-3.5 w-3.5 mr-1" />
                          Already Approved by Admin
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={approvalMode === "PENDING_APPROVAL" ? "default" : "outline"}
                          className={cn(
                            "text-xs font-semibold h-9",
                            approvalMode === "PENDING_APPROVAL" &&
                              "bg-amber-600 hover:bg-amber-700 text-white"
                          )}
                          onClick={() => setApprovalMode("PENDING_APPROVAL")}
                        >
                          <Clock className="h-3.5 w-3.5 mr-1" />
                          Pending Admin Approval
                        </Button>
                      </div>

                      {approvalMode === "ALREADY_APPROVED" ? (
                        <div className="space-y-2 pt-2 border-t">
                          <Label
                            htmlFor="req-modal-approved-by"
                            className="font-semibold text-xs flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"
                          >
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                            Approved By (Admin / Authority Verbal Approval) *
                          </Label>
                          <Select
                            value={approvedById || "NONE"}
                            onValueChange={(val) => {
                              setApprovedById(val === "NONE" ? "" : val);
                            }}
                          >
                            <SelectTrigger id="req-modal-approved-by" className="bg-background h-9 text-xs">
                              <SelectValue placeholder="Select Manager / Authority..." />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="NONE" className="italic text-muted-foreground text-xs">-- Nobody --</SelectItem>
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
                              {users.find((u) => u.id === approvedById)?.name || "Nobody"}{" "}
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
                            This request will be created as pending admin approval. You can inform the authority to approve it before fulfillment.
                          </p>
                        </div>
                      )}
                    </div>
                </div>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsRequisitionDialogOpen(false)}>Cancel</Button>
                </div>
                <Button onClick={handleSaveRequisition}>Save Requisition</Button>
            </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      
      <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
          <DialogContent>
              <DialogHeader>
                <div className="flex justify-between items-center">
                    <DialogTitle>Add/Edit Requisition Item</DialogTitle>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => { setIsItemDialogOpen(false); setIsSheetModalOpen(true); }} className="bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800" title="Paste multiple items via Sheet"><FileSpreadsheet className="mr-0 lg:mr-2 h-4 w-4 text-emerald-600" /><span className="hidden lg:inline">Sheet (Paste)</span></Button>
                        <Button variant="outline" size="sm" onClick={handleExportTemplate} title="Export CSV Template"><Download className="mr-0 lg:mr-2 h-4 w-4" /><span className="hidden lg:inline">Template</span></Button>
                        <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} title="Import Items CSV"><Import className="mr-0 lg:mr-2 h-4 w-4" /><span className="hidden lg:inline">Import</span></Button>
                        <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                    </div>
                </div>
              </DialogHeader>
              {editingItem && (
                  <div className="space-y-4 py-4">
                       <div className="flex items-center space-x-2">
                          <input type="radio" id="from-inventory-req" name="item-source-req" checked={!isManualItem} onChange={() => handleSetManualItem(false)} disabled={isManualSource} />
                          <Label htmlFor="from-inventory-req" className={cn(isManualSource && "text-muted-foreground")}>Select from Inventory</Label>
                          <input type="radio" id="manual-req" name="item-source-req" checked={isManualItem} onChange={() => handleSetManualItem(true)} disabled={isInventorySource} />
                          <Label htmlFor="manual-req" className={cn(isInventorySource && "text-muted-foreground")}>Add Manually</Label>
                      </div>

                      {!isManualItem ? (
                          <div className="space-y-2">
                              <Label>Inventory Item</Label>
                               <Popover open={inventoryPopover} onOpenChange={setInventoryPopover}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={inventoryPopover}
                                            className="w-full justify-between"
                                        >
                                            <span className="truncate">
                                                {editingItem.inventoryItemId
                                                    ? inventory.find(i => i.id === editingItem.inventoryItemId)?.name
                                                    : "Select an item..."}
                                            </span>
                                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <div className="p-2 border-b">
                                            <Input
                                                placeholder="Search inventory..."
                                                value={inventorySearch}
                                                onChange={(e) => setInventorySearch(e.target.value)}
                                                className="h-8"
                                            />
                                        </div>
                                        <ScrollArea className="h-64">
                                            <Accordion type="single" collapsible className="w-full">
                                                {inventoryCategories.map(category => {
                                                    const categoryItems = inventory.filter(item => 
                                                        item.inventoryCategoryId === category.id &&
                                                        (inventorySearch === '' || item.name.toLowerCase().includes(inventorySearch.toLowerCase()))
                                                    );

                                                    if (categoryItems.length === 0) return null;

                                                    return (
                                                        <AccordionItem value={category.id} key={category.id}>
                                                            <AccordionTrigger className="px-4 py-2 text-sm hover:no-underline">
                                                                {category.name}
                                                            </AccordionTrigger>
                                                            <AccordionContent>
                                                                <div className="flex flex-col">
                                                                    {categoryItems.map(item => (
                                                                        <Button
                                                                            key={item.id}
                                                                            variant="ghost"
                                                                            className="justify-start h-auto px-4 py-2 text-left"
                                                                            onClick={() => handleInventoryItemSelect(item.id)}
                                                                            disabled={item.quantity <= 0}
                                                                        >
                                                                            <div className="flex items-center gap-2">
                                                                                 <Check className={cn("h-4 w-4", editingItem?.inventoryItemId === item.id ? "opacity-100" : "opacity-0")}/>
                                                                                <div>
                                                                                    <p className={cn(item.quantity <= 0 ? "text-muted-foreground" : "")}>{item.name}</p>
                                                                                    <p className="text-xs text-muted-foreground">{item.quantity} in stock</p>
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
                                            {inventory.filter(item => inventorySearch !== '' && item.name.toLowerCase().includes(inventorySearch.toLowerCase())).length === 0 && inventorySearch !== '' && (
                                                <p className="p-4 text-sm text-center text-muted-foreground">No items found for "{inventorySearch}".</p>
                                            )}
                                        </ScrollArea>
                                    </PopoverContent>
                                </Popover>
                          </div>
                      ) : (
                          <>
                            <div className="space-y-2">
                                <Label htmlFor="item-name">Item Name</Label>
                                <Input id="item-name" value={editingItem.name} onChange={(e) => setEditingItem(p => p ? {...p, name: e.target.value} : null)} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="item-price">Unit Price ({activeRequestSymbol})</Label>
                                    <Input id="item-price" type="number" step="0.01" value={editingItem.price} onChange={handleUnitPriceChange} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="item-total-price">Total Price ({activeRequestSymbol})</Label>
                                    <Input id="item-total-price" type="number" step="0.01" value={itemTotalPrice} onChange={handleTotalPriceChange} />
                                </div>
                            </div>
                          </>
                      )}
                      
                      <div className="space-y-2">
                          <Label htmlFor="item-quantity">Quantity</Label>
                          <Input id="item-quantity" type="number" value={editingItem.quantity} onChange={handleQuantityChange} />
                      </div>
                  </div>
              )}
              <DialogFooter>
                  <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleSaveItem}>Save Item</Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>
      
      <DocumentUploadDialog
        isOpen={isUploadDialogOpen}
        onOpenChange={setIsUploadDialogOpen}
        jobOrder={uploadContext?.jobOrder}
        requisition={uploadContext?.requisition}
        onUploadComplete={handleUploadComplete}
        onUnlinkComplete={handleUnlinkComplete}
      />
      
        <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
            <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
            <DialogHeader>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <DialogTitle className="flex items-center gap-2 flex-wrap">
                        <span>Print Preview: Requisition</span>
                        {activeHistoryRecord && (
                            <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 text-xs font-medium">
                                Historical Snapshot • {format(new Date(activeHistoryRecord.date), "MMM d, yyyy h:mm a")}
                            </Badge>
                        )}
                    </DialogTitle>
                    {requisitionToPrint && (
                        <Button
                            type="button"
                            size="sm"
                            variant={isCompanionOpen ? "default" : "outline"}
                            onClick={() => setIsCompanionOpen(!isCompanionOpen)}
                            className={`h-7 px-2.5 text-xs font-semibold gap-1.5 shadow-xs transition-all ${
                                isCompanionOpen
                                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border-0'
                                    : 'border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300'
                            }`}
                        >
                            <Sparkles className="h-3.5 w-3.5 text-amber-500 animate-pulse" />
                            <span>{isCompanionOpen ? 'Hide Companion' : 'Document Companion'}</span>
                        </Button>
                    )}
                </div>
                <DialogDescription>
                    {activeHistoryRecord
                        ? `Viewing saved Requisition snapshot generated on ${format(new Date(activeHistoryRecord.date), "MMMM d, yyyy 'at' h:mm a")}. Edit options and click "Update This Snapshot" to update it, or re-download as PDF or Excel.`
                        : "Review the requisition before saving to Generated History, printing, or downloading."}
                </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3 py-1 border-b pb-3 max-h-[42vh] overflow-y-auto pr-1">
                {/* Saved Print Previews Switcher & Active Snapshot Edit Banner */}
                {requisitionToPrint && (() => {
                    const liveReq = requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint;
                    const savedList = [...(liveReq.generatedHistory || [])].sort(
                        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
                    );
                    if (savedList.length === 0 && !activeHistoryRecord) return null;
                    return (
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                    <History className="h-3.5 w-3.5 text-primary" />
                                    <span>Saved Print Previews ({savedList.length})</span>
                                </div>
                                {activeHistoryRecord && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-6 px-2 text-[11px] gap-1"
                                        onClick={() => handleOpenPrintDialog(liveReq)}
                                        title="Switch back to live requisition version"
                                    >
                                        <PlusCircle className="h-3 w-3" />
                                        Switch to Live Preview
                                    </Button>
                                )}
                            </div>
                            {savedList.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {savedList.map((rec) => {
                                        const isActive = activeHistoryRecord?.id === rec.id;
                                        return (
                                            <Button
                                                key={rec.id}
                                                type="button"
                                                size="sm"
                                                variant={isActive ? "default" : "outline"}
                                                className={`h-7 px-2.5 text-[11px] gap-1.5 ${
                                                    isActive
                                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                                        : 'bg-background hover:bg-muted'
                                                }`}
                                                onClick={() => handleReopenGeneratedRequestHistory(rec, liveReq)}
                                            >
                                                <span className="font-mono font-semibold">{rec.documentNumber || 'REQ'}</span>
                                                <span className="opacity-80">• {format(new Date(rec.date), "MMM d, h:mm a")}</span>
                                                {rec.isVendorMode && (
                                                    <span className="px-1 rounded bg-emerald-500/20 text-[9px] font-semibold">Vendor</span>
                                                )}
                                                {rec.hidePrices && (
                                                    <span className="px-1 rounded bg-sky-500/20 text-[9px] font-semibold">Request</span>
                                                )}
                                            </Button>
                                        );
                                    })}
                                </div>
                            )}
                            {activeHistoryRecord && (
                                <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-md border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-800">
                                    <div className="text-[11px] text-amber-900 dark:text-amber-200">
                                        <span className="font-bold">Editing Saved Preview:</span>{' '}
                                        {activeHistoryRecord.documentNumber || activeHistoryRecord.id} (Saved {format(new Date(activeHistoryRecord.date), 'MMM d, yyyy h:mm a')})
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={handleUpdateHistoryRecord}
                                        disabled={isSavingHistory}
                                        className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-xs"
                                    >
                                        {isSavingHistory ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                        <span>Save Updates to Snapshot</span>
                                    </Button>
                                </div>
                            )}
                        </div>
                    );
                })()}
                {/* Request Preview Companion Walkthrough */}
                {isCompanionOpen && requisitionToPrint && (
                    <RequestPreviewCompanion
                        isOpen={isCompanionOpen}
                        onClose={() => setIsCompanionOpen(false)}
                        documentType="Requisition"
                        request={requisitionToPrint}
                        selectedPrintCurrency={selectedPrintCurrency}
                        onCurrencyChange={setSelectedPrintCurrency}
                        splitPercentage={splitPercentage}
                        onSplitPercentageChange={setSplitPercentage}
                        headerStyle={printHeaderStyle}
                        hasHeaderBanner={Boolean(businessProfile?.headerBannerUrl)}
                        onHeaderStyleChange={setPrintHeaderStyle}
                        isRequestMode={isRequestMode}
                        onIsRequestModeChange={(val) => {
                            setIsRequestMode(val);
                            if (val) setIsVendorMode(false);
                        }}
                        isVendorMode={isVendorMode}
                        onIsVendorModeChange={(val) => {
                            setIsVendorMode(val);
                            if (val) setIsRequestMode(false);
                        }}
                        users={users}
                        loggedInUser={loggedInUser}
                        initiatorName={initiatorName}
                        initiatorEmail={initiatorEmail}
                        onInitiatorChange={(name, email) => {
                            setInitiatorName(name);
                            setInitiatorEmail(email);
                        }}
                        requesterSignatory={requesterSignatory}
                        requesterSignatoryTitle={requesterSignatoryTitle}
                        onRequesterSignatoryChange={(name, title) => {
                            setRequesterSignatory(name);
                            setRequesterSignatoryTitle(title);
                        }}
                        requesterSignerName={requesterSignerName}
                        requesterSignatureUrl={requesterSignatureUrl}
                        onRequesterSignerChange={(name, sigUrl) => {
                            setRequesterSignerName(name);
                            setRequesterSignatureUrl(sigUrl);
                        }}
                        reviewerSignatory={reviewerSignatory}
                        reviewerSignatoryTitle={reviewerSignatoryTitle}
                        onReviewerSignatoryChange={handleReviewerSignatoryUpdate}
                        reviewerSignerName={reviewerSignerName}
                        reviewerSignatureUrl={reviewerSignatureUrl}
                        onReviewerSignerChange={(name, sigUrl) => {
                            setReviewerSignerName(name);
                            setReviewerSignatureUrl(sigUrl);
                        }}
                        authorizerSignatory={authorizerSignatory}
                        authorizerSignatoryTitle={authorizerSignatoryTitle}
                        onAuthorizerSignatoryChange={handleAuthorizerSignatoryUpdate}
                        authorizerSignerName={authorizerSignerName}
                        authorizerSignatureUrl={authorizerSignatureUrl}
                        onAuthorizerSignerChange={(name, sigUrl) => {
                            setAuthorizerSignerName(name);
                            setAuthorizerSignatureUrl(sigUrl);
                        }}
                        receivedBySignatory={receivedBySignatory}
                        receivedBySignatoryTitle={receivedBySignatoryTitle}
                        onReceivedBySignatoryChange={handleReceivedBySignatoryUpdate}
                        receivedBySignerName={receivedBySignerName}
                        receivedBySignatureUrl={receivedBySignatureUrl}
                        onReceivedBySignerChange={(name, sigUrl) => {
                            setReceivedBySignerName(name);
                            setReceivedBySignatureUrl(sigUrl);
                        }}
                        mergeOptions={requestMergeOptions}
                        onMergeOptionsChange={setRequestMergeOptions}
                        paymentDocsCount={getRequestSupportingDocuments(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint).paymentDocs.length}
                        supplierDocsCount={getRequestSupportingDocuments(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint).supplierDocs.length}
                        poNumber={activePoNumber}
                        onPoNumberChange={handleUpdatePrintPoNumber}
                        isUploadingPayment={isUploadingPaymentDoc}
                        isUploadingSupplier={isUploadingSupplierDoc}
                        onUploadPaymentFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint, files, 'paymentMade')}
                        onUploadSupplierFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint, files, 'supplierReceipt')}
                        onSaveToHistory={activeHistoryRecord ? handleUpdateHistoryRecord : () => handleSaveToHistoryOnly(false)}
                        onDownloadPdf={handleGeneratePdf}
                        onDownloadExcel={handleGenerateExcel}
                        onPrint={handlePrintDocument}
                    />
                )}

                {!isCompanionOpen && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/40 text-xs">
                        <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                            <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>Need guidance? The Document Companion walks you through currency, split %, request mode, signatories & signatures step-by-step.</span>
                        </div>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setIsCompanionOpen(true)}
                            className="h-6 px-2 text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white font-medium shrink-0"
                        >
                            Start Companion
                        </Button>
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-muted/40 rounded-lg border">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">Currency Switcher:</span>
                        <Select value={selectedPrintCurrency} onValueChange={setSelectedPrintCurrency}>
                            <SelectTrigger className="h-8 w-44 text-xs font-medium">
                                <SelectValue placeholder="Display Currency" />
                            </SelectTrigger>
                            <SelectContent>
                                {SUPPORTED_CURRENCIES.map(curr => (
                                    <SelectItem key={curr.code} value={curr.code} className="text-xs">
                                        {curr.code} ({curr.symbol}) - {curr.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex items-center gap-2">
                        {requisitionToPrint && !requisitionToPrint.isStockRequisition && requisitionToPrint.jobOrderId !== 'FROM_STOCK' && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs gap-1.5 text-emerald-700 border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                                onClick={() => setReconcileModalReq(requisitionToPrint)}
                                title="Reconcile / Update Payment Date"
                            >
                                <CalendarCheck className="h-3.5 w-3.5" />
                                Reconcile Payment Date
                            </Button>
                        )}
                        {selectedPrintCurrency !== (requisitionToPrint?.currency || currency || 'NGN') && (
                            <div className="text-xs text-muted-foreground flex items-center gap-1.5 font-mono">
                                <span>Converted at:</span>
                                <span className="font-semibold text-foreground">
                                    1 {requisitionToPrint?.currency || currency || 'NGN'} = {printConversion.rate.toFixed(4)} {selectedPrintCurrency}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {requisitionToPrint && (
                    <RequestMergeDocumentsControls
                        documentLabel="Requisition"
                        request={requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint}
                        mergeOptions={requestMergeOptions}
                        onMergeOptionsChange={setRequestMergeOptions}
                        poNumber={activePoNumber}
                        onPoNumberChange={handleUpdatePrintPoNumber}
                        isSavingPo={isSavingPoNumber}
                        isUploadingPayment={isUploadingPaymentDoc}
                        isUploadingSupplier={isUploadingSupplierDoc}
                        onUploadPaymentFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint, files, 'paymentMade')}
                        onUploadSupplierFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint, files, 'supplierReceipt')}
                    />
                )}

                <div className="flex flex-wrap items-center gap-3 p-2.5 bg-amber-50/50 dark:bg-amber-950/20 rounded-lg border border-amber-200">
                    <div className="flex items-center gap-1.5">
                        <Percent className="h-4 w-4 text-amber-600" />
                        <Label htmlFor="req-split-pct-input" className="font-semibold text-xs whitespace-nowrap">
                            Split Rate & Total (%):
                        </Label>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1">
                            <Input
                                id="req-split-pct-input"
                                type="number"
                                min={1}
                                max={100}
                                value={splitPercentage}
                                onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    setSplitPercentage(isNaN(val) ? 100 : val);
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
                                    variant={splitPercentage === pct ? "default" : "outline"}
                                    className={`h-7 px-2 text-[11px] ${splitPercentage === pct ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''}`}
                                    onClick={() => setSplitPercentage(pct)}
                                >
                                    {pct}%
                                </Button>
                            ))}
                        </div>
                        {splitPercentage !== 100 && (
                            <Badge variant="outline" className="bg-amber-100 text-amber-900 border-amber-300 text-[11px] font-medium">
                                Document will show RATE {splitPercentage}% & TOTAL {splitPercentage}%
                            </Badge>
                        )}
                    </div>

                    {/* Header Design Selector */}
                    {businessProfile?.headerBannerUrl && (
                        <div className="flex items-center gap-3">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Header Design:</span>
                            <div className="flex items-center gap-3 text-xs">
                                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                                    <input
                                        type="radio"
                                        name="reqHeaderStyleOption"
                                        checked={printHeaderStyle === 'standard'}
                                        onChange={() => setPrintHeaderStyle('standard')}
                                        className="accent-emerald-600"
                                    />
                                    Option 1: Standard
                                </label>
                                <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                                    <input
                                        type="radio"
                                        name="reqHeaderStyleOption"
                                        checked={printHeaderStyle === 'banner'}
                                        onChange={() => setPrintHeaderStyle('banner')}
                                        className="accent-emerald-600"
                                    />
                                    Option 2: Letterhead Banner
                                </label>
                            </div>
                        </div>
                    )}
                    {/* Request Mode Toggle (Request from Client) */}
                    <div className="flex items-center gap-2 p-1.5 px-2.5 bg-blue-50/70 dark:bg-blue-950/20 rounded-md border border-blue-200 dark:border-blue-800">
                        <div className="flex items-center space-x-2">
                            <Switch
                                id="requisition-request-mode-switch"
                                checked={isRequestMode}
                                onCheckedChange={(val) => {
                                    setIsRequestMode(val);
                                    if (val) setIsVendorMode(false);
                                }}
                            />
                            <Label htmlFor="requisition-request-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-blue-900 dark:text-blue-200">
                                <ClipboardList className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                <span>Request Mode</span>
                            </Label>
                        </div>
                        {isRequestMode && (
                            <Badge variant="outline" className="bg-blue-100 text-blue-800 border-blue-300 text-[10px] font-medium hidden sm:inline-flex">
                                Hides pricing, Total Cost & Received By
                            </Badge>
                        )}
                    </div>
                    {/* Vendor Mode Toggle */}
                    <div className="flex items-center gap-2 p-1.5 px-2.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-md border border-emerald-200 dark:border-emerald-800">
                        <div className="flex items-center space-x-2">
                            <Switch
                                id="requisition-vendor-mode-switch"
                                checked={isVendorMode}
                                onCheckedChange={(val) => {
                                    setIsVendorMode(val);
                                    if (val) setIsRequestMode(false);
                                }}
                            />
                            <Label htmlFor="requisition-vendor-mode-switch" className="text-xs font-semibold cursor-pointer flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200">
                                <Store className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>Vendor Mode</span>
                            </Label>
                        </div>
                        {isVendorMode && (
                            <Badge variant="outline" className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-medium hidden sm:inline-flex">
                                Removes Balance Due &amp; Qty Stocked In
                            </Badge>
                        )}
                    </div>
                </div>

                <RequestStandardPoPanel
                    details={poStandardDetails}
                    onChange={setPoStandardDetails}
                    suppliers={suppliers}
                    businessProfile={businessProfile}
                    defaultCompanyTerms={businessProfile?.defaultPoTerms}
                    onSaveToRequest={!activeHistoryRecord ? handleSavePoDetailsToRequest : undefined}
                    onSaveAsDefaultTerms={handleSaveDefaultPoTerms}
                    isSavingPoDetails={isSavingPoDetails}
                    isSavingDefaultTerms={isSavingDefaultPoTerms}
                    isRequestMode={isRequestMode}
                />

                <RequestDocumentSignatoriesCard
                    users={users}
                    loggedInUser={loggedInUser}
                    isRequestMode={isRequestMode}
                    initiatorName={initiatorName}
                    initiatorEmail={initiatorEmail}
                    onInitiatorChange={(name, email) => {
                        setInitiatorName(name);
                        setInitiatorEmail(email);
                    }}
                    requesterSignatory={requesterSignatory}
                    requesterSignerName={requesterSignerName}
                    onRequesterSignatoryChange={(name, title) => {
                        setRequesterSignatory(name);
                        setRequesterSignatoryTitle(title);
                    }}
                    onRequesterSignerChange={(name, sigUrl) => {
                        setRequesterSignerName(name);
                        setRequesterSignatureUrl(sigUrl);
                    }}
                    reviewerSignatory={reviewerSignatory}
                    reviewerSignerName={reviewerSignerName}
                    onReviewerSignatoryChange={handleReviewerSignatoryUpdate}
                    onReviewerSignerChange={(name, sigUrl) => {
                        setReviewerSignerName(name);
                        setReviewerSignatureUrl(sigUrl);
                    }}
                    authorizerSignatory={authorizerSignatory}
                    authorizerSignerName={authorizerSignerName}
                    onAuthorizerSignatoryChange={handleAuthorizerSignatoryUpdate}
                    onAuthorizerSignerChange={(name, sigUrl) => {
                        setAuthorizerSignerName(name);
                        setAuthorizerSignatureUrl(sigUrl);
                    }}
                    receivedBySignatory={receivedBySignatory}
                    receivedBySignerName={receivedBySignerName}
                    onReceivedBySignatoryChange={handleReceivedBySignatoryUpdate}
                    onReceivedBySignerChange={(name, sigUrl) => {
                        setReceivedBySignerName(name);
                        setReceivedBySignatureUrl(sigUrl);
                    }}
                    canTriggerWorkflowActions={!activeHistoryRecord && canPerformSignatoryWorkflowAction(loggedInUser, currentUserRole)}
                />
            </div>

            <div className="flex-1 min-h-0">
                <ScrollArea className="h-full bg-secondary rounded-md p-4">
                <div className="flex flex-col items-center gap-6">
                    {requisitionToPrint && (
                        <>
                            <PrintableRequest 
                                ref={printRef} 
                                data={requisitionToPrint} 
                                type="Requisition" 
                                displayCurrency={selectedPrintCurrency}
                                conversionRate={printConversion.rate}
                                originalCurrency={requisitionToPrint.currency || currency || 'NGN'}
                                splitPercentage={splitPercentage}
                                headerStyle={printHeaderStyle}
                                isRequestMode={isRequestMode}
                                isVendorMode={isVendorMode}
                                initiatorName={initiatorName}
                                initiatorEmail={initiatorEmail}
                                requesterSignatory={requesterSignatory}
                                requesterSignatoryTitle={requesterSignatoryTitle}
                                requesterSignerName={requesterSignerName}
                                requesterSignatureUrl={requesterSignatureUrl}
                                reviewerSignatory={reviewerSignatory}
                                reviewerSignatoryTitle={reviewerSignatoryTitle}
                                reviewerSignerName={reviewerSignerName}
                                reviewerSignatureUrl={reviewerSignatureUrl}
                                reviewerDate={requisitionToPrint.reviewedAt || undefined}
                                authorizerSignatory={authorizerSignatory}
                                authorizerSignatoryTitle={authorizerSignatoryTitle}
                                authorizerSignerName={authorizerSignerName}
                                authorizerSignatureUrl={authorizerSignatureUrl}
                                receivedBySignatory={receivedBySignatory}
                                receivedBySignatoryTitle={receivedBySignatoryTitle}
                                receivedBySignerName={receivedBySignerName}
                                receivedBySignatureUrl={receivedBySignatureUrl}
                                vendorName={poStandardDetails.vendorName}
                                vendorAddress={poStandardDetails.vendorAddress}
                                shipToName={poStandardDetails.shipToName}
                                shipToAddress={poStandardDetails.shipToAddress}
                                quoteRefNumber={poStandardDetails.quoteRefNumber}
                                validityPeriod={poStandardDetails.validityPeriod}
                                vendorContactPerson={poStandardDetails.vendorContactPerson}
                                vendorPhone={poStandardDetails.vendorPhone}
                                vendorEmail={poStandardDetails.vendorEmail}
                                vendorCode={poStandardDetails.vendorCode}
                                termsAndConditions={poStandardDetails.termsAndConditions}
                                poDisplayMode={poStandardDetails.displayMode}
                            />
                            <RequestMergedPreviewSheets
                                isOpen={isPrintDialogOpen}
                                request={requests.find(r => r.id === requisitionToPrint.id) || requisitionToPrint}
                                mergeOptions={requestMergeOptions}
                                businessId={loggedInUser?.businessId}
                                documentLabel="Requisition"
                            />
                        </>
                    )}
                </div>
                </ScrollArea>
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                    {activeHistoryRecord ? (
                        <>
                            <Button
                                variant="default"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
                                onClick={handleUpdateHistoryRecord}
                                disabled={isSavingHistory}
                                title="Update this exact saved Requisition print preview in Generated History"
                            >
                                {isSavingHistory ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                <span>Update This Snapshot</span>
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => handleSaveToHistoryOnly(true)}
                                disabled={isSavingHistory}
                                title="Save modified preview as a separate new history entry"
                                className="text-xs"
                            >
                                <History className="mr-1.5 h-3.5 w-3.5 text-muted-foreground" />
                                Save as New Copy
                            </Button>
                        </>
                    ) : (
                        <Button
                            variant="secondary"
                            onClick={() => handleSaveToHistoryOnly(false)}
                            disabled={isSavingHistory}
                            title="Save snapshot to Generated History"
                        >
                            {isSavingHistory ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                            Save to History
                        </Button>
                    )}
                    <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel} title="Download Excel">
                        {isGeneratingExcel ? <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-0 lg:mr-2 h-4 w-4"/>}
                        <span className="hidden lg:inline">Download Excel</span>
                    </Button>
                </div>
                <div className="flex gap-2">
                    <Button variant="secondary" onClick={handlePrintDocument} disabled={isPreparingMergePrint} title="Print Document">
                        {isPreparingMergePrint ? <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin text-emerald-600" /> : <Printer className="mr-0 lg:mr-2 h-4 w-4 text-emerald-600" />}
                        <span className="hidden lg:inline">
                            {isPreparingMergePrint
                                ? 'Preparing...'
                                : (requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt)
                                    ? 'Print Merged'
                                    : 'Print'}
                        </span>
                    </Button>
                    <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf || isPreparingMergePrint} title="Download PDF">
                        {isGeneratingPdf ? <Loader2 className="mr-0 lg:mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-0 lg:mr-2 h-4 w-4"/>}
                        <span className="hidden lg:inline">
                            {isGeneratingPdf
                                ? 'Generating...'
                                : (requestMergeOptions.paymentMade || requestMergeOptions.supplierReceipt)
                                    ? 'Download Merged PDF'
                                    : 'Download PDF'}
                        </span>
                    </Button>
                </div>
            </DialogFooter>
            </DialogContent>
      </Dialog>
      
      <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
           <DialogContent className="max-w-2xl">
              <DialogHeader>
                  <div className="flex items-center gap-2">
                      <DialogTitle>Requisition Details</DialogTitle>
                      {requestToPreview?.isMerged && (
                          <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs">
                              Merged
                          </Badge>
                      )}
                      <Badge variant="outline" className="font-mono text-xs font-semibold">
                          {requestToPreview?.currency || currency || 'NGN'}
                      </Badge>
                  </div>
                  <DialogDescription>
                       Preview of request #{requestToPreview?.purchaseOrderNumber || requestToPreview?.id.substring(0, 5)}...
                  </DialogDescription>
              </DialogHeader>
              {requestToPreview && (() => {
                  const previewRequestCurrency = requestToPreview.currency || currency || 'NGN';
                  const previewRequestSymbol = getCurrencySymbol(previewRequestCurrency);
                  return (
              <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto">
                  <div className="space-y-1">
                      <h4 className="font-semibold text-sm">Description</h4>
                      <p className="text-sm text-muted-foreground">{requestToPreview.description || "N/A"}</p>
                  </div>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                            <span className="font-semibold">Requested By:</span> {requestToPreview.requestedById ? (users.find(u => u.id === requestToPreview.requestedById)?.name || 'Nobody') : 'Nobody'}
                        </div>
                        {requestToPreview.createdBy && requestToPreview.createdBy !== requestToPreview.requestedById && (
                            <div>
                                <span className="font-semibold">Created By:</span> {users.find(u => u.id === requestToPreview.createdBy)?.name || 'N/A'}
                            </div>
                        )}
                      <div><span className="font-semibold">Date:</span> {requestToPreview.date ? (() => { try { return format(new Date(requestToPreview.date), 'PPP'); } catch { return String(requestToPreview.date); } })() : '—'}</div>
                      {(() => {
                          const reviewerName =
                            requestToPreview.reviewedByName ||
                            (requestToPreview.reviewedById ? users.find(u => u.id === requestToPreview.reviewedById)?.name : null) ||
                            'Pending';
                          const approverUser = requestToPreview.approvedById ? users.find(u => u.id === requestToPreview.approvedById) : null;
                          const isApprovedOrDone = requestToPreview.status === 'Approved' || requestToPreview.status === 'Completed' || Boolean((requestToPreview as any).isTreated);
                          const finalApproverDisplay = approverUser?.name || (isApprovedOrDone ? 'Approved' : 'Pending');

                          return (
                            <>
                              <div>
                                <span className="font-semibold">Reviewed By:</span> {reviewerName}
                              </div>
                              <div>
                                <span className="font-semibold">Approved By:</span> {finalApproverDisplay}
                              </div>
                            </>
                          );
                      })()}
                      {(requestToPreview.receivedByName || requestToPreview.receivedById) && (
                        <div>
                            <span className="font-semibold">Received By:</span> {requestToPreview.receivedByName || users.find(u => u.id === requestToPreview.receivedById)?.name || '—'}
                        </div>
                      )}
                      <div><span className="font-semibold">Status:</span> <Badge variant={requestToPreview.status === 'Approved' ? 'default' : requestToPreview.status === 'Rejected' ? 'destructive' : 'secondary'}>{requestToPreview.status}</Badge></div>
                      {requestToPreview.returnedForReviewReason && (
                        <div className="col-span-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                          <span className="font-semibold">Returned for Re-Review{requestToPreview.returnedByName ? ` by ${requestToPreview.returnedByName}` : ''}:</span>{' '}
                          {requestToPreview.returnedForReviewReason}
                        </div>
                      )}
                      {requestToPreview.cancelledReason && (
                        <div className="col-span-2 rounded border border-red-300 bg-red-50 p-2 text-xs text-red-900">
                          <span className="font-semibold">Cancelled{requestToPreview.cancelledByName ? ` by ${requestToPreview.cancelledByName}` : ''}:</span>{' '}
                          {requestToPreview.cancelledReason}
                        </div>
                      )}
                      <div><span className="font-semibold">Vendor:</span> {(requestToPreview.requestAssociation === 'FROM_STOCK' || requestToPreview.jobOrderId === 'FROM_STOCK' || Boolean(requestToPreview.isStockRequisition)) ? "Internal Store" : (requestToPreview.vendorName || "—")}</div>
                      {canViewFinancials && (
                        <div>
                          <span className="font-semibold">Total Cost:</span>{" "}
                          {(requestToPreview.requestAssociation === 'FROM_STOCK' || requestToPreview.jobOrderId === 'FROM_STOCK' || Boolean(requestToPreview.isStockRequisition))
                            ? `${previewRequestSymbol}${((requestToPreview.totalCost && requestToPreview.totalCost > 0) ? requestToPreview.totalCost : (requestToPreview.items || []).reduce((sum, item) => {
                                const up = (item.price && item.price > 0)
                                  ? item.price
                                  : ((inventory || []).find(inv => inv.id === item.inventoryItemId || inv.name?.trim().toLowerCase() === item.name?.trim().toLowerCase())?.price || 0);
                                return sum + (item.quantity || 1) * up;
                              }, 0)).toFixed(2)} (Stock Valuation)`
                            : `${previewRequestSymbol}${(requestToPreview.totalCost || 0).toFixed(2)}`}
                        </div>
                      )}
                  </div>
                  <Separator />
                  {(() => {
                      const isForStock = requestToPreview.requestAssociation === 'FOR_STOCK' || requestToPreview.jobOrderId === 'FOR_STOCK' || Boolean(requestToPreview.isPurchaseForStock);
                      const isFromStock = !isForStock && (requestToPreview.requestAssociation === 'FROM_STOCK' || requestToPreview.jobOrderId === 'FROM_STOCK' || Boolean(requestToPreview.isStockRequisition));

                      return (
                          <div>
                              <h4 className="font-semibold text-sm mb-2">Items Requested</h4>
                              <Table>
                                  <TableHeader>
                                      <TableRow>
                                          <TableHead>Item</TableHead>
                                          <TableHead className="text-center">
                                              {isForStock || isFromStock ? "Qty Requested" : "Qty"}
                                          </TableHead>
                                          {isForStock && (
                                              <TableHead className="text-center font-semibold text-emerald-700 dark:text-emerald-400">
                                                  Qty Stocked In
                                              </TableHead>
                                          )}
                                          {isFromStock && (
                                              <TableHead className="text-center font-semibold text-blue-700 dark:text-blue-400">
                                                  Qty Issued
                                              </TableHead>
                                          )}
                                           {!canViewFinancials ? (
                                               <TableHead className="text-center">Status</TableHead>
                                           ) : isFromStock ? (
                                               <>
                                                   <TableHead className="text-center">Status</TableHead>
                                                   <TableHead className="text-right">Cost</TableHead>
                                               </>
                                           ) : (
                                               <>
                                                   <TableHead className="text-right">Unit Price</TableHead>
                                                   <TableHead className="text-right">Total</TableHead>
                                               </>
                                           )}
                                      </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                      {(requestToPreview.items || []).length === 0 ? (
                                          <TableRow>
                                              <TableCell colSpan={!canViewFinancials ? (isForStock || isFromStock ? 4 : 3) : (isForStock || isFromStock ? 5 : 4)} className="text-center text-xs text-muted-foreground py-3">
                                                  No individual item list attached (Direct Requisition: {requestToPreview.description || "N/A"})
                                              </TableCell>
                                          </TableRow>
                                      ) : (
                                          (requestToPreview.items || []).map(item => {
                                              const isStockedIn = Boolean(requestToPreview.isMovedToInventory || requestToPreview.status === 'Completed');
                                              const qtyStockedIn = isStockedIn ? (item.inspectedQuantity ?? item.utilizedQuantity ?? item.quantity) : 0;
                                              const isIssued = requestToPreview.status === 'Completed' || item.utilizedQuantity !== undefined;
                                              const qtyIssued = item.utilizedQuantity !== undefined ? item.utilizedQuantity : (requestToPreview.status === 'Completed' ? item.quantity : 0);

                                              return (
                                                  <TableRow key={item.id}>
                                                      <TableCell className="font-medium">{item.name}</TableCell>
                                                      <TableCell className="text-center font-mono font-medium">{item.quantity}</TableCell>
                                                      {isForStock && (
                                                          <TableCell className="text-center font-mono">
                                                              {isStockedIn ? (
                                                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                                                      {qtyStockedIn}
                                                                  </span>
                                                              ) : (
                                                                  <span className="text-muted-foreground text-xs font-medium">0 (Pending Intake)</span>
                                                              )}
                                                          </TableCell>
                                                      )}
                                                      {isFromStock && (
                                                          <TableCell className="text-center font-mono">
                                                              {isIssued && qtyIssued > 0 ? (
                                                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                                                                      {qtyIssued}
                                                                  </span>
                                                              ) : (
                                                                  <span className="text-muted-foreground text-xs font-medium">0 (Pending Release)</span>
                                                              )}
                                                          </TableCell>
                                                      )}
                                                       {!canViewFinancials ? (
                                                           <TableCell className="text-center">
                                                               <Badge
                                                                   variant={requestToPreview.status === 'Completed' ? 'default' : requestToPreview.status === 'Approved' ? 'secondary' : 'outline'}
                                                                   className={cn("text-[10px]", requestToPreview.status === 'Completed' && "bg-emerald-600 text-white")}
                                                               >
                                                                   {requestToPreview.status === 'Completed' ? (isFromStock ? 'Fully Issued' : 'Fulfilled') : requestToPreview.status === 'Approved' ? 'Approved' : 'Pending'}
                                                               </Badge>
                                                           </TableCell>
                                                       ) : isFromStock ? (
                                                           <>
                                                               <TableCell className="text-center">
                                                                  <div className="flex items-center justify-center gap-1 flex-wrap">
                                                                      <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-800 border-blue-300 font-medium">
                                                                          Utilized
                                                                      </Badge>
                                                                      {Boolean((item as any).returned) && (
                                                                          <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300 font-medium">
                                                                              Returned
                                                                          </Badge>
                                                                      )}
                                                                  </div>
                                                              </TableCell>
                                                               <TableCell className="text-right font-mono text-xs">
                                                                    {(() => {
                                                                        const up = (item.price && item.price > 0)
                                                                            ? item.price
                                                                            : ((inventory || []).find(inv => inv.id === item.inventoryItemId || inv.name?.trim().toLowerCase() === item.name?.trim().toLowerCase())?.price || 0);
                                                                        const lineTotal = (item.quantity || 1) * up;
                                                                        return (
                                                                            <>
                                                                                <span>{previewRequestSymbol}{lineTotal.toFixed(2)}</span>
                                                                                <span className="block text-[10px] text-muted-foreground font-sans">(From Stock)</span>
                                                                            </>
                                                                        );
                                                                    })()}
                                                                </TableCell>
                                                           </>
                                                       ) : (
                                                           <>
                                                               <TableCell className="text-right font-mono">
                                                                   {previewRequestSymbol}{(item.price || 0).toFixed(2)}
                                                               </TableCell>
                                                               <TableCell className="text-right font-mono font-semibold">
                                                                   {previewRequestSymbol}{((item.quantity || 1) * (item.price || 0)).toFixed(2)}
                                                               </TableCell>
                                                           </>
                                                       )}
                                                  </TableRow>
                                              );
                                          })
                                      )}
                                  </TableBody>
                              </Table>
                          </div>
                      );
                  })()}
                    {(canViewFinancials && requestToPreview.jobOrderId !== 'FROM_STOCK' && requestToPreview.payments && requestToPreview.payments.length > 0) && (
                    <>
                        <Separator />
                        <div>
                            <h4 className="font-semibold text-sm mb-2">Payment History</h4>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Method</TableHead>
                                        <TableHead className="text-right">Amount</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {(requestToPreview.payments || []).map(p => (
                                        <TableRow key={p.id}>
                                            <TableCell>{p.date ? (() => { try { return format(new Date(p.date), 'PPP'); } catch { return p.date; } })() : '—'}</TableCell>
                                            <TableCell>{p.method}</TableCell>
                                            <TableCell className="text-right">{previewRequestSymbol}{(p.amount || 0).toFixed(2)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                                <TableFooter>
                                    <TableRow>
                                        <TableCell colSpan={2} className="text-right font-semibold">Total Paid</TableCell>
                                        <TableCell className="text-right font-semibold">{previewRequestSymbol}{(requestToPreview.payments || []).reduce((acc, p) => acc + p.amount, 0).toFixed(2)}</TableCell>
                                    </TableRow>
                                </TableFooter>
                            </Table>
                        </div>
                    </>
                    )}
                   <Separator />
                   <RequestSupportingDocsSection
                     request={requests.find(r => r.id === requestToPreview.id) || requestToPreview}
                     isUploadingPayment={isUploadingPaymentDoc}
                     isUploadingSupplier={isUploadingSupplierDoc}
                     onUploadPaymentFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requestToPreview.id) || requestToPreview, files, 'paymentMade')}
                     onUploadSupplierFiles={(files) => handleUploadSupportingFiles(requests.find(r => r.id === requestToPreview.id) || requestToPreview, files, 'supplierReceipt')}
                     onPreviewDocs={handlePreviewMultipleDocuments}
                     onDeleteDoc={(docPath, category) => handleDeleteSupportingFile(requests.find(r => r.id === requestToPreview.id) || requestToPreview, docPath, category)}
                   />
                   <Separator />
                   <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm">Attached Documents</h4>
                          {requestToPreview.isFiled ? (
                            <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1">
                              <FolderCheck className="h-3 w-3 text-emerald-600" />
                              <span>Filed: {requestToPreview.filedFolderPath}</span>
                            </Badge>
                          ) : (requestToPreview.requestDocuments && requestToPreview.requestDocuments.length > 0) ? (
                            <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1">
                              <FolderUp className="h-3 w-3 text-amber-600" />
                              <span>Unfiled Documents</span>
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(requestToPreview.requestDocuments && requestToPreview.requestDocuments.length > 1) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1"
                              onClick={() => handlePreviewMultipleDocuments(requestToPreview.requestDocuments || [], 0)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Preview All ({requestToPreview.requestDocuments.length})</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1.5"
                            onClick={() => {
                              setIsPreviewDialogOpen(false);
                              setUploadContext({ requisition: requestToPreview });
                              setIsUploadDialogOpen(true);
                            }}
                          >
                            <FolderUp className="h-3.5 w-3.5 text-primary" />
                            <span>Upload & File / Link</span>
                          </Button>
                        </div>
                      </div>
                       {(requestToPreview.requestDocuments && requestToPreview.requestDocuments.length > 0) ? (
                          <div className="space-y-2">
                              {requestToPreview.requestDocuments.map((doc: DocumentReference | string, dIdx: number) => {
                                  const docPath = typeof doc === 'string' ? doc : doc.path;
                                  const fileName = docPath.split('/').pop() || docPath;
                                  return (
                                      <div key={docPath} className="flex items-center gap-2">
                                          <Button variant="outline" className="flex-1 justify-start truncate" onClick={() => handlePreviewMultipleDocuments(requestToPreview.requestDocuments || [], dIdx)}>
                                              <Paperclip className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                                              <span className="truncate">{fileName}</span>
                                          </Button>
                                          <Button
                                              type="button"
                                              variant="ghost"
                                              size="sm"
                                              className="text-destructive hover:bg-destructive/10 hover:text-destructive h-9 px-2.5 gap-1 shrink-0"
                                              title="Unlink this document from this requisition"
                                              onClick={() => handleUnlinkDocumentFromRequisition(requestToPreview.id, docPath)}
                                          >
                                              <Unlink className="h-4 w-4" />
                                              <span className="text-xs">Unlink</span>
                                          </Button>
                                      </div>
                                  )
                              })}
                          </div>
                       ) : (
                          <p className="text-sm text-muted-foreground">No documents attached.</p>
                      )}
                   </div>

                   <Separator />
                   <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <History className="h-4 w-4 text-primary" />
                          <h4 className="font-semibold text-sm">Generated Documents History</h4>
                          <Badge variant="secondary" className="text-xs">
                            {(requestToPreview.generatedHistory || []).length}
                          </Badge>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1.5"
                          onClick={() => {
                            setIsPreviewDialogOpen(false);
                            handleOpenPrintDialog(requestToPreview);
                          }}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Generate / Print</span>
                        </Button>
                      </div>

                      {(requestToPreview.generatedHistory || []).length > 0 ? (
                        <div className="space-y-2">
                          {[...(requestToPreview.generatedHistory || [])]
                            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                            .map((rec, idx) => (
                              <div
                                key={rec.id || idx}
                                className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-lg border bg-muted/30 hover:bg-muted/50 gap-2 transition-colors"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-mono font-semibold text-foreground">
                                      {rec.documentNumber || `REQ-${requestToPreview.id.substring(0, 8)}`}
                                    </span>
                                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                      {rec.type || 'Requisition'}
                                    </Badge>
                                    {rec.splitPercentage && (
                                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-900 border-amber-300 font-bold dark:bg-amber-950/40 dark:text-amber-300">
                                        {rec.splitPercentage}% Split
                                      </Badge>
                                    )}
                                    {rec.action && (
                                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
                                        {rec.action}
                                      </Badge>
                                    )}
                                    {(rec.mergedAttachments?.paymentMade || rec.mergedAttachments?.supplierReceipt) && (
                                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300">
                                        Merged
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                                    <span>Generated on <strong className="text-foreground">{format(new Date(rec.date), "MMM d, yyyy 'at' h:mm a")}</strong></span>
                                    {rec.generatedByName && (
                                      <>
                                        <span>•</span>
                                        <span>By: <strong className="text-foreground">{rec.generatedByName}</strong></span>
                                      </>
                                    )}
                                    {rec.displayCurrency && (
                                      <>
                                        <span>•</span>
                                        <span>Currency: <strong className="text-foreground">{rec.displayCurrency}</strong></span>
                                      </>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {(rec.items || []).map((it: any, iIdx: number) => (
                                      <Badge key={it.id || iIdx} variant="outline" className="text-[10px] bg-background font-normal">
                                        {it.name || it.description} <span className="font-semibold ml-1">(Qty: {it.quantity})</span>
                                      </Badge>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                  {rec.pdfUrl && (rec.mergedAttachments?.paymentMade || rec.mergedAttachments?.supplierReceipt) && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                                      onClick={() => window.open(rec.pdfUrl!, '_blank', 'noopener,noreferrer')}
                                      title="Open saved merged PDF packet"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                      <span>Open Merged PDF</span>
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="default"
                                    className="h-8 text-xs gap-1.5"
                                    onClick={() => handleReopenGeneratedRequestHistory(rec, requestToPreview)}
                                    title="Preview snapshot and re-download PDF or Excel"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Preview & Re-Download</span>
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                    onClick={() => handleDeleteGeneratedRequestHistory(rec.id, requestToPreview.id)}
                                    title="Delete history entry"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground italic border border-dashed rounded-md p-3 text-center">
                          No generated document history yet. Open Print Preview to save a snapshot or generate a PDF/Excel.
                        </div>
                      )}
                   </div>
              </div>
              );})()}
              {requestToPreview && (() => {
                const previewStage = getRequisitionWorkflowTab(requestToPreview);
                return (
                <DialogFooter className="mt-4 pt-3 border-t flex flex-wrap flex-row items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {previewStage === 'request' && (
                      <Button
                        type="button"
                        size="sm"
                        className="gap-1.5 bg-sky-600 hover:bg-sky-700 text-white"
                        onClick={() => setReviewActionModal({ request: requestToPreview, mode: "move_to_review" })}
                      >
                        <Send className="w-4 h-4" />
                        Move for Review
                      </Button>
                    )}
                    {previewStage === 'review' && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                          onClick={() => setReviewActionModal({ request: requestToPreview, mode: "move_to_approval" })}
                        >
                          <UserCheck className="w-4 h-4" />
                          Move for Approval
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="gap-1.5"
                          onClick={() => setReviewActionModal({ request: requestToPreview, mode: "cancel_request" })}
                        >
                          <XCircle className="w-4 h-4" />
                          Cancel Request
                        </Button>
                      </>
                    )}
                    {previewStage === 'pending_approval' && (
                      <>
                        {canPerformSignatoryWorkflowAction(loggedInUser, currentUserRole) && (
                          <Button
                            type="button"
                            size="sm"
                            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => handleQuickApproveRequisition(requestToPreview)}
                          >
                            <Check className="w-4 h-4" />
                            Approve
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="gap-1.5 border-amber-400 text-amber-800 hover:bg-amber-50"
                          onClick={() => setReviewActionModal({ request: requestToPreview, mode: "return_to_review" })}
                        >
                          <RotateCcw className="w-4 h-4 text-amber-600" />
                          Send Back to Review
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="gap-1.5"
                          onClick={() => setReviewActionModal({ request: requestToPreview, mode: "cancel_request" })}
                        >
                          <XCircle className="w-4 h-4" />
                          Cancel Request
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 border-blue-300 text-blue-700 bg-blue-50/60 hover:bg-blue-100 dark:bg-blue-950/30 font-semibold"
                      onClick={() => {
                        setIsPreviewDialogOpen(false);
                        handleGenerateRestockFromRequest(requestToPreview);
                      }}
                    >
                      <PackagePlus className="w-4 h-4 text-blue-600" />
                      Generate Restock Requisition
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 border-amber-300 text-amber-700 bg-amber-50/60 hover:bg-amber-100 dark:bg-amber-950/30 font-semibold"
                      onClick={() => {
                        setIsPreviewDialogOpen(false);
                        handleOpenPrintDialog(requestToPreview);
                      }}
                    >
                      <Printer className="w-4 h-4 text-amber-600" />
                      Print / Split Requisition
                    </Button>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPreviewDialogOpen(false)}
                  >
                    Close
                  </Button>
                </DialogFooter>
                );
              })()}
          </DialogContent>
      </Dialog>

      <RequisitionReviewActionModal
        isOpen={Boolean(reviewActionModal)}
        onClose={() => setReviewActionModal(null)}
        request={reviewActionModal?.request || null}
        mode={reviewActionModal?.mode || "move_to_review"}
        users={users}
        loggedInUser={loggedInUser}
        onConfirm={handleConfirmReviewModalAction}
      />

      <MultiDocumentPreviewModal
        isOpen={isDocPreviewOpen}
        onOpenChange={setIsDocPreviewOpen}
        files={previewFiles}
        initialIndex={previewFileIndex}
        title="Supporting Document Preview"
        zIndexClassName="z-[90]"
      />
        
        <Dialog open={isNewVendorDialogOpen} onOpenChange={setIsNewVendorDialogOpen}>
            <DialogContent>
            <form onSubmit={handleSaveNewVendor}>
                <DialogHeader>
                <DialogTitle>Create New Supplier</DialogTitle>
                <DialogDescription>Add a new supplier to your client base.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-name">Name</Label>
                    <Input id="new-vendor-name" name="name" defaultValue={newVendorName} required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-email">Email</Label>
                    <Input id="new-vendor-email" name="email" type="email" />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-phone">Phone</Label>
                    <Input id="new-vendor-phone" name="phone" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-contact">Contact Person</Label>
                        <Input id="new-vendor-contact" name="contactPerson" placeholder="e.g. John Doe" />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-vendor-code">Vendor No. / Code</Label>
                        <Input id="new-vendor-code" name="vendorCode" placeholder="e.g. VND-001" />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="new-vendor-address">Address</Label>
                    <Textarea id="new-vendor-address" name="address" placeholder="Vendor physical address..." />
                </div>
                </div>
                <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsNewVendorDialogOpen(false)}>Cancel</Button>
                <Button type="submit">Save Supplier</Button>
                </DialogFooter>
            </form>
            </DialogContent>
        </Dialog>

        <InventoryPosPickerModal
            isOpen={isInventoryPosOpen}
            onClose={() => setIsInventoryPosOpen(false)}
            onConfirm={handleConfirmPosPicks}
            title={
                (editingRequisition?.requestAssociation === 'FOR_STOCK' || editingRequisition?.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition?.isPurchaseForStock))
                    ? "Select Stock Items to Restock (POS)"
                    : "Select Requisition Items from Stock"
            }
            description={
                (editingRequisition?.requestAssociation === 'FOR_STOCK' || editingRequisition?.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition?.isPurchaseForStock))
                    ? "Browse warehouse inventory, switch between Grid and List POS view, and pick items with prices to restock."
                    : "Browse warehouse inventory, switch between Grid and List POS view, and pick items to issue from stock."
            }
            hidePrice={
                editingRequisition?.requestAssociation === 'FROM_STOCK' || editingRequisition?.jobOrderId === 'FROM_STOCK' || Boolean(editingRequisition?.isStockRequisition)
            }
            isRestock={
                editingRequisition?.requestAssociation === 'FOR_STOCK' || editingRequisition?.jobOrderId === 'FOR_STOCK' || Boolean(editingRequisition?.isPurchaseForStock)
            }
            initialItems={editingRequisition?.items || []}
        />

        <SheetPasteModal
            isOpen={isSheetModalOpen}
            onClose={() => setIsSheetModalOpen(false)}
            onSave={handleSaveSheetItems}
            existingItems={(editingRequisition?.items || []).map((it, idx) => ({
                sn: String(idx + 1),
                description: it.name,
                unitPrice: it.price || 0,
                quantity: it.quantity || 1,
            }))}
            currency={activeRequestCurrency}
            title="Requisition Sheet Items (Spreadsheet Option)"
            description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row. Existing items are displayed so you can paste more below."
        />

        {/* Master PDF Dossier Compilation & Download Dialog */}
        <Dialog open={isGeneratingDossier} onOpenChange={(open) => {
          if (!open) {
            cancelDossierRef.current = true;
            setIsGeneratingDossier(false);
            setDossierResult(null);
          }
        }}>
          <DialogContent className="w-full max-w-md sm:max-w-md overflow-hidden p-6">
            <DialogHeader className="w-full min-w-0 text-left">
              <DialogTitle className="flex items-center gap-2 text-base min-w-0">
                {dossierResult ? (
                  <CheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
                ) : (
                  <FileDown className="h-5 w-5 text-red-600 animate-pulse shrink-0" />
                )}
                <span className="truncate">
                  {dossierResult ? "Report Dossier Ready" : "Compiling Report Dossier"}
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs break-words">
                {dossierResult 
                  ? "Report compiled and compressed successfully. Files have been downloaded directly to your device."
                  : "Compiling executive summary table, printable vouchers, and invoices with 90%+ JPEG compression."}
              </DialogDescription>
            </DialogHeader>

            {dossierResult ? (
              <div className="py-3 space-y-3.5 w-full">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">Fast Direct Download Complete</span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 rounded font-mono font-medium">90% Compressed</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2 bg-white dark:bg-card border rounded">
                      <span className="text-[10px] text-muted-foreground block font-sans">Compressed PDF</span>
                      <span className="font-bold text-foreground">{dossierResult.pdfSize}</span>
                    </div>
                    <div className="p-2 bg-white dark:bg-card border rounded">
                      <span className="text-[10px] text-muted-foreground block font-sans">Zipped Package (.zip)</span>
                      <span className="font-bold text-emerald-600">{dossierResult.zipSize}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Button
                    type="button"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-xs font-semibold h-9"
                    onClick={() => downloadBlob(dossierResult.zipBlob, dossierResult.zipFileName)}
                  >
                    <FileArchive className="h-4 w-4" />
                    Download Compressed ZIP ({dossierResult.zipSize})
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 text-xs font-semibold h-9"
                    onClick={() => downloadBlob(dossierResult.pdfBlob, dossierResult.pdfFileName)}
                  >
                    <FileDown className="h-4 w-4 text-red-600" />
                    Download PDF ({dossierResult.pdfSize})
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full gap-2 text-xs text-muted-foreground hover:text-foreground h-8"
                    onClick={handleUploadAndOpenViewer}
                    disabled={isUploadingToCloud}
                  >
                    {isUploadingToCloud ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}
                    Save to Cloud & Open in Web Viewer
                  </Button>
                </div>

                <DialogFooter className="pt-2 border-t">
                  <Button
                    type="button"
                    variant="default"
                    className="w-full"
                    onClick={() => {
                      setIsGeneratingDossier(false);
                      setDossierResult(null);
                    }}
                  >
                    Close
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <>
                <div className="py-4 space-y-4 w-full min-w-0 overflow-hidden">
                  <div className="flex justify-between items-center text-xs text-muted-foreground font-medium w-full min-w-0">
                    <span className="truncate">Progress ({dossierProgress.current} of {dossierProgress.total})</span>
                    <span className="font-mono font-bold text-foreground shrink-0">{dossierProgress.percent}%</span>
                  </div>
                  <Progress value={dossierProgress.percent} className="h-2.5 w-full" />
                  <p className="text-xs text-muted-foreground italic truncate block w-full min-w-0">
                    {dossierProgress.stepText}
                  </p>
                </div>

                <DialogFooter className="flex justify-between sm:justify-between items-center w-full min-w-0 gap-2">
                  <span className="text-[11px] text-muted-foreground truncate">Generating compressed file...</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      cancelDossierRef.current = true;
                      toast({ title: "Cancelling...", description: "Stopping dossier compilation." });
                    }}
                  >
                    Cancel
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* Invisible in-tree Container for rendering Master Executive Summary Table & Individual Vouchers */}
        <div 
          aria-hidden="true" 
          style={{ 
            position: 'fixed', 
            left: 0, 
            top: 0, 
            width: '210mm', 
            opacity: 0.001, 
            pointerEvents: 'none', 
            zIndex: -99999 
          }}
        >
          {/* 1. Master Executive Summary Table */}
          <div 
            ref={dossierSummaryRef} 
            className="bg-white text-slate-900 p-6 font-sans" 
            style={{ width: '210mm', minHeight: '297mm', boxSizing: 'border-box' }}
          >
            {/* Header */}
            <div className="border-b-2 border-slate-900 pb-3 mb-5">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 uppercase">
                    {businessProfile?.name || "Organization Workflow"}
                  </h1>
                  {businessProfile?.address && <p className="text-xs text-slate-600 mt-0.5">{businessProfile.address}</p>}
                  <p className="text-xs text-slate-500">
                    {[businessProfile?.email, businessProfile?.phone].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 text-[11px] font-bold tracking-wide uppercase bg-slate-900 text-white rounded">
                    Audit Dossier
                  </span>
                  <p className="text-xs font-semibold text-slate-700 mt-1">
                    Date: {format(new Date(), 'dd MMMM yyyy, HH:mm')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Prepared By: {loggedInUser?.name || "Authorized Officer"}
                  </p>
                </div>
              </div>
              <div className="mt-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Requisition & Operational Expenditure Master Schedule
                </h2>
                <p className="text-[11px] text-slate-500">
                  Executive summary table followed by official printable vouchers and attached vendor invoices/receipts.
                </p>
              </div>
            </div>

            {/* Financial KPI Summary Cards */}
            <div className="grid grid-cols-4 gap-2.5 mb-5">
              <div className="border border-slate-200 rounded p-2.5 bg-slate-50">
                <p className="text-[9.5px] font-semibold text-slate-500 uppercase">Total Requisitions</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{activeDossierRequisitions.length}</p>
              </div>
              <div className="border border-slate-200 rounded p-2.5 bg-slate-50">
                <p className="text-[9.5px] font-semibold text-slate-500 uppercase">Total Net Expenditure ({currency})</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  {currency}{dossierTotals.net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="border border-emerald-200 rounded p-2.5 bg-emerald-50/50">
                <p className="text-[9.5px] font-semibold text-emerald-700 uppercase">Total Paid ({currency})</p>
                <p className="text-base font-bold text-emerald-800 mt-0.5">
                  {currency}{dossierTotals.paid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="border border-amber-200 rounded p-2.5 bg-amber-50/50">
                <p className="text-[9.5px] font-semibold text-amber-700 uppercase">Total Balance Due ({currency})</p>
                <p className="text-base font-bold text-amber-900 mt-0.5">
                  {currency}{dossierTotals.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            {/* Table */}
            <div className="border border-slate-300 rounded overflow-hidden">
              <table className="w-full text-left text-[10px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 font-bold text-[9.5px] uppercase">
                    <th className="px-1.5 py-2 w-6 text-center">#</th>
                    <th className="px-1.5 py-2 whitespace-nowrap">PO / Ref No.</th>
                    <th className="px-1.5 py-2 whitespace-nowrap">Date</th>
                    <th className="px-1.5 py-2">Vendor / Payee</th>
                    <th className="px-1.5 py-2 whitespace-nowrap">Association</th>
                    <th className="px-1.5 py-2">Description</th>
                    <th className="px-1.5 py-2 text-right whitespace-nowrap">Net Total</th>
                    <th className="px-1.5 py-2 text-right whitespace-nowrap">Paid</th>
                    <th className="px-1.5 py-2 text-right whitespace-nowrap">Balance</th>
                    <th className="px-1.5 py-2 text-center whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {activeDossierRequisitions.map((req, idx) => {
                    const totalCost = Number(req.totalCost) || 0;
                    const pSum = (req.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
                    const totalPaid = pSum > 0 ? pSum : req.paymentStatus === 'Fully Paid' ? totalCost : 0;
                    const balDue = Math.max(0, totalCost - totalPaid);
                    const reqCurr = req.currency || currency || 'NGN';
                    const isForeign = reqCurr !== currency;
                    const convNet = convertToBaseCurrency(totalCost, reqCurr, currency, exchangeRates, req.exchangeRate);
                    const convPaid = convertToBaseCurrency(totalPaid, reqCurr, currency, exchangeRates, req.exchangeRate);
                    const convBalance = convertToBaseCurrency(balDue, reqCurr, currency, exchangeRates, req.exchangeRate);

                    let assoc = "General Exp.";
                    if (req.requestAssociation === 'NON_CURRENT_ASSET' || req.expenditureType === 'CAPEX') assoc = "CAPEX / Asset";
                    else if (req.requestAssociation === 'FROM_STOCK' || req.jobOrderId === 'FROM_STOCK') assoc = "From Stock";
                    else if (req.requestAssociation === 'FOR_STOCK' || req.jobOrderId === 'FOR_STOCK') assoc = "For Stock";

                    return (
                      <tr key={req.id} className={idx % 2 === 1 ? "bg-slate-50/50" : "bg-white"}>
                        <td className="px-1.5 py-1.5 text-center font-mono text-slate-400 text-[9px]">{idx + 1}</td>
                        <td className="px-1.5 py-1.5 font-mono font-bold text-slate-900 whitespace-nowrap">{req.purchaseOrderNumber || req.id.slice(0, 7).toUpperCase()}</td>
                        <td className="px-1.5 py-1.5 text-slate-600 whitespace-nowrap">{req.date ? (() => { try { return format(new Date(req.date), 'dd/MM/yyyy'); } catch { return req.date; } })() : '—'}</td>
                        <td className="px-1.5 py-1.5 font-medium text-slate-800 max-w-[85px] truncate">{req.vendorName || '—'}</td>
                        <td className="px-1.5 py-1.5 text-slate-600 whitespace-nowrap">{assoc}</td>
                        <td className="px-1.5 py-1.5 text-slate-600 max-w-[130px] truncate">{req.description || '—'}</td>
                        <td className="px-1.5 py-1.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                          <div>{reqCurr}{totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          {isForeign && (
                            <div className="text-[8px] text-slate-500 font-normal">
                              ≈ {currency}{convNet.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-emerald-700 whitespace-nowrap">
                          <div>{reqCurr}{totalPaid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          {isForeign && totalPaid > 0 && (
                            <div className="text-[8px] text-emerald-600 font-normal">
                              ≈ {currency}{convPaid.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-amber-700 whitespace-nowrap">
                          <div>{reqCurr}{balDue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                          {isForeign && (
                            <div className="text-[8px] text-amber-600 font-normal">
                              ≈ {currency}{convBalance.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          )}
                        </td>
                        <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                          <span className={`inline-block px-1.5 py-0.5 text-[9px] font-bold rounded whitespace-nowrap ${
                            req.paymentStatus === 'Fully Paid' ? 'bg-emerald-100 text-emerald-800' :
                            req.paymentStatus === 'Partially Paid' ? 'bg-amber-100 text-amber-800' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {req.paymentStatus || 'Unpaid'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 text-slate-900 border-t-2 border-slate-300 font-bold text-[10px]">
                    <td colSpan={6} className="px-1.5 py-2 text-right uppercase tracking-wider text-[9.5px]">Grand Totals:</td>
                    <td className="px-1.5 py-2 text-right font-mono whitespace-nowrap">{currency}{dossierTotals.net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-1.5 py-2 text-right font-mono text-emerald-800 whitespace-nowrap">{currency}{dossierTotals.paid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-1.5 py-2 text-right font-mono text-amber-900 whitespace-nowrap">{currency}{dossierTotals.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Footer signature notice */}
            <div className="mt-8 pt-4 border-t border-slate-200 flex justify-between text-xs text-slate-500">
              <div>
                <p className="font-semibold text-slate-700">Financial Audit & Internal Control Notice</p>
                <p className="text-[10px] text-slate-500">This document is generated automatically from active organizational records.</p>
              </div>
              <div className="text-right">
                <p className="border-b border-slate-400 w-40 mb-1 inline-block"></p>
                <p className="text-[10px] text-slate-600">Authorized Signature & Stamp</p>
              </div>
            </div>
          </div>

          {/* 2. Active Voucher for Requisition currently being processed */}
          <div style={{ width: '210mm', backgroundColor: '#ffffff' }}>
            {dossierActiveRequisition && (
              <PrintableRequest
                ref={dossierPrintRef}
                data={dossierActiveRequisition}
                type="Requisition"
                originalCurrency={dossierActiveRequisition.currency || currency || 'NGN'}
                splitPercentage={100}
              />
            )}
          </div>
        </div>

      {/* Delete Confirmation Modal for Single Requisition */}
      <AlertDialog open={!!requisitionToDelete} onOpenChange={(open) => { if (!open) setRequisitionToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move Requisition to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete Requisition <span className="font-semibold text-foreground">#{requisitionToDelete?.purchaseOrderNumber || requisitionToDelete?.id}</span> ({requisitionToDelete?.description})?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> This requisition will be moved to the <strong>Deleted Log</strong>. You can review or restore it at any time from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setRequisitionToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                if (requisitionToDelete) {
                  const id = requisitionToDelete.id;
                  setRequisitionToDelete(null);
                  await handleDeleteRequisition(id);
                }
              }}
            >
              Confirm Delete (Move to Deleted Log)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Modal for Requisitions */}
      <AlertDialog open={!!bulkRequisitionsToDelete} onOpenChange={(open) => { if (!open) setBulkRequisitionsToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <AlertDialogTitle>Move {bulkRequisitionsToDelete?.length || 0} Requisitions to Deleted Log?</AlertDialogTitle>
            </div>
            <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p>
                Are you sure you want to delete the <span className="font-semibold text-foreground">{bulkRequisitionsToDelete?.length || 0} selected requisitions</span>?
              </p>
              <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                <strong>Safety Notice:</strong> All selected requisitions will be moved to the <strong>Deleted Log</strong>. You can review or restore them from the Deleted Log history.
              </p>
            </div>
          </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setBulkRequisitionsToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white font-medium"
              onClick={async () => {
                if (bulkRequisitionsToDelete) {
                  const ids = bulkRequisitionsToDelete;
                  setBulkRequisitionsToDelete(null);
                  await handleBulkDelete(ids);
                }
              }}
            >
              Confirm Bulk Delete ({bulkRequisitionsToDelete?.length || 0})
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
