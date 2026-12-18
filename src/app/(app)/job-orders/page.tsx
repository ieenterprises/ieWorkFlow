"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { format, isWithinInterval, startOfMonth, endOfMonth, differenceInDays, formatDistanceToNow, formatDistanceToNowStrict } from "date-fns";
import Papa from "papaparse";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Plus, PlusCircle, MoreHorizontal, Edit, Trash2, Printer, Eye, Truck, CheckCircle, CheckCircle2, ClipboardCheck, UploadCloud, Upload, GitMerge, Loader2, Link as LinkIcon, Paperclip, FolderOpen, DollarSign, Wrench, EyeOff, Edit2, Pencil, FileText, FileCheck, FileUp, CalendarIcon, Pin, PinOff, Repeat, MessageSquareWarning, Check, X, XCircle, FileSignature, CircleOff, Briefcase, FileDown, ChevronsUpDown, Search, Undo2, CornerUpLeft, Download, Import, ListChecks, RefreshCw, RotateCcw, FileSpreadsheet, MapPin, History, ArrowRight, ArrowLeft, Store, FolderCheck, FolderUp, Unlink, ExternalLink, Percent, CheckSquare, AlertCircle, AlertTriangle, Info, ShieldAlert, ShieldCheck, Building, Clock, Mail, Sparkles, FileArchive, ChevronDown, Database, Save, Boxes, ClipboardList, Send, UserCheck } from "lucide-react";
import { downloadBlob, createReportZip, formatBytes, compressImageToJpeg } from "@/lib/report-export-utils";
import { extractMaterialPriceCatalog, getItemPriceSuggestions, searchMaterialCatalog } from "@/lib/data-center-utils";
import { getJobWorkshopCountdown } from "@/lib/job-countdown-utils";
import { InventoryPosPickerModal, SelectedInventoryPick } from "@/components/inventory-pos-picker-modal";
import { MergeJobOrdersDialog } from "@/components/merge-job-orders-dialog";
import { useSettings } from "@/hooks/use-settings";
import { JobOrder, JobOrderItem, RentalCharge, DocumentReference, Request, RequestItem, InventoryItem, WorkshopStage, Complaint, Task, User, Payment, PaymentStatus, BankAccount, JobMovement, GeneratedDocumentRecord, Tax, getJobOrderPOs, ClientPurchaseOrderEntry, getClientDeliveryWaybills, getMovementWaybills, getSignedCustomerWaybills, buildAggregatedItemsForWaybills, getEffectiveItemCustomerDeliveredQty, getEffectiveItemCompletedQty, getEffectiveItemRemark, resolveCompletedItemRemark } from "@/lib/types";
import { mergePdfWithAttachments, printPdfBlob, combineUploadedFiles, inferDocumentMimeType, openLocalFileInNewTab } from "@/lib/pdf-merge-utils";
import { SignedWaybillUploadDialog } from "@/components/signed-waybill-upload-dialog";
import { MultiDocumentPreviewModal, PreviewableDocItem } from "@/components/multi-document-preview-modal";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { archiveAndSoftDelete } from "@/lib/deleted-log-utils";
import { collection, addDoc, updateDoc, deleteDoc, doc, runTransaction, query, where, getDocs, limit, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { uploadFile, getPublicUrl, deleteItem } from "@/lib/firebase-storage";
import { Progress } from "@/components/ui/progress";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { PrintableDocument } from "@/components/printable-document";
import { DocumentPreviewCompanion } from "@/components/document-preview-companion";
import { JobOrderFulfillmentCompanion } from "@/components/job-order-fulfillment-companion";
import { generateJobOrderNumber } from "@/lib/numbering";
import { isUserAdmin, canUserViewFinancials, executeUnmergeJobOrder } from "@/lib/merge-utils";
import { hasActionPermission } from "@/lib/permissions";
import { SUPPORTED_CURRENCIES, convertCurrency, getCurrencySymbol, getJobOrderTrueFinancials, convertToBaseCurrency } from "@/lib/currency";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DateRange } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandList, CommandItem } from "@/components/ui/command";
import { cn, sanitizeFirestoreData } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import jsPDF from 'jspdf';
import { PDFDocument } from 'pdf-lib';
import html2canvas from 'html2canvas';
import { renderElementToSmartJsPdf } from '@/lib/pdf-smart-slice';
import { generateWorkshopRegisterPdf, extractWorkshopRegisterRows } from '@/lib/generate-workshop-register-pdf';
import { printHtmlElement } from '@/lib/print-utils';
import { SmartDocumentPreviewContent } from '@/components/smart-document-preview';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { DocumentUploadDialog } from '@/components/document-upload-dialog';
import { Switch } from "@/components/ui/switch";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { JobStatusBadge } from "@/components/job-status-badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { RentalPeriodRatePicker } from "@/components/rental-period-rate-picker";
import { JobOrderHoverInsight } from "@/components/job-order-hover-insight";
import { useIsMobile } from "@/hooks/use-mobile";
import { SheetPasteModal, SheetItemResult } from "@/components/sheet-paste-modal";
import {
  RequisitionReviewActionModal,
  ReviewModalActionMode,
} from "@/components/requisition-review-action-modal";
import {
  moveJobOrderToReview,
  approveJobOrderInSequence,
} from "@/lib/request-signatory-actions";


const uid = () => `item_${Math.random().toString(36).substr(2, 9)}`;

const calculateRentalDaysFromDates = (start?: string, end?: string): number => {
    if (!start || !end) return 1;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
    const diffTime = e.getTime() - s.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(1, diffDays >= 0 ? diffDays + 1 : 1);
};

const EMPTY_JOB_ORDER: Partial<JobOrder> = {
    jobOrderNumber: '',
    customerId: '',
    customerName: '',
    description: '',
    generalRemark: '',
    date: new Date().toISOString(),
    deadline: new Date(new Date().setDate(new Date().getDate() + 7)).toISOString(), // Default to 1 week
    type: 'Order',
    currency: 'NGN',
    rentalDays: 1,
    rentalStartDate: new Date().toISOString().split('T')[0],
    rentalEndDate: new Date().toISOString().split('T')[0],
    rentalRatePerDay: 0,
    rentalCharges: [],
    status: 'Not Started',
    paymentStatus: 'Unpaid',
    payments: [],
    items: [],
    requestDocuments: [],
    finalCost: 0,
    discount: null,
    discountPercentage: null,
    vat: null,
    vatPercentage: null,
    otherTaxes: [],
    movements: [],
    generatedHistory: [],
    poNumber: '',
    poDocuments: [],
    customerRequestDocuments: [],
    contactPerson: '',
};

const EMPTY_JOB_ORDER_ITEM: JobOrderItem = {
    id: uid(),
    serialNumber: '1',
    partNumber: '',
    description: '',
    quantity: 1,
    remark: 'Pending',
    price: 0,
    rentalDays: 1,
};

const EMPTY_PAYMENT: Payment = {
    id: uid(),
    amount: 0,
    date: new Date().toISOString(),
    method: 'Cash',
}

const EMPTY_TASK: Partial<Task> = {
  description: "",
  assignedToIds: [],
  dueDate: new Date(new Date().setDate(new Date().getDate() + 1)).toISOString().split('T')[0],
  status: "Pending",
};


const JobTypeBadge = ({ type }: { type: JobOrder['type'] }) => {
    const isRental = type === 'Rental';
    const label = isRental ? 'Rental Order' : 'Non-Rental Order';
    const Icon = isRental ? Truck : Briefcase;

    return (
        <Badge variant="secondary" className="flex items-center gap-1.5 font-medium">
            <Icon className="h-3 w-3" />
            {label}
        </Badge>
    );
};

const PaymentStatusBadge = ({ status }: { status: JobOrder['paymentStatus'] }) => {
    const variants: Record<JobOrder['paymentStatus'], { variant: "default" | "secondary" | "outline" | "destructive", label: string }> = {
        'Unpaid': { variant: 'destructive', label: 'Unpaid' },
        'Partially Paid': { variant: 'secondary', label: 'Partial' },
        'Fully Paid': { variant: 'default', label: 'Paid' },
    };
    const { variant, label } = variants[status] || variants['Unpaid'];
    return <Badge variant={variant}>{label}</Badge>;
};

const isJobPendingRequestUpload = (j: JobOrder): boolean => {
    if (j.workflowStage === 'cancelled') return false;
    const hasCustomerReq = Array.isArray(j.customerRequestDocuments) && j.customerRequestDocuments.length > 0;
    const hasReqDocs = Array.isArray(j.requestDocuments) && j.requestDocuments.length > 0;
    return !hasCustomerReq && !hasReqDocs;
};

const isJobPendingPo = (j: JobOrder): boolean => {
    if (j.workflowStage === 'cancelled' || j.poBypass?.bypassed) return false;
    const hasPoDocs = Array.isArray(j.poDocuments) && j.poDocuments.length > 0;
    const hasPoNumber = getJobOrderPOs(j).some(p => Boolean(p.poNumber && p.poNumber.trim().length > 0));
    return !hasPoDocs || !hasPoNumber;
};

type JobOrderTabFilter = 'all' | 'job_order' | 'in_review' | 'in_progress' | 'pending_request' | 'pending_po' | 'completed' | 'rented' | 'returned' | 'unpaid' | 'partially_paid' | 'paid' | 'finished';

export default function JobOrdersPage() {
    const { jobOrders, setJobOrders, customers, addCustomer, loggedInUser, requests, currency, exchangeRates, users, paymentTypes, setRequests, complaints, addComplaint, updateComplaint, workshopSettings, inventory, inventoryCategories, tasks, addTask, updateTask, businessProfile, taxes, departments, jobOrdersNotificationCount } = useSettings();
    const { toast } = useToast();
    const isMobile = useIsMobile();
    const [selectedJobOrder, setSelectedJobOrder] = useState<JobOrder | null>(null);
    const [jobOrderToDelete, setJobOrderToDelete] = useState<JobOrder | null>(null);
    const [isJobOrderDialogOpen, setIsJobOrderDialogOpen] = useState(false);
    const [editingJobOrder, setEditingJobOrder] = useState<Partial<JobOrder> | null>(null);

    const activeJobCurrency = editingJobOrder?.currency || currency || 'NGN';
    const activeJobSymbol = getCurrencySymbol(activeJobCurrency);

    const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<JobOrderItem | null>(null);
    const [isManualItem, setIsManualItem] = useState(true);
    const [inventoryPopoverOpen, setInventoryPopoverOpen] = useState(false);
    const [inventorySearch, setInventorySearch] = useState("");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDirectAmount, setIsDirectAmount] = useState(false);
    const [isInventoryPosOpen, setIsInventoryPosOpen] = useState(false);
    const [isSheetModalOpen, setIsSheetModalOpen] = useState(false);

    // Data Center Material Price Intelligence
    const staffNamesList = useMemo(() => {
        const names = new Set<string>();
        (users || []).forEach((u) => {
            if (u.name) names.add(u.name.trim());
            if ((u as any).displayName) names.add((u as any).displayName.trim());
        });
        (requests || []).forEach((r) => {
            if (r.requesterName) names.add(r.requesterName.trim());
            if (r.receivedByName) names.add(r.receivedByName.trim());
        });
        return Array.from(names);
    }, [users, requests]);

    const dataCenterCatalog = useMemo(() => {
        let excluded: string[] = [];
        if (typeof window !== "undefined") {
            try {
                const stored = localStorage.getItem("data_center_excluded_items");
                if (stored) excluded = JSON.parse(stored);
            } catch {}
        }
        return extractMaterialPriceCatalog(jobOrders, requests, currency, exchangeRates, {
            excludeStaffAndPayroll: true,
            staffNamesList,
            customExcludedKeys: excluded,
        });
    }, [jobOrders, requests, currency, exchangeRates, staffNamesList]);

    const currentCustomerName = useMemo(() => {
        if (!editingJobOrder) return '';
        return (customers || []).find(c => c.id === editingJobOrder.customerId)?.name || editingJobOrder.customerName || '';
    }, [editingJobOrder, customers]);

    const itemPriceSuggestions = useMemo(() => {
        if (!editingItem?.description || editingItem.description.trim().length < 2) return null;
        return getItemPriceSuggestions(dataCenterCatalog, editingItem.description, currentCustomerName);
    }, [dataCenterCatalog, editingItem?.description, currentCustomerName]);

    const matchingCatalogSuggestions = useMemo(() => {
        const query = (editingItem?.description || '').trim();
        if (query.length < 2) return [];
        const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
        const normQuery = norm(query);
        return searchMaterialCatalog(dataCenterCatalog, query)
            .filter(sug => norm(sug.displayName) !== normQuery)
            .slice(0, 4);
    }, [dataCenterCatalog, editingItem?.description]);
    
    const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
    const [jobForUpload, setJobForUpload] = useState<JobOrder | null>(null);
    const poFileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingPo, setIsUploadingPo] = useState(false);
    const customerRequestFileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingCustomerRequest, setIsUploadingCustomerRequest] = useState(false);
    const modalRequestFileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingModalRequest, setIsUploadingModalRequest] = useState(false);
    const modalPoFileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingModalPo, setIsUploadingModalPo] = useState(false);
    
    const [documentUrls, setDocumentUrls] = useState<Record<string, string>>({});
    
    const [requestDetailsOpen, setRequestDetailsOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState<(Request & { requesterName?: string; usedCost?: number }) | null>(null);

    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    const [documentToPrint, setDocumentToPrint] = useState<{ jobOrder: JobOrder; type: 'List' | 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice'; items: JobOrderItem[]; recipientType?: 'Customer' | 'Partner'; recipientName?: string; recipientAddress?: string; remark?: string; generatedDate?: string } | null>(null);
    const [selectedPrintCurrency, setSelectedPrintCurrency] = useState<string>('');
    const [customInvoiceNumber, setCustomInvoiceNumber] = useState('');
    const [customContactPerson, setCustomContactPerson] = useState('');
    const [selectedBankIds, setSelectedBankIds] = useState<Set<string>>(new Set());
    const [selectedTaxIds, setSelectedTaxIds] = useState<Set<string>>(new Set());
    const [selectedPrintItemIds, setSelectedPrintItemIds] = useState<Set<string>>(new Set());
    const [hidePricesInQuote, setHidePricesInQuote] = useState(false);
    const [splitPercentage, setSplitPercentage] = useState<number>(100);
    const [selectedPoIndex, setSelectedPoIndex] = useState<number>(0);
    const [selectedPoSuffix, setSelectedPoSuffix] = useState<string>('');
    const [activePoNumber, setActivePoNumber] = useState<string>('');
    const [selectedWaybillTrancheIds, setSelectedWaybillTrancheIds] = useState<string[]>([]);
    const selectedWaybillTrancheId = selectedWaybillTrancheIds[0] || null;
    const [selectedWaybillTrancheSuffix, setSelectedWaybillTrancheSuffix] = useState<string>('');
    const [activeWaybillNumber, setActiveWaybillNumber] = useState<string>('');
    const [activeWaybillDate, setActiveWaybillDate] = useState<string>('');
    const [authorizedSignatory, setAuthorizedSignatory] = useState<string>('');
    const [authorizedSignatoryTitle, setAuthorizedSignatoryTitle] = useState<string>('');
    const [signerName, setSignerName] = useState<string>('');
    const [signerSignatureUrl, setSignerSignatureUrl] = useState<string>('');
    const [includeCustomerContactPerson, setIncludeCustomerContactPerson] = useState<boolean>(false);
    const [customerSignatory, setCustomerSignatory] = useState<string>('');
    const [initiatorName, setInitiatorName] = useState<string>('');
    const [initiatorEmail, setInitiatorEmail] = useState<string>('');
    const [initiatorPortfolio, setInitiatorPortfolio] = useState<string>('');
    const [showSortCode, setShowSortCode] = useState(false);
    const [showSwiftCode, setShowSwiftCode] = useState(false);
    const [showCorrespondingBank, setShowCorrespondingBank] = useState(false);
    const [paymentTerms, setPaymentTerms] = useState('');
    const [hideInvoicePaymentStatus, setHideInvoicePaymentStatus] = useState<boolean>(true);
    const [hideRentalTotal, setHideRentalTotal] = useState<boolean>(false);
    const [activeHistoryRecord, setActiveHistoryRecord] = useState<GeneratedDocumentRecord | null>(null);
    const [sessionHistoryId, setSessionHistoryId] = useState<string | null>(null);
    const [printDiscountPercentage, setPrintDiscountPercentage] = useState<number | null>(null);
    const [printDiscountAmount, setPrintDiscountAmount] = useState<number | null>(null);
    const [isSavingHistory, setIsSavingHistory] = useState(false);
    const [printHeaderStyle, setPrintHeaderStyle] = useState<'standard' | 'banner'>('standard');
    const [isCompanionOpen, setIsCompanionOpen] = useState(false);
    const [isFulfillmentCompanionOpen, setIsFulfillmentCompanionOpen] = useState(false);
    const [historyFilterType, setHistoryFilterType] = useState<'All' | 'List' | 'Quote' | 'Proforma Invoice' | 'Invoice' | 'Waybill' | 'Full Report'>('All');
    const [currentTime, setCurrentTime] = useState<number>(Date.now());
    const [expiredJobForConfirmation, setExpiredJobForConfirmation] = useState<JobOrder | null>(null);
    const [isConfirmingExpiry, setIsConfirmingExpiry] = useState(false);

    // Update current time every 30 seconds for live countdown updates
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(Date.now()), 30000);
        return () => clearInterval(timer);
    }, []);

    // Watch for selected job order expiration to ensure user confirmation is requested
    useEffect(() => {
        if (selectedJobOrder && selectedJobOrder.status === 'Not Started') {
            const cd = getJobWorkshopCountdown(selectedJobOrder, currentTime);
            if (cd.isExpired && (!expiredJobForConfirmation || expiredJobForConfirmation.id !== selectedJobOrder.id)) {
                setExpiredJobForConfirmation(selectedJobOrder);
            }
        }
    }, [selectedJobOrder, currentTime, expiredJobForConfirmation]);

    const handleRestoreExpiredJob = async (job: JobOrder) => {
        setIsConfirmingExpiry(true);
        try {
            const nowIso = new Date().toISOString();
            const updatedFields = {
                expirationExtendedAt: nowIso,
            };
            await updateDoc(doc(db, 'job_orders', job.id), updatedFields);
            setJobOrders(prev => prev.map(j => j.id === job.id ? { ...j, ...updatedFields } : j));
            if (selectedJobOrder?.id === job.id) {
                setSelectedJobOrder(prev => prev ? { ...prev, ...updatedFields } : null);
            }
            setExpiredJobForConfirmation(null);
            toast({
                title: "Job Order Restored!",
                description: `Job Order #${job.jobOrderNumber} has been restored and granted another 5 days before workshop move.`,
            });
        } catch (err) {
            console.error("Failed to restore expired job order:", err);
            toast({
                title: "Error Restoring Job",
                description: "Failed to restore job order. Please try again.",
                variant: "destructive",
            });
        } finally {
            setIsConfirmingExpiry(false);
        }
    };

    const handleAllowDeleteExpiredJob = async (job: JobOrder) => {
        setIsConfirmingExpiry(true);
        try {
            await archiveAndSoftDelete({
                collectionName: 'job_orders',
                id: job.id,
                docData: {
                    ...job,
                    selfDeletedReason: 'Confirmed 5-day expiration: User allowed deletion because job was not moved to Workshop',
                },
                user: {
                    id: loggedInUser?.id || 'system_auto_expiry',
                    name: loggedInUser?.name || 'User Confirmation',
                    email: loggedInUser?.email || 'user@ieworkflow'
                },
                businessId: job.businessId || loggedInUser?.businessId
            });
            setJobOrders(prev => prev.filter(j => j.id !== job.id));
            if (selectedJobOrder?.id === job.id) {
                setSelectedJobOrder(null);
            }
            setExpiredJobForConfirmation(null);
            toast({
                title: "Job Order Deleted",
                description: `Job Order #${job.jobOrderNumber} has been moved to the Deleted Log.`,
            });
        } catch (err) {
            console.error("Failed to delete expired job order:", err);
            toast({
                title: "Error Deleting Job",
                description: "Failed to move job order to Deleted Log. Please try again.",
                variant: "destructive",
            });
        } finally {
            setIsConfirmingExpiry(false);
        }
    };

    const printConversionRate = useMemo(() => {
        // 1. If viewing an existing document snapshot from Generated History, preserve its exact historical rate
        if (activeHistoryRecord?.conversionRate) {
            return activeHistoryRecord.conversionRate;
        }
        const fromCurr = documentToPrint?.jobOrder?.currency || currency || 'NGN';
        const toCurr = selectedPrintCurrency || fromCurr;

        if (fromCurr === toCurr) {
            return 1;
        }

        // 2. If generating an Invoice, inherit the rate from any previous Quote on this job order if available
        if (documentToPrint?.type === 'Invoice') {
            const historyQuotes = (documentToPrint.jobOrder.generatedHistory || [])
                .slice()
                .reverse()
                .filter(h => h.type === 'Quote');
            const matchingQuote = historyQuotes.find(q => (q.displayCurrency || documentToPrint.jobOrder.currency) === toCurr && q.conversionRate);
            if (matchingQuote?.conversionRate) {
                return matchingQuote.conversionRate;
            }
            if (toCurr === currency && documentToPrint.jobOrder.exchangeRate && documentToPrint.jobOrder.exchangeRate > 0) {
                return documentToPrint.jobOrder.exchangeRate;
            }
        }

        // 3. If job order has an explicit locked rate and we're converting between job currency and base currency:
        if (toCurr === currency && fromCurr === (documentToPrint?.jobOrder?.currency || currency) && documentToPrint?.jobOrder?.exchangeRate) {
            return documentToPrint.jobOrder.exchangeRate;
        }

        return convertCurrency(1, fromCurr, toCurr, exchangeRates, currency).rate;
    }, [documentToPrint, selectedPrintCurrency, exchangeRates, currency, activeHistoryRecord]);

    const printRef = useRef<HTMLDivElement>(null);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isGeneratingExcel, setIsGeneratingExcel] = useState(false);
    const [customPrintTaxes, setCustomPrintTaxes] = useState<Tax[]>([]);
    const [isAddPrintTaxOpen, setIsAddPrintTaxOpen] = useState<boolean>(false);
    const [newPrintTaxName, setNewPrintTaxName] = useState<string>('');
    const [newPrintTaxRate, setNewPrintTaxRate] = useState<string>('');

    const [isCostingDialogOpen, setIsCostingDialogOpen] = useState(false);
    const [costingItems, setCostingItems] = useState<JobOrderItem[]>([]);
    const [costingDiscount, setCostingDiscount] = useState<number | undefined>(undefined);
    const [costingDiscountPercentage, setCostingDiscountPercentage] = useState<number | undefined>(undefined);
    const [costingVat, setCostingVat] = useState<number | undefined>(undefined);
    const [costingVatPercentage, setCostingVatPercentage] = useState<number | undefined>(undefined);
    const [totalCost, setTotalCost] = useState(0);
    const [costingPaymentStatus, setCostingPaymentStatus] = useState<PaymentStatus>('Unpaid');

    const [isCallbackDialogOpen, setIsCallbackDialogOpen] = useState(false);
    const [jobToCallBack, setJobToCallBack] = useState<JobOrder | null>(null);
    const [complaintSubject, setComplaintSubject] = useState("");
    const [complaintText, setComplaintText] = useState("");

    const [isWaybillDialogOpen, setIsWaybillDialogOpen] = useState(false);
    const [waybillJobOrder, setWaybillJobOrder] = useState<JobOrder | null>(null);
    const [selectedWaybillItems, setSelectedWaybillItems] = useState<Record<string, boolean>>({});
    const [waybillItemQuantities, setWaybillItemQuantities] = useState<Record<string, number>>({});
    const [waybillRecipientType, setWaybillRecipientType] = useState<'Customer' | 'Partner'>('Customer');
    const [waybillPartnerName, setWaybillPartnerName] = useState('');
    const [waybillPartnerAddress, setWaybillPartnerAddress] = useState('');
    const [waybillRemark, setWaybillRemark] = useState('');
    const [editingMovement, setEditingMovement] = useState<JobMovement | null>(null);
    const [isEditMovementDialogOpen, setIsEditMovementDialogOpen] = useState(false);

    const [date, setDate] = useState<DateRange | undefined>({
      from: startOfMonth(new Date()),
      to: endOfMonth(new Date()),
    });
    const [isDatePinned, setIsDatePinned] = useState<boolean>(false);

    // Restore pinned date range across page refreshes
    useEffect(() => {
        try {
            const isPinned = localStorage.getItem('ieworkflow_job_orders_date_pinned') === 'true';
            const savedRange = localStorage.getItem('ieworkflow_job_orders_pinned_range');
            if (isPinned && savedRange) {
                const parsed = JSON.parse(savedRange);
                if (parsed.from) {
                    setDate({
                        from: new Date(parsed.from),
                        to: parsed.to ? new Date(parsed.to) : undefined,
                    });
                    setIsDatePinned(true);
                }
            }
        } catch (e) {
            console.error("Error reading pinned date range:", e);
        }
    }, []);

    const togglePinDateRange = () => {
        if (isDatePinned) {
            try {
                localStorage.removeItem('ieworkflow_job_orders_date_pinned');
                localStorage.removeItem('ieworkflow_job_orders_pinned_range');
            } catch (e) {}
            setIsDatePinned(false);
            setDate({
                from: startOfMonth(new Date()),
                to: endOfMonth(new Date()),
            });
            toast({
                title: "Date Range Unlocked",
                description: "Returned to current month default.",
            });
        } else {
            if (!date?.from) {
                toast({
                    title: "No Date Range Selected",
                    description: "Please pick a date range first before pinning.",
                    variant: "destructive",
                });
                return;
            }
            try {
                localStorage.setItem('ieworkflow_job_orders_date_pinned', 'true');
                localStorage.setItem('ieworkflow_job_orders_pinned_range', JSON.stringify({
                    from: date.from.toISOString(),
                    to: date.to ? date.to.toISOString() : undefined,
                }));
            } catch (e) {}
            setIsDatePinned(true);
            toast({
                title: "Date Range Pinned & Locked",
                description: "This date range will stay locked across refreshes until unlocked.",
            });
        }
    };

    const handleDateSelect = (newDate: DateRange | undefined) => {
        setDate(newDate);
        if (isDatePinned && newDate?.from) {
            try {
                localStorage.setItem('ieworkflow_job_orders_pinned_range', JSON.stringify({
                    from: newDate.from.toISOString(),
                    to: newDate.to ? newDate.to.toISOString() : undefined,
                }));
            } catch (e) {}
        }
    };

    const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
    const [isMultiCustomer, setIsMultiCustomer] = useState(false);
    const [newCustomerName, setNewCustomerName] = useState('');
    const [isNewCustomerDialogOpen, setIsNewCustomerDialogOpen] = useState(false);
    const [selectedJobOrderIds, setSelectedJobOrderIds] = useState(new Set<string>());
    const [isMergeDialogOpen, setIsMergeDialogOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState<JobOrderTabFilter>('all');
    const [jobReviewModal, setJobReviewModal] = useState<{ jobOrder: JobOrder; mode: ReviewModalActionMode } | null>(null);
    
    const [isReturnDialogOpen, setIsReturnDialogOpen] = useState(false);
    const [itemToReturn, setItemToReturn] = useState<JobOrderItem | null>(null);
    const [returnWaybillFile, setReturnWaybillFile] = useState<File | null>(null);
    const [isProcessingReturn, setIsProcessingReturn] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [returnActionType, setReturnActionType] = useState<'send_to_workshop' | 'inspect_and_confirm'>('send_to_workshop');
    const [returnCondition, setReturnCondition] = useState<string>('Good (Ready for Stock / Re-Rent)');
    const [returnInspectionNotes, setReturnInspectionNotes] = useState<string>('');
    
    const [isTaskDialogOpen, setIsTaskDialogOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<Partial<Task> | null>(null);
    const [assigneePopoverOpen, setAssigneePopoverOpen] = useState(false);
    const [dueTime, setDueTime] = useState("17:00");
    const [selectedJobForTask, setSelectedJobForTask] = useState<JobOrder | null>(null);
    const [isDocPreviewOpen, setIsDocPreviewOpen] = useState(false);
    const [previewFiles, setPreviewFiles] = useState<PreviewableDocItem[]>([]);
    const [previewFileIndex, setPreviewFileIndex] = useState(0);

    const router = useRouter();
    const pathname = usePathname();
    const [isExporting, setIsExporting] = useState(false);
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
    const cancelDossierRef = useRef<boolean>(false);
    const dossierPrintRef = useRef<HTMLDivElement>(null);
    const dossierSummaryRef = useRef<HTMLDivElement>(null);
    const [dossierActiveDocument, setDossierActiveDocument] = useState<{
        jobOrder: JobOrder;
        type: 'List' | 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice';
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
        splitPercentage?: number;
        activePoNumber?: string;
        selectedPoSuffix?: string;
        activeWaybillNumber?: string;
        activeWaybillDate?: string;
        authorizedSignatory?: string;
        authorizedSignatoryTitle?: string;
        signerName?: string;
        signerSignatureUrl?: string;
        customerSignatory?: string;
        initiatorName?: string;
        initiatorEmail?: string;
        initiatorPortfolio?: string;
        contactPerson?: string;
    } | null>(null);

    const [isPoBypassDialogOpen, setIsPoBypassDialogOpen] = useState(false);
    const [bypassTargetJobOrder, setBypassTargetJobOrder] = useState<JobOrder | null>(null);
    const [poBypassAdminId, setPoBypassAdminId] = useState('');
    const [poBypassReason, setPoBypassReason] = useState('');
    const [isSubmittingPoBypass, setIsSubmittingPoBypass] = useState(false);

    const [isSignedWaybillDialogOpen, setIsSignedWaybillDialogOpen] = useState(false);
    const [signedWaybillTargetRec, setSignedWaybillTargetRec] = useState<GeneratedDocumentRecord | null>(null);
    const [invoiceMergeOptions, setInvoiceMergeOptions] = useState<{ waybill: boolean; po: boolean; request: boolean }>({
        waybill: false,
        po: false,
        request: false,
    });
    const [isPreparingInvoicePrint, setIsPreparingInvoicePrint] = useState(false);
    
    const isAdmin = useMemo(() => isUserAdmin(loggedInUser), [loggedInUser]);
    const adminUsers = useMemo(() => (users || []).filter(u => isUserAdmin(u)), [users]);
    const canViewFinancials = useMemo(() => canUserViewFinancials(loggedInUser), [loggedInUser]);
    const userRole = useMemo(() => (departments || []).find(d => d.name === loggedInUser?.department), [departments, loggedInUser?.department]);
    const canManageJobOrders = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_JOB_ORDERS', userRole), [loggedInUser, userRole]);
    const canManageTasks = useMemo(() => hasActionPermission(loggedInUser, 'MANAGE_TASKS', userRole), [loggedInUser, userRole]);
    const canBulkDelete = loggedInUser?.permissions.includes('BULK_DELETE_RECORDS');

    const handleOpenMergeDialog = () => {
        if (!isAdmin) {
            toast({
                title: "Access Restricted",
                description: "Only Administrators are allowed to merge job orders.",
                variant: "destructive",
            });
            return;
        }
        setIsMergeDialogOpen(true);
    };

    const handleUnmergeJobOrder = async (jobToUnmerge: JobOrder) => {
        if (!isAdmin) {
            toast({
                title: "Access Restricted",
                description: "Only Administrators are allowed to unmerge job orders.",
                variant: "destructive",
            });
            return;
        }

        if (!jobToUnmerge.mergedFromJobOrders || jobToUnmerge.mergedFromJobOrders.length < 2) {
            toast({
                title: "Cannot Unmerge",
                description: "No original job order history found to restore.",
                variant: "destructive",
            });
            return;
        }

        const count = jobToUnmerge.mergedFromJobOrders.length;
        if (!window.confirm(`Are you sure you want to unmerge Job Order #${jobToUnmerge.jobOrderNumber}? This will restore the ${count} original separate job orders.`)) {
            return;
        }

        try {
            const restored = await executeUnmergeJobOrder(jobToUnmerge, loggedInUser?.businessId || "");
            setJobOrders(prev => [
                ...prev.filter(j => j.id !== jobToUnmerge.id && !restored.some(r => r.id === j.id)),
                ...restored,
            ]);
            if (restored.length > 0) {
                setSelectedJobOrder(restored[0]);
            }
            toast({
                title: "Job Order Unmerged",
                description: `Successfully restored ${restored.length} original separate job orders.`,
            });
        } catch (err: any) {
            console.error("Failed to unmerge job order:", err);
            toast({
                title: "Unmerge Failed",
                description: err.message || "Failed to unmerge job order.",
                variant: "destructive",
            });
        }
    };

    const jobOrderRequests = useMemo(() => {
        if (!selectedJobOrder) return [];
        const normJobId = selectedJobOrder.id?.trim().toLowerCase();
        const normJobNumber = selectedJobOrder.jobOrderNumber?.trim().toLowerCase();
        const normJobNumberWithoutHash = normJobNumber?.replace(/^#/, '');

        return requests.filter(r => {
            if (!r.jobOrderId) return false;
            const reqJobId = r.jobOrderId.trim().toLowerCase();
            const reqJobIdWithoutHash = reqJobId.replace(/^#/, '');

            return (
                reqJobId === normJobId ||
                (normJobNumber && reqJobId === normJobNumber) ||
                (normJobNumberWithoutHash && reqJobIdWithoutHash === normJobNumberWithoutHash)
            );
        }).map(req => {
            const itemsCost = (req.items || []).reduce((acc, item) => {
                let unitPrice = (typeof item.price === 'number' && item.price > 0) ? item.price : 0;
                if (unitPrice <= 0 && inventory && inventory.length > 0) {
                    const matchedInv = inventory.find(i =>
                        (item.inventoryItemId && i.id === item.inventoryItemId) ||
                        (item.name && i.name?.trim().toLowerCase() === item.name?.trim().toLowerCase())
                    );
                    if (matchedInv && typeof matchedInv.price === 'number') {
                        unitPrice = matchedInv.price;
                    }
                }
                const qtyToUse = (typeof item.utilizedQuantity === 'number' && item.utilizedQuantity >= 0)
                    ? item.utilizedQuantity
                    : (typeof item.quantity === 'number' && item.quantity >= 0 ? item.quantity : 1);

                return acc + (unitPrice * qtyToUse);
            }, 0);

            const finalUsedCost = itemsCost > 0 ? itemsCost : (Number(req.totalCost) || 0);

            return {
                ...req,
                requesterName: users.find(u => u.id === req.requestedById)?.name || 'N/A',
                usedCost: finalUsedCost,
            };
        });
    }, [selectedJobOrder, requests, users, inventory]);
    
    const allPublicDocuments = useMemo(() => {
        if (!selectedJobOrder) return [];
        
        const normalizeDoc = (doc: string | DocumentReference): DocumentReference => 
            typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;

        // Combine all direct Job Order documents (requestDocuments and customerRequestDocuments)
        const directList = [
            ...(selectedJobOrder.requestDocuments || []),
            ...(selectedJobOrder.customerRequestDocuments || [])
        ];
        const seenPaths = new Set<string>();
        const uniqueDirect = directList.filter(d => {
            const p = typeof d === 'string' ? d : (d.path || d.url || d.name);
            if (!p || seenPaths.has(p)) return false;
            seenPaths.add(p);
            return true;
        });
        const jobDocuments = uniqueDirect.map(doc => ({ ...normalizeDoc(doc), source: 'Direct', jobOrderId: selectedJobOrder.id }));
        
        const requestDocuments = jobOrderRequests.flatMap(req => 
            (req.requestDocuments || []).map(doc => ({ ...normalizeDoc(doc), source: `Request #${req.id.substring(0,5)}...`, jobOrderId: selectedJobOrder.id }))
        );
        
        const returnDocuments = selectedJobOrder.items.filter(i => i.returnDocumentPath).map(i => ({
            path: i.returnDocumentPath!, isPrivate: false, source: `Return: ${i.description.substring(0,20)}...`, jobOrderId: selectedJobOrder.id
        }));
        
        return [...jobDocuments, ...requestDocuments, ...returnDocuments].filter(doc => !doc.isPrivate);
    }, [selectedJobOrder, jobOrderRequests]);

    useEffect(() => {
        if (editingJobOrder) {
          const isRental = editingJobOrder.type === 'Rental';
          const defaultDays = (editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? editingJobOrder.rentalDays : 1;
          const itemsTotal = (editingJobOrder.items || []).reduce((acc, item) => {
            const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays;
            return acc + (item.price || 0) * (item.quantity || 1) * (isRental ? itemDays : 1);
          }, 0);
          const chargesTotal = isRental ? (editingJobOrder.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0) : 0;
          const grossSubtotal = itemsTotal + chargesTotal;
          if (!isDirectAmount) {
              const discPct = editingJobOrder.discountPercentage;
              const hasExplicitDisc = editingJobOrder.discount !== undefined && editingJobOrder.discount !== null && Number(editingJobOrder.discount) > 0;
              const hasDiscPct = discPct !== undefined && discPct !== null && Number(discPct) > 0;
              let discAmt = 0;
              if (hasExplicitDisc && hasDiscPct) {
                  const pctAmt = Math.round(((grossSubtotal * Number(discPct)) / 100) * 100) / 100;
                  if (Math.abs(pctAmt - Number(editingJobOrder.discount)) > 0.05) {
                      discAmt = Math.min(grossSubtotal, Number(editingJobOrder.discount));
                  } else {
                      discAmt = pctAmt;
                  }
              } else if (hasExplicitDisc) {
                  discAmt = Math.min(grossSubtotal, Number(editingJobOrder.discount));
              } else if (hasDiscPct) {
                  discAmt = Math.round(((grossSubtotal * Number(discPct)) / 100) * 100) / 100;
              }

              const netAfterDisc = Math.max(0, grossSubtotal - discAmt);
              const vatPct = editingJobOrder.vatPercentage;
              const vatAmt = (vatPct !== undefined && vatPct !== null && vatPct > 0)
                  ? Math.round(((netAfterDisc * vatPct) / 100) * 100) / 100
                  : (editingJobOrder.vat || 0);
              const otherTaxesAmt = (editingJobOrder.otherTaxes || []).reduce((acc, t) => {
                  const tAmt = t.amount !== undefined && t.amount !== null
                      ? t.amount
                      : Math.round(((netAfterDisc * (t.rate || 0)) / 100) * 100) / 100;
                  return acc + tAmt;
              }, 0);
              const calculatedFinal = Math.round((netAfterDisc + vatAmt + otherTaxesAmt) * 100) / 100;

              setEditingJobOrder(prev => {
                  if (!prev) return null;
                  const needsFinal = prev.finalCost !== calculatedFinal;
                  const needsDisc = prev.discount !== discAmt;
                  const needsVat = vatPct !== undefined && vatPct !== null && vatPct > 0 && prev.vat !== vatAmt;
                  if (needsFinal || needsDisc || needsVat) {
                      return {
                          ...prev,
                          discount: discAmt,
                          vat: (vatPct !== undefined && vatPct !== null && vatPct > 0) ? vatAmt : prev.vat,
                          finalCost: calculatedFinal
                      };
                  }
                  return prev;
              });
          }
        }
    }, [editingJobOrder?.items, editingJobOrder?.rentalCharges, editingJobOrder?.rentalDays, editingJobOrder?.type, isDirectAmount]);


    const tabCounts = useMemo(() => {
        const baseList = [...jobOrders].filter(jo => {
            const lowercasedQuery = searchQuery.toLowerCase();
            const matchesSearch = searchQuery 
                ? jo.jobOrderNumber.toLowerCase().includes(lowercasedQuery) || 
                  jo.customerName.toLowerCase().includes(lowercasedQuery) ||
                  (jo.poNumber && jo.poNumber.toLowerCase().includes(lowercasedQuery)) ||
                  (jo.contactPerson && jo.contactPerson.toLowerCase().includes(lowercasedQuery)) ||
                  (jo.items || []).some(it =>
                      it.description?.toLowerCase().includes(lowercasedQuery) ||
                      it.serialNumber?.toLowerCase().includes(lowercasedQuery) ||
                      it.partNumber?.toLowerCase().includes(lowercasedQuery)
                  )
                : true;
                
            if (!matchesSearch) return false;
            
            if (!date?.from) return true;
            const joDate = new Date(jo.date);
            const fromDate = new Date(date.from);
            fromDate.setHours(0, 0, 0, 0);
            const toDate = date.to ? new Date(date.to) : new Date(date.from);
            toDate.setHours(23, 59, 59, 999);
            return isWithinInterval(joDate, { start: fromDate, end: toDate });
        });

        const isJobFinished = (j: JobOrder) => {
            if (j.paymentStatus !== 'Fully Paid') return false;
            const isCompleted = j.status === 'Completed' || j.status === 'Billed';
            const isReturned = j.type === 'Rental' && (j.items || []).length > 0 && (j.items || []).every(i => i.returned);
            return isCompleted || isReturned;
        };

        const isJobInReview = (j: JobOrder) =>
            j.status === 'Not Started' &&
            (j.workflowStage === 'review' ||
                j.workflowStage === 'pending_approval' ||
                (Array.isArray(j.assignedToIds) &&
                    j.assignedToIds.length > 0 &&
                    j.workflowStage !== 'approved' &&
                    j.workflowStage !== 'cancelled'));

        return {
            all: baseList.length,
            job_order: baseList.filter(j => j.status === 'Not Started' && !isJobInReview(j) && j.workflowStage !== 'cancelled').length,
            in_review: baseList.filter(j => isJobInReview(j)).length,
            in_progress: baseList.filter(j => j.status === 'In Progress').length,
            pending_request: baseList.filter(j => isJobPendingRequestUpload(j)).length,
            pending_po: baseList.filter(j => isJobPendingPo(j)).length,
            completed: baseList.filter(j => (j.status === 'Completed' || j.status === 'Billed') && !isJobFinished(j)).length,
            rented: baseList.filter(j => {
                if (j.type !== 'Rental' && j.status !== 'Rented Out') return false;
                const items = j.items || [];
                if (items.length === 0) return j.status === 'Rented Out';
                const isFullyReturned = items.every(i => i.returned);
                if (isFullyReturned) return false;
                const hasBeenDispatched = j.status === 'Rented Out' || items.some(i => (i.waybilled || (i.waybilledQuantity && i.waybilledQuantity > 0)));
                return hasBeenDispatched && items.some(i => !i.returned);
            }).length,
            returned: baseList.filter(j => j.type === 'Rental' && (j.items || []).length > 0 && (j.items || []).some(i => i.returned) && !isJobFinished(j)).length,
            unpaid: baseList.filter(j => j.paymentStatus === 'Unpaid').length,
            partially_paid: baseList.filter(j => j.paymentStatus === 'Partially Paid').length,
            paid: baseList.filter(j => j.paymentStatus === 'Fully Paid' && !isJobFinished(j)).length,
            finished: baseList.filter(j => isJobFinished(j)).length,
        };
    }, [jobOrders, date, searchQuery]);

    const sortedJobOrders = useMemo(() => {
        const isJobFinished = (j: JobOrder) => {
            if (j.paymentStatus !== 'Fully Paid') return false;
            const isCompleted = j.status === 'Completed' || j.status === 'Billed';
            const isReturned = j.type === 'Rental' && (j.items || []).length > 0 && (j.items || []).every(i => i.returned);
            return isCompleted || isReturned;
        };

        return [...jobOrders]
            .filter(jo => {
                const lowercasedQuery = searchQuery.toLowerCase();
                const matchesSearch = searchQuery 
                    ? jo.jobOrderNumber.toLowerCase().includes(lowercasedQuery) || 
                      jo.customerName.toLowerCase().includes(lowercasedQuery) ||
                      (jo.poNumber && jo.poNumber.toLowerCase().includes(lowercasedQuery)) ||
                      (jo.contactPerson && jo.contactPerson.toLowerCase().includes(lowercasedQuery)) ||
                      (jo.items || []).some(it =>
                          it.description?.toLowerCase().includes(lowercasedQuery) ||
                          it.serialNumber?.toLowerCase().includes(lowercasedQuery) ||
                          it.partNumber?.toLowerCase().includes(lowercasedQuery)
                      )
                    : true;
                    
                if (!matchesSearch) return false;
                
                if (!date?.from) return true;
                const joDate = new Date(jo.date);
                const fromDate = new Date(date.from);
                fromDate.setHours(0, 0, 0, 0);
                const toDate = date.to ? new Date(date.to) : new Date(date.from);
                toDate.setHours(23, 59, 59, 999);
                return isWithinInterval(joDate, { start: fromDate, end: toDate });
            })
            .filter(jo => {
                const inReview =
                    jo.status === 'Not Started' &&
                    (jo.workflowStage === 'review' ||
                        jo.workflowStage === 'pending_approval' ||
                        (Array.isArray(jo.assignedToIds) &&
                            jo.assignedToIds.length > 0 &&
                            jo.workflowStage !== 'approved' &&
                            jo.workflowStage !== 'cancelled'));
                if (activeTab === 'job_order') return jo.status === 'Not Started' && !inReview && jo.workflowStage !== 'cancelled';
                if (activeTab === 'in_review') return inReview;
                if (activeTab === 'in_progress') return jo.status === 'In Progress';
                if (activeTab === 'pending_request') return isJobPendingRequestUpload(jo);
                if (activeTab === 'pending_po') return isJobPendingPo(jo);
                if (activeTab === 'completed') return (jo.status === 'Completed' || jo.status === 'Billed') && !isJobFinished(jo);
                if (activeTab === 'rented') {
                    if (jo.type !== 'Rental' && jo.status !== 'Rented Out') return false;
                    const items = jo.items || [];
                    if (items.length === 0) return jo.status === 'Rented Out';
                    const isFullyReturned = items.every(i => i.returned);
                    if (isFullyReturned) return false;
                    const hasBeenDispatched = jo.status === 'Rented Out' || items.some(i => (i.waybilled || (i.waybilledQuantity && i.waybilledQuantity > 0)));
                    return hasBeenDispatched && items.some(i => !i.returned);
                }
                if (activeTab === 'returned') return jo.type === 'Rental' && (jo.items || []).length > 0 && (jo.items || []).some(i => i.returned) && !isJobFinished(jo);
                if (activeTab === 'unpaid') return jo.paymentStatus === 'Unpaid';
                if (activeTab === 'partially_paid') return jo.paymentStatus === 'Partially Paid';
                if (activeTab === 'paid') return jo.paymentStatus === 'Fully Paid' && !isJobFinished(jo);
                if (activeTab === 'finished') return isJobFinished(jo);
                return true;
            })
            .sort((a, b) => {
                const extractTrailingSeq = (jobNum?: string): number => {
                    if (!jobNum) return -1;
                    const m = jobNum.match(/(\d+)\s*$/);
                    return m ? parseInt(m[1], 10) : -1;
                };
                const timeA = new Date(a.date).getTime() || 0;
                const timeB = new Date(b.date).getTime() || 0;
                const dayA = a.date ? a.date.slice(0, 10) : '';
                const dayB = b.date ? b.date.slice(0, 10) : '';
                if (dayA !== dayB) {
                    return timeB - timeA;
                }
                const seqA = extractTrailingSeq(a.jobOrderNumber);
                const seqB = extractTrailingSeq(b.jobOrderNumber);
                if (seqA !== seqB && seqA >= 0 && seqB >= 0) {
                    return seqB - seqA;
                }
                if (timeB !== timeA) return timeB - timeA;
                return (b.jobOrderNumber || '').localeCompare(a.jobOrderNumber || '');
            });
    }, [jobOrders, date, searchQuery, activeTab]);

    const jobComplaints = useMemo(() => {
        if (!selectedJobOrder) return [];
        return complaints.filter(c => c.jobOrderId === selectedJobOrder.id)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [selectedJobOrder, complaints]);

    const associatedCost = useMemo(() => {
        if (!selectedJobOrder) return 0;
        return jobOrderRequests.reduce((acc, req) => acc + req.usedCost, 0);
    }, [selectedJobOrder, jobOrderRequests]);

    const selectedJobEquipmentSubtotal = useMemo(() => {
        if (!selectedJobOrder) return 0;
        const isRental = selectedJobOrder.type === 'Rental';
        const defaultDays = (selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0) ? selectedJobOrder.rentalDays : 1;
        return (selectedJobOrder.items || []).reduce((acc, item) => {
            const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays;
            return acc + (item.price || 0) * (item.quantity || 1) * (isRental ? itemDays : 1);
        }, 0);
    }, [selectedJobOrder]);

    const selectedJobChargesSubtotal = useMemo(() => {
        if (!selectedJobOrder || selectedJobOrder.type !== 'Rental') return 0;
        return (selectedJobOrder.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0);
    }, [selectedJobOrder]);
    
    const selectedJobGrossSubtotal = useMemo((): number => {
        if (!selectedJobOrder) return 0;
        if (selectedJobOrder.type === 'Rental') {
            return selectedJobEquipmentSubtotal + selectedJobChargesSubtotal;
        }
        const items = selectedJobOrder.items || [];
        const isDirect = items.length === 1 && items[0]?.remark === 'Direct Amount Entry';
        if (isDirect && items[0]?.price && items[0].price > 0) {
            return items[0].price;
        }
        const itemsSum = items.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
        if (itemsSum > 0) return itemsSum;
        if (selectedJobOrder.finalCost && selectedJobOrder.finalCost > 0) {
            return (selectedJobOrder.finalCost || 0) + (selectedJobOrder.discount || 0) - (selectedJobOrder.vat || 0);
        }
        return 0;
    }, [selectedJobOrder, selectedJobEquipmentSubtotal, selectedJobChargesSubtotal]);

    const selectedJobDiscountAmount = useMemo((): number => {
        if (!selectedJobOrder) return 0;
        const gross = selectedJobGrossSubtotal || 0;
        const hasExplicitDisc = selectedJobOrder.discount !== undefined && selectedJobOrder.discount !== null && Number(selectedJobOrder.discount) > 0;
        const hasDiscPct = selectedJobOrder.discountPercentage !== undefined && selectedJobOrder.discountPercentage !== null && Number(selectedJobOrder.discountPercentage) > 0;
        if (hasExplicitDisc && hasDiscPct) {
            const pctAmt = Math.round(((gross * Number(selectedJobOrder.discountPercentage)) / 100) * 100) / 100;
            if (Math.abs(pctAmt - Number(selectedJobOrder.discount)) > 0.05) {
                return Math.min(gross, Number(selectedJobOrder.discount));
            }
            return pctAmt;
        }
        if (hasExplicitDisc) {
            return Math.min(gross, Number(selectedJobOrder.discount));
        }
        if (hasDiscPct) {
            return Math.round(((gross * Number(selectedJobOrder.discountPercentage)) / 100) * 100) / 100;
        }
        return 0;
    }, [selectedJobOrder, selectedJobGrossSubtotal]);

    const selectedJobNetAfterDiscount = useMemo((): number => {
        return Math.max(0, (selectedJobGrossSubtotal || 0) - selectedJobDiscountAmount);
    }, [selectedJobGrossSubtotal, selectedJobDiscountAmount]);

    const selectedJobVatAmount = useMemo((): number => {
        if (!selectedJobOrder) return 0;
        if (selectedJobOrder.vatPercentage && selectedJobOrder.vatPercentage > 0) {
            return Math.round(((selectedJobNetAfterDiscount * selectedJobOrder.vatPercentage) / 100) * 100) / 100;
        }
        if (selectedJobOrder.vat && selectedJobOrder.vat > 0) {
            return selectedJobOrder.vat;
        }
        return 0;
    }, [selectedJobOrder, selectedJobNetAfterDiscount]);

    const selectedJobOtherTaxesAmount = useMemo((): number => {
        if (!selectedJobOrder?.otherTaxes) return 0;
        return selectedJobOrder.otherTaxes.reduce((acc, t) => {
            const amt = t.amount !== undefined && t.amount !== null
                ? t.amount
                : Math.round(((selectedJobNetAfterDiscount * (t.rate || 0)) / 100) * 100) / 100;
            return acc + amt;
        }, 0);
    }, [selectedJobOrder?.otherTaxes, selectedJobNetAfterDiscount]);

    const finalBilledCost = useMemo((): number => {
        if (!selectedJobOrder) return 0;
        if (selectedJobDiscountAmount > 0 || selectedJobVatAmount > 0 || selectedJobOtherTaxesAmount > 0 || selectedJobOrder.discountPercentage || selectedJobOrder.vatPercentage || (selectedJobOrder.otherTaxes && selectedJobOrder.otherTaxes.length > 0)) {
            return Math.round((selectedJobNetAfterDiscount + selectedJobVatAmount + selectedJobOtherTaxesAmount) * 100) / 100;
        }
        if (selectedJobOrder.finalCost && selectedJobOrder.finalCost > 0) {
            return selectedJobOrder.finalCost;
        }
        return selectedJobGrossSubtotal || 0;
    }, [selectedJobOrder, selectedJobGrossSubtotal, selectedJobDiscountAmount, selectedJobVatAmount, selectedJobOtherTaxesAmount, selectedJobNetAfterDiscount]);
    
    const totalPaid = useMemo(() => {
        if (!selectedJobOrder?.payments) return 0;
        return selectedJobOrder.payments.reduce((acc, p) => acc + p.amount, 0);
    }, [selectedJobOrder]);

    const balanceDue = useMemo(() => {
        return finalBilledCost - totalPaid;
    }, [finalBilledCost, totalPaid]);

    const selectedJobCurrency = selectedJobOrder?.currency || currency || 'NGN';
    const selectedJobSymbol = getCurrencySymbol(selectedJobCurrency);

    const lastMovement = useMemo(() => {
        if (!selectedJobOrder?.movements || selectedJobOrder.movements.length === 0) return null;
        return selectedJobOrder.movements[selectedJobOrder.movements.length - 1];
    }, [selectedJobOrder?.movements]);

    const selectedJobHasPartNumber = useMemo(() => {
        return Boolean(selectedJobOrder?.items?.some(it => it.partNumber && it.partNumber.trim() !== ''));
    }, [selectedJobOrder?.items]);

    const editingJobHasPartNumber = useMemo(() => {
        return Boolean(editingJobOrder?.items?.some(it => it.partNumber && it.partNumber.trim() !== ''));
    }, [editingJobOrder?.items]);

    const fetchedDocPathsRef = useRef<Set<string>>(new Set());

    const fetchDocumentUrls = useCallback(async (documents: {path: string}[]) => {
        if (!documents || documents.length === 0 || !loggedInUser?.businessId) return;
        
        const urlsToFetch = documents.filter(doc => doc.path && !fetchedDocPathsRef.current.has(doc.path));
        if (urlsToFetch.length === 0) return;

        urlsToFetch.forEach(doc => fetchedDocPathsRef.current.add(doc.path));

        const newUrls: Record<string, string> = {};
        await Promise.all(urlsToFetch.map(async (doc) => {
            try {
                const url = await getPublicUrl(loggedInUser.businessId!, doc.path);
                if (url) newUrls[doc.path] = url;
            } catch (e) {
                console.error("Could not get document URL", e);
            }
        }));

        if (Object.keys(newUrls).length > 0) {
            setDocumentUrls(prev => ({ ...prev, ...newUrls }));
        }
    }, [loggedInUser?.businessId]);
    
    useEffect(() => {
        fetchDocumentUrls(allPublicDocuments);
    }, [allPublicDocuments, fetchDocumentUrls]);

    useEffect(() => {
        if (selectedJobOrder?.id) {
            const latest = jobOrders.find(jo => jo.id === selectedJobOrder.id);
            if (latest) {
                setSelectedJobOrder(latest);
            }
        }
    }, [jobOrders, selectedJobOrder?.id]);

    const handleSelectJobOrder = async (jobOrder: JobOrder) => {
        setSelectedJobOrder(jobOrder);
        if (jobOrder.status === 'Not Started') {
            const cd = getJobWorkshopCountdown(jobOrder, currentTime);
            if (cd.isExpired) {
                setExpiredJobForConfirmation(jobOrder);
            }
        }
    };

    const generateNewJobNumber = useCallback((targetCustomerName?: string, targetDate?: string, targetCustomerCode?: string) => {
        const custName = targetCustomerName !== undefined ? targetCustomerName : (editingJobOrder?.customerName || '');
        const matchedCust = (customers || []).find(c =>
            (c.name && custName && c.name.trim().toLowerCase() === custName.trim().toLowerCase()) ||
            (editingJobOrder?.customerId && c.id === editingJobOrder.customerId)
        );
        const resolvedCode = targetCustomerCode || matchedCust?.companyCode || null;
        return generateJobOrderNumber({
            businessName: businessProfile?.name || (loggedInUser as any)?.businessName,
            customerName: custName,
            customerCode: resolvedCode,
            date: targetDate,
            existingJobOrders: jobOrders,
        });
    }, [businessProfile?.name, loggedInUser, editingJobOrder?.customerName, editingJobOrder?.customerId, jobOrders, customers]);

    const handleGenerateJobNumber = useCallback(() => {
        setEditingJobOrder(prev => ({
            ...prev,
            jobOrderNumber: generateNewJobNumber(prev?.customerName, prev?.date)
        }));
    }, [generateNewJobNumber]);

    const jobOrderFileInputRef = useRef<HTMLInputElement>(null);
    const [isUploadingJobOrderDoc, setIsUploadingJobOrderDoc] = useState(false);

    const handleJobOrderFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (!files || files.length === 0 || !loggedInUser?.businessId) return;

        setIsUploadingJobOrderDoc(true);
        const folder = `job_orders/${editingJobOrder?.jobOrderNumber || 'drafts'}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({ path: `${folder}/${file.name}`, isPrivate: false });
            }
            setEditingJobOrder(prev => prev ? ({
                ...prev,
                requestDocuments: [...(prev.requestDocuments || []), ...uploaded]
            }) : null);
            toast({ title: "Document(s) Attached", description: `${files.length} file(s) attached to this job order.` });
        } catch (err: any) {
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsUploadingJobOrderDoc(false);
            if (event.target) event.target.value = '';
        }
    };

    const handleRemoveJobOrderDocument = (index: number) => {
        setEditingJobOrder(prev => prev ? ({
            ...prev,
            requestDocuments: (prev.requestDocuments || []).filter((_, i) => i !== index)
        }) : null);
    };

    const handleOpenJobOrderDialog = (job: Partial<JobOrder> | null) => {
        if (!canManageJobOrders) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to create or edit job orders.",
                variant: "destructive",
            });
            return;
        }
        const jobIsDirect = Boolean(
            job?.items?.length === 1 &&
            job.items[0].remark === 'Direct Amount Entry'
        );
        setIsDirectAmount(jobIsDirect);
        const hasMultipleClients = !!(job?.customerId?.includes(',') || (job?.customerName && job.customerName.includes(',')));
        setIsMultiCustomer(hasMultipleClients);
        const todayStr = new Date().toISOString().split('T')[0];
        setEditingJobOrder(job ? {
            ...job,
            type: job.type || 'Order',
            rentalDays: job.rentalDays || 1,
            rentalStartDate: job.rentalStartDate ? job.rentalStartDate.split('T')[0] : (job.date ? job.date.split('T')[0] : todayStr),
            rentalEndDate: job.rentalEndDate ? job.rentalEndDate.split('T')[0] : (job.deadline ? job.deadline.split('T')[0] : todayStr),
            rentalRatePerDay: job.rentalRatePerDay || (job.items && job.items[0]?.price) || 0,
            rentalCharges: job.rentalCharges || [],
            requestDocuments: job.requestDocuments || [],
            customerRequestDocuments: (job as any).customerRequestDocuments || job.requestDocuments || [],
            poDocuments: job.poDocuments || [],
            poNumbers: getJobOrderPOs(job),
            otherTaxes: job.otherTaxes || [],
        } : {
            ...EMPTY_JOB_ORDER,
            jobOrderNumber: generateNewJobNumber(),
            type: 'Order',
            rentalDays: 1,
            rentalStartDate: todayStr,
            rentalEndDate: todayStr,
            rentalRatePerDay: 0,
            rentalCharges: [],
            requestDocuments: [],
            customerRequestDocuments: [],
            poDocuments: [],
            poNumbers: [{ id: 'po_0', poNumber: '', suffix: 'A', percentage: null }],
            otherTaxes: [],
        });
        setIsJobOrderDialogOpen(true);
    };

    const calculateJobSubtotal = (order: Partial<JobOrder> | null): number => {
        if (!order) return 0;
        const items = order.items || [];
        if (isDirectAmount) {
            const firstItemPrice = items[0]?.price;
            if (items.length === 1 && typeof firstItemPrice === 'number' && firstItemPrice > 0) {
                return firstItemPrice;
            }
            return (order.finalCost || 0) + (order.discount || 0) - (order.vat || 0);
        }
        const isRental = order.type === 'Rental';
        const defaultDays = (order.rentalDays && order.rentalDays > 0) ? order.rentalDays : 1;
        const equipmentTotal = isRental
            ? items.reduce((acc, item) => {
                const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays;
                return acc + (item.price || 0) * (item.quantity || 1) * itemDays;
              }, 0)
            : items.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
        const rentalChargesTotal = isRental ? (order.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0) : 0;
        return equipmentTotal + rentalChargesTotal;
    };

    const handleJobDiscountPercentageChange = (pctValue: string) => {
        if (!editingJobOrder) return;
        if (pctValue === '') {
            // User cleared percentage: remove percentage and KEEP discount amount intact!
            setEditingJobOrder(prev => prev ? ({
                ...prev,
                discountPercentage: undefined,
            }) : null);
            return;
        }

        const pct = parseFloat(pctValue);
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = (!isNaN(pct) && subtotal > 0) 
            ? Math.round(((subtotal * pct) / 100) * 100) / 100 
            : undefined;

        const netAfterDisc = Math.max(0, subtotal - (discountAmt || 0));
        const vatPct = editingJobOrder.vatPercentage;
        const vatAmt = (vatPct !== undefined && vatPct !== null && vatPct > 0)
            ? Math.round(((netAfterDisc * vatPct) / 100) * 100) / 100
            : (editingJobOrder.vat || 0);

        const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map(t => ({
            ...t,
            amount: Math.round(((netAfterDisc * (t.rate || 0)) / 100) * 100) / 100
        }));
        const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + vatAmt + otherTaxesTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            discountPercentage: !isNaN(pct) ? pct : undefined,
            discount: discountAmt !== undefined ? discountAmt : undefined,
            vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
            otherTaxes: updatedOtherTaxes,
            finalCost: finalCost,
        }) : null);
    };

    const handleJobDiscountAmountChange = (amtValue: string) => {
        if (!editingJobOrder) return;
        if (amtValue === '') {
            // User cleared amount: reset both
            const subtotal = calculateJobSubtotal(editingJobOrder);
            const vatPct = editingJobOrder.vatPercentage;
            const vatAmt = (vatPct !== undefined && vatPct !== null && vatPct > 0)
                ? Math.round(((subtotal * vatPct) / 100) * 100) / 100
                : (editingJobOrder.vat || 0);
            const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map(t => ({
                ...t,
                amount: Math.round(((subtotal * (t.rate || 0)) / 100) * 100) / 100
            }));
            const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
            const finalCost = Math.round((subtotal + vatAmt + otherTaxesTotal) * 100) / 100;

            setEditingJobOrder(prev => prev ? ({
                ...prev,
                discount: undefined,
                discountPercentage: undefined,
                vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
                otherTaxes: updatedOtherTaxes,
                finalCost: finalCost,
            }) : null);
            return;
        }

        const amt = parseFloat(amtValue);
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const accuratePct = (!isNaN(amt) && subtotal > 0)
            ? parseFloat(((amt / subtotal) * 100).toFixed(2))
            : undefined;

        const netAfterDisc = Math.max(0, subtotal - (amt || 0));
        const vatPct = editingJobOrder.vatPercentage;
        const vatAmt = (vatPct !== undefined && vatPct !== null && vatPct > 0)
            ? Math.round(((netAfterDisc * vatPct) / 100) * 100) / 100
            : (editingJobOrder.vat || 0);

        const updatedOtherTaxes = (editingJobOrder.otherTaxes || []).map(t => ({
            ...t,
            amount: Math.round(((netAfterDisc * (t.rate || 0)) / 100) * 100) / 100
        }));
        const otherTaxesTotal = updatedOtherTaxes.reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + vatAmt + otherTaxesTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            discount: !isNaN(amt) ? amt : undefined,
            discountPercentage: accuratePct,
            vat: vatPct !== undefined && vatPct !== null && vatPct > 0 ? vatAmt : prev.vat,
            otherTaxes: updatedOtherTaxes,
            finalCost: finalCost,
        }) : null);
    };

    const handleRemoveJobDiscountPercentage = () => {
        setEditingJobOrder(prev => prev ? ({
            ...prev,
            discountPercentage: undefined,
        }) : null);
    };

    const handleJobVatPercentageChange = (pctValue: string) => {
        if (!editingJobOrder) return;
        const pct = pctValue === '' ? undefined : parseFloat(pctValue);
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);

        const vatAmt = (pct !== undefined && !isNaN(pct) && netAfterDisc > 0)
            ? Math.round(((netAfterDisc * pct) / 100) * 100) / 100
            : undefined;

        const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + (vatAmt || 0) + otherTaxesTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            vatPercentage: pct !== undefined && !isNaN(pct) ? pct : undefined,
            vat: vatAmt !== undefined ? vatAmt : undefined,
            finalCost: finalCost,
        }) : null);
    };

    const handleJobVatAmountChange = (amtValue: string) => {
        if (!editingJobOrder) return;
        const amt = amtValue === '' ? undefined : parseFloat(amtValue);
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);

        const pct = (amt !== undefined && !isNaN(amt) && netAfterDisc > 0)
            ? Math.round(((amt / netAfterDisc) * 100) * 100) / 100
            : undefined;

        const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + (amt || 0) + otherTaxesTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            vat: amt !== undefined && !isNaN(amt) ? amt : undefined,
            vatPercentage: pct !== undefined ? pct : undefined,
            finalCost: finalCost,
        }) : null);
    };

    const handleAddOtherTax = (defTax?: Tax) => {
        if (!editingJobOrder) return;
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);

        const newTaxId = defTax?.id || `tax_${Date.now()}`;
        const newTaxName = defTax?.name || 'Tax';
        const newTaxRate = defTax?.rate ?? 5;
        const newTaxAmt = Math.round(((netAfterDisc * newTaxRate) / 100) * 100) / 100;

        const currentOther = editingJobOrder.otherTaxes || [];
        if (defTax && currentOther.some(t => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase())) {
            return;
        }

        const updated = [
            ...currentOther,
            {
                id: newTaxId,
                name: newTaxName,
                rate: newTaxRate,
                amount: newTaxAmt,
                type: (defTax?.type || 'Added') as 'Included' | 'Added',
            }
        ];

        const vatAmt = editingJobOrder.vat || (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
        const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            otherTaxes: updated,
            finalCost,
        }) : null);
    };

    const handleRemoveOtherTax = (taxId: string) => {
        if (!editingJobOrder) return;
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);

        const updated = (editingJobOrder.otherTaxes || []).filter(t => t.id !== taxId);
        const vatAmt = editingJobOrder.vat || (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
        const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            otherTaxes: updated,
            finalCost,
        }) : null);
    };

    const handleOtherTaxChange = (taxId: string, field: 'name' | 'rate' | 'amount', value: string) => {
        if (!editingJobOrder) return;
        const subtotal = calculateJobSubtotal(editingJobOrder);
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (subtotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDisc = Math.max(0, subtotal - discountAmt);

        const updated = (editingJobOrder.otherTaxes || []).map(t => {
            if (t.id !== taxId) return t;
            if (field === 'name') {
                return { ...t, name: value };
            }
            if (field === 'rate') {
                const rateNum = value === '' ? 0 : parseFloat(value);
                const amt = (!isNaN(rateNum) && netAfterDisc > 0)
                    ? Math.round(((netAfterDisc * rateNum) / 100) * 100) / 100
                    : 0;
                return { ...t, rate: !isNaN(rateNum) ? rateNum : 0, amount: amt };
            }
            if (field === 'amount') {
                const amtNum = value === '' ? 0 : parseFloat(value);
                const rate = (!isNaN(amtNum) && netAfterDisc > 0)
                    ? Math.round(((amtNum / netAfterDisc) * 100) * 100) / 100
                    : 0;
                return { ...t, amount: !isNaN(amtNum) ? amtNum : 0, rate };
            }
            return t;
        });

        const vatAmt = editingJobOrder.vat || (editingJobOrder.vatPercentage ? (netAfterDisc * editingJobOrder.vatPercentage) / 100 : 0);
        const otherTotal = updated.reduce((acc, t) => acc + (t.amount || 0), 0);
        const finalCost = Math.round((netAfterDisc + vatAmt + otherTotal) * 100) / 100;

        setEditingJobOrder(prev => prev ? ({
            ...prev,
            otherTaxes: updated,
            finalCost,
        }) : null);
    };

    const handleSaveJobOrder = async () => {
        if (!editingJobOrder || !loggedInUser?.businessId) return;

        if (!editingJobOrder.customerName) {
            toast({ title: "Customer Name Required", variant: "destructive" }); return;
        }
        if (!editingJobOrder.description) {
            toast({ title: "Description Required", variant: "destructive" }); return;
        }
        
        let finalItems = editingJobOrder.items || [];
        let finalCost;

        const isRental = editingJobOrder.type === 'Rental';
        const orderRentalDays = (editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? editingJobOrder.rentalDays : undefined;
        const defaultDays = orderRentalDays || 1;
        const orderRatePerDay = editingJobOrder.rentalRatePerDay || 0;

        if (isRental && finalItems.length === 0 && orderRatePerDay > 0) {
            finalItems = [{
                id: uid(),
                serialNumber: '1',
                description: editingJobOrder.description || 'Rental Equipment',
                quantity: 1,
                price: orderRatePerDay,
                rentalDays: orderRentalDays,
                remark: 'Rental',
            }];
        }

        const calculatedEquipmentTotal = isRental
            ? finalItems.reduce((acc, item) => {
                const itemDays = (item.rentalDays && item.rentalDays > 0) ? item.rentalDays : defaultDays;
                return acc + (item.price || 0) * (item.quantity || 1) * itemDays;
              }, 0)
            : finalItems.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);

        const rentalChargesTotal = isRental
            ? (editingJobOrder.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
            : 0;

        const calculatedGrossTotal = calculatedEquipmentTotal + rentalChargesTotal;
        const discountAmt = editingJobOrder.discount || (editingJobOrder.discountPercentage ? (calculatedGrossTotal * editingJobOrder.discountPercentage) / 100 : 0);
        const netAfterDiscount = Math.max(0, calculatedGrossTotal - discountAmt);
        const vatAmt = editingJobOrder.vat || (editingJobOrder.vatPercentage ? (netAfterDiscount * editingJobOrder.vatPercentage) / 100 : 0);
        const otherTaxesTotal = (editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0);
        finalCost = Math.round((netAfterDiscount + vatAmt + otherTaxesTotal) * 100) / 100;

        const liveJob = editingJobOrder.id
            ? jobOrders.find(jo => jo.id === editingJobOrder.id)
            : undefined;

        if (canViewFinancials && isDirectAmount) {
            const existingFirst = finalItems[0];
            const gross = existingFirst?.price || calculatedGrossTotal || (finalCost + discountAmt - vatAmt);
            finalItems = [{
                ...(existingFirst || {}),
                id: existingFirst?.id || uid(), // reuse id if editing
                serialNumber: '1',
                description: editingJobOrder.description || 'Direct Amount Entry',
                quantity: existingFirst?.quantity || 1,
                price: gross,
                remark: existingFirst?.isCompleted
                    ? resolveCompletedItemRemark(existingFirst.remark)
                    : (existingFirst?.remark || 'Direct Amount Entry'),
            }];
        }
        
        const totalPaid = (editingJobOrder.payments || []).reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        let paymentStatus: PaymentStatus = editingJobOrder.paymentStatus || 'Unpaid';
        let finalPayments = [...(editingJobOrder.payments || [])];
        
        if (paymentStatus === 'Fully Paid') {
            if (finalPayments.length === 0 || (finalPayments.length === 1 && finalPayments[0].amount !== finalCost)) {
                finalPayments = [{
                    id: finalPayments[0]?.id || uid(),
                    date: finalPayments[0]?.date || new Date().toISOString(),
                    amount: finalCost,
                    method: finalPayments[0]?.method || (paymentTypes[0]?.name || 'Bank Transfer'),
                }];
            }
        } else if (paymentStatus === 'Unpaid') {
            finalPayments = [];
        } else if (finalCost > 0 && totalPaid >= finalCost) {
            paymentStatus = 'Fully Paid';
        } else if (totalPaid > 0) {
            paymentStatus = 'Partially Paid';
        }

        let finalJobNumber = editingJobOrder.jobOrderNumber;
        if (!finalJobNumber || finalJobNumber.includes('-CUST-')) {
            finalJobNumber = generateNewJobNumber(editingJobOrder.customerName, editingJobOrder.date);
        }

        const effectiveMovements = (liveJob?.movements && liveJob.movements.length >= (editingJobOrder.movements || []).length)
            ? liveJob.movements
            : (editingJobOrder.movements || []);
        const effectiveHistory = (liveJob?.generatedHistory && liveJob.generatedHistory.length >= (editingJobOrder.generatedHistory || []).length)
            ? liveJob.generatedHistory
            : (editingJobOrder.generatedHistory || []);
        const effectiveSignedWaybills = (liveJob?.signedWaybillDocuments && liveJob.signedWaybillDocuments.length >= (editingJobOrder.signedWaybillDocuments || []).length)
            ? liveJob.signedWaybillDocuments
            : (editingJobOrder.signedWaybillDocuments || []);

        const reconciliationBase: Partial<JobOrder> | undefined = liveJob
            ? {
                ...liveJob,
                movements: effectiveMovements,
                generatedHistory: effectiveHistory,
                signedWaybillDocuments: effectiveSignedWaybills,
            }
            : (editingJobOrder.id ? editingJobOrder : undefined);

        const sanitizedItems = finalItems.map((it, idx) => {
            const liveItem = liveJob?.items?.find(li => li.id === it.id)
                || (liveJob?.items && liveJob.items.length === finalItems.length ? liveJob.items[idx] : undefined);
            const itemQty = Math.max(1, it.quantity || 1);

            const historyDelivered = reconciliationBase
                ? getEffectiveItemCustomerDeliveredQty(reconciliationBase, it)
                : 0;
            const formDelivered = it.waybilledQuantity ?? (it.waybilled ? itemQty : 0);
            const liveDelivered = liveItem ? (liveItem.waybilledQuantity ?? (liveItem.waybilled ? itemQty : 0)) : 0;
            const preservedDelivered = Math.min(itemQty, Math.max(formDelivered, liveDelivered, historyDelivered));
            const isItemDelivered = preservedDelivered >= itemQty;

            const formCompleted = it.completedQuantity ?? (it.isCompleted ? itemQty : 0);
            const liveCompleted = liveItem ? (liveItem.completedQuantity ?? (liveItem.isCompleted ? itemQty : 0)) : 0;
            const preservedCompleted = Math.min(itemQty, Math.max(formCompleted, liveCompleted, preservedDelivered));
            const isItemCompleted = preservedCompleted >= itemQty;

            const clean: Record<string, any> = {
                ...(liveItem || {}),
                ...it,
                waybilledQuantity: preservedDelivered,
                waybilled: isItemDelivered,
                completedQuantity: preservedCompleted,
                isCompleted: isItemCompleted,
                completedStages: (it.completedStages && it.completedStages.length > 0)
                    ? it.completedStages
                    : (liveItem?.completedStages || []),
                remark: isItemCompleted
                    ? resolveCompletedItemRemark(it.remark || liveItem?.remark)
                    : (it.remark || liveItem?.remark || 'Pending'),
            };
            if (isRental && isItemCompleted) {
                clean.preRentalInspected = true;
            }
            clean.rentalDays = isRental ? (it.rentalDays || orderRentalDays || null) : null;
            clean.inventoryItemId = it.inventoryItemId || liveItem?.inventoryItemId || null;
            for (const [k, v] of Object.entries(clean)) {
                if (v === undefined) clean[k] = null;
            }
            return clean as JobOrderItem;
        });

        const allSanitizedDelivered = sanitizedItems.length > 0 && sanitizedItems.every(
            i => (i.waybilledQuantity ?? (i.waybilled ? i.quantity : 0)) >= (i.quantity || 1)
        );
        const allSanitizedCompleted = sanitizedItems.length > 0 && sanitizedItems.every(
            i => (i.completedQuantity ?? (i.isCompleted ? i.quantity : 0)) >= (i.quantity || 1)
        );

        let preservedStatus: JobOrder['status'] = (liveJob?.status || editingJobOrder.status || 'Not Started') as JobOrder['status'];
        if (preservedStatus !== 'Billed') {
            if (allSanitizedDelivered) {
                preservedStatus = isRental
                    ? (preservedStatus === 'Completed' ? 'Completed' : 'Rented Out')
                    : 'Completed';
            } else if (allSanitizedCompleted && preservedStatus === 'Not Started') {
                preservedStatus = 'Completed';
            }
        }

        const rawJobOrderData: Record<string, any> = {
            jobOrderNumber: finalJobNumber,
            customerId: editingJobOrder.customerId || '',
            customerName: editingJobOrder.customerName || 'N/A',
            customerAddress: editingJobOrder.customerAddress || null,
            description: editingJobOrder.description || '',
            generalRemark: editingJobOrder.generalRemark || '',
            date: editingJobOrder.date || liveJob?.date || new Date().toISOString(),
            createdAt: editingJobOrder.id
                ? ((liveJob as any)?.createdAt || (editingJobOrder as any).createdAt || (liveJob as any)?.created_at || (editingJobOrder as any).created_at || editingJobOrder.date || liveJob?.date || new Date().toISOString())
                : (editingJobOrder.date || new Date().toISOString()),
            expirationExtendedAt: editingJobOrder.id
                ? ((liveJob as any)?.expirationExtendedAt ?? (editingJobOrder as any).expirationExtendedAt ?? null)
                : null,
            deadline: editingJobOrder.deadline || new Date().toISOString(),
            type: editingJobOrder.type || 'Order',
            currency: editingJobOrder.currency || currency || 'NGN',
            exchangeRate: (typeof editingJobOrder.exchangeRate === 'number' && editingJobOrder.exchangeRate > 0)
                ? editingJobOrder.exchangeRate
                : ((exchangeRates && exchangeRates[editingJobOrder.currency || currency || 'NGN']) || 1),
            rateDate: editingJobOrder.rateDate || new Date().toISOString(),
            isRateLocked: true,
            rentalDays: isRental ? (orderRentalDays || null) : null,
            rentalStartDate: isRental ? (editingJobOrder.rentalStartDate || editingJobOrder.date || null) : null,
            rentalEndDate: isRental ? (editingJobOrder.rentalEndDate || null) : null,
            rentalRatePerDay: isRental ? (editingJobOrder.rentalRatePerDay || 0) : null,
            rentalCharges: isRental ? (editingJobOrder.rentalCharges || []) : [],
            status: preservedStatus,
            paymentStatus: paymentStatus,
            payments: finalPayments,
            items: sanitizedItems,
            businessId: loggedInUser.businessId,
            requestDocuments: editingJobOrder.requestDocuments || editingJobOrder.customerRequestDocuments || [],
            customerRequestDocuments: editingJobOrder.customerRequestDocuments || editingJobOrder.requestDocuments || [],
            finalCost: finalCost,
            discount: editingJobOrder.discount !== undefined ? editingJobOrder.discount : null,
            discountPercentage: editingJobOrder.discountPercentage !== undefined ? editingJobOrder.discountPercentage : null,
            vat: editingJobOrder.vat !== undefined ? editingJobOrder.vat : null,
            vatPercentage: editingJobOrder.vatPercentage !== undefined ? editingJobOrder.vatPercentage : null,
            otherTaxes: (editingJobOrder.otherTaxes || []).map(t => ({
                id: t.id,
                name: t.name,
                rate: t.rate || 0,
                amount: t.amount || 0,
                type: t.type || 'Added',
            })),
            movements: effectiveMovements,
            generatedHistory: effectiveHistory,
            signedWaybillDocuments: effectiveSignedWaybills,
            poBypass: liveJob?.poBypass ?? editingJobOrder.poBypass ?? null,
            poNumber: (editingJobOrder.poNumbers && editingJobOrder.poNumbers.length > 0)
                ? (editingJobOrder.poNumbers.find(p => p.poNumber && p.poNumber.trim())?.poNumber || editingJobOrder.poNumber || '')
                : (editingJobOrder.poNumber || ''),
            poNumbers: (editingJobOrder.poNumbers || [])
                .filter(p => p && p.poNumber && p.poNumber.trim())
                .map((p, idx) => ({
                    id: p.id || `po_${idx}`,
                    poNumber: p.poNumber.trim(),
                    percentage: typeof p.percentage === 'number' ? p.percentage : null,
                    suffix: p.suffix || String.fromCharCode(65 + idx),
                })),
            poDocuments: editingJobOrder.poDocuments || liveJob?.poDocuments || [],
            contactPerson: editingJobOrder.contactPerson || '',
        };

        const jobOrderData: Record<string, any> = {};
        for (const [key, val] of Object.entries(rawJobOrderData)) {
            jobOrderData[key] = val === undefined ? null : val;
        }
    
        try {
            if (editingJobOrder.id) {
                const jobOrderId = editingJobOrder.id;
                await updateDoc(doc(db, 'job_orders', jobOrderId), jobOrderData);
                const updatedJobOrder = { ...(liveJob || {}), ...jobOrderData, id: jobOrderId } as JobOrder;
                setJobOrders(prev => prev.map(jo => jo.id === jobOrderId ? updatedJobOrder : jo));
                setSelectedJobOrder(updatedJobOrder);
                toast({ title: "Job Order Updated" });
            } else {
                const newDoc = await addDoc(collection(db, 'job_orders'), jobOrderData);
                const newJobOrder = { ...jobOrderData, id: newDoc.id } as JobOrder;
                setJobOrders(prev => [newJobOrder, ...prev.filter(jo => jo.id !== newJobOrder.id)]);
                handleSelectJobOrder(newJobOrder);
                toast({ title: "Job Order Created" });
            }
            setIsJobOrderDialogOpen(false);
            setEditingJobOrder(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error saving Job Order", description: error.message, variant: "destructive" });
        }
    };
    
    const handleJobAction = async (jobId: string, newStatus: JobOrder['status']) => {
        const job = jobOrders.find(j => j.id === jobId);
        if (!job) {
            toast({ title: "Error", description: "Job order not found.", variant: "destructive" });
            return;
        }

        const isSaleOrRental = newStatus === 'Completed' || newStatus === 'Rented Out';
        const completedItemsPayload = isSaleOrRental
            ? (job.items || []).map(it => ({
                ...it,
                completedQuantity: it.quantity,
                isCompleted: true,
                remark: resolveCompletedItemRemark(it.remark),
                ...(job.type === 'Rental' ? { preRentalInspected: true } : {}),
            }))
            : null;
        const itemsFromInventory = job.items.filter(item => item.inventoryItemId);

        if (!isSaleOrRental || itemsFromInventory.length === 0) {
            const extraReviewFields =
                newStatus === 'In Progress'
                    ? {
                          workflowStage: 'approved' as const,
                          assignedToIds: [] as string[],
                          ...(job.approvedById ? {} : loggedInUser?.id ? { approvedById: loggedInUser.id } : {}),
                      }
                    : {};
            const updatePayload = sanitizeFirestoreData(
                completedItemsPayload
                    ? { status: newStatus, items: completedItemsPayload, ...extraReviewFields }
                    : { status: newStatus, ...extraReviewFields }
            );
            await updateDoc(doc(db, 'job_orders', jobId), updatePayload);
            setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, ...updatePayload } : j));
            setSelectedJobOrder(prev => prev && prev.id === jobId ? { ...prev, ...updatePayload } : prev);
            toast({ title: `Job ${newStatus}`, description: newStatus === 'In Progress' ? "Moved to In Progress & Workshop." : "The job status has been updated." });
            return;
        }

        try {
            await runTransaction(db, async (transaction) => {
                const jobRef = doc(db, 'job_orders', jobId);
                
                const inventoryChecks = await Promise.all(
                    itemsFromInventory.map(async (item) => {
                        if (!item.inventoryItemId) { throw new Error(`Item "${item.description}" is not a valid stock item.`); }
                        const invRef = doc(db, 'inventory', item.inventoryItemId);
                        const invDoc = await transaction.get(invRef);
                        if (!invDoc.exists()) { throw new Error(`Inventory item "${item.description}" not found.`); }
                        const invData = invDoc.data();
                        // Allow stock deduction even if quantity drops below zero (deficit stock)
                        return { ref: invRef, newQuantity: (invData.quantity || 0) - item.quantity };
                    })
                );

                inventoryChecks.forEach(update => {
                    transaction.update(update.ref, { quantity: update.newQuantity });
                });
                
                if (newStatus === 'Completed') {
                    const jobRequestsQuery = query(collection(db, "requests"), where("jobOrderId", "==", jobId));
                    const jobRequestsSnapshot = await getDocs(jobRequestsQuery);
                    jobRequestsSnapshot.forEach(requestDoc => {
                        const requestData = requestDoc.data() as Request;
                        const updatedRequestItems = requestData.items.map(item => ({
                            ...item,
                            utilizedQuantity: item.quantity 
                        }));
                        transaction.update(requestDoc.ref, { items: updatedRequestItems, status: 'Completed' });
                    });
                }
                
                const txPayload = sanitizeFirestoreData(
                    completedItemsPayload ? { status: newStatus, items: completedItemsPayload } : { status: newStatus }
                );
                transaction.update(jobRef, txPayload);
            });
            if (completedItemsPayload) {
                setJobOrders(prev => prev.map(j => j.id === jobId ? { ...j, status: newStatus, items: completedItemsPayload } : j));
                setSelectedJobOrder(prev => prev && prev.id === jobId ? { ...prev, status: newStatus, items: completedItemsPayload } : prev);
            }
            toast({ title: `Job ${newStatus}`, description: "The job status has been updated and inventory deducted." });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: `Error Updating Job`, description: error.message, variant: "destructive" });
        }
    };

    const handleMoveToWorkFlow = (jobId: string) => {
        const target = jobOrders.find(j => j.id === jobId);
        if (target) {
            setJobReviewModal({ jobOrder: target, mode: 'authorize_to_workshop' });
        }
    };

    const handleApproveJobOrderToWorkshop = (job: JobOrder) => {
        setJobReviewModal({ jobOrder: job, mode: 'authorize_to_workshop' });
    };

    const handleConfirmJobReviewModal = async ({
        mode,
        selectedUserId,
        note,
    }: {
        mode: ReviewModalActionMode;
        selectedUserId?: string;
        note: string;
    }) => {
        if (!jobReviewModal?.jobOrder || !loggedInUser || !selectedUserId) return;
        const targetUser = users.find((u) => u.id === selectedUserId);
        if (!targetUser) return;
        try {
            if (mode === "authorize_to_workshop") {
                const updated = await approveJobOrderInSequence({
                    jobOrder: jobReviewModal.jobOrder,
                    actorUser: loggedInUser,
                    authorizerUser: targetUser,
                    approvalNote: note,
                });
                setJobOrders(prev => prev.map(j => j.id === updated.id ? updated : j));
                setSelectedJobOrder(prev => prev && prev.id === updated.id ? updated : prev);
                toast({
                    title: "Job Order Authorized & Sent to Workshop",
                    description: `#${updated.jobOrderNumber} authorized by ${targetUser.name} and moved to In Progress & Workshop.`,
                });
            } else {
                const updated = await moveJobOrderToReview({
                    jobOrder: jobReviewModal.jobOrder,
                    reviewerUser: targetUser,
                    actorUser: loggedInUser,
                    note,
                });
                setJobOrders(prev => prev.map(j => j.id === updated.id ? updated : j));
                setSelectedJobOrder(prev => prev && prev.id === updated.id ? updated : prev);
                toast({
                    title: "Assigned for Review",
                    description: `Job #${updated.jobOrderNumber} moved to In Review tab and assigned to ${targetUser.name}.`,
                });
            }
        } catch (err: any) {
            toast({ title: "Action Failed", description: err.message || "Could not update job order.", variant: "destructive" });
        }
    };

    const handleAddRentalCharge = () => {
        if (!editingJobOrder) return;
        const newCharge: RentalCharge = {
            id: uid(),
            name: '',
            amount: 0,
        };
        setEditingJobOrder(prev => prev ? ({
            ...prev,
            rentalCharges: [...(prev.rentalCharges || []), newCharge]
        }) : null);
    };

    const handleRentalChargeChange = (chargeId: string, field: 'name' | 'amount', value: string | number) => {
        if (!editingJobOrder) return;
        const updatedCharges = (editingJobOrder.rentalCharges || []).map(c =>
            c.id === chargeId ? { ...c, [field]: value } : c
        );
        setEditingJobOrder(prev => prev ? ({ ...prev, rentalCharges: updatedCharges }) : null);
    };

    const handleRemoveRentalCharge = (chargeId: string) => {
        if (!editingJobOrder) return;
        const updatedCharges = (editingJobOrder.rentalCharges || []).filter(c => c.id !== chargeId);
        setEditingJobOrder(prev => prev ? ({ ...prev, rentalCharges: updatedCharges }) : null);
    };

    const handleOpenCallbackDialog = (job: JobOrder) => {
        setJobToCallBack(job);
        setComplaintSubject('');
        setComplaintText('');
        setIsCallbackDialogOpen(true);
    };
    
    const handleConfirmCallback = async () => {
        if (!jobToCallBack || !complaintText || !complaintSubject) {
            toast({ title: "Complaint Subject & Details Required", description: "Please enter a subject and describe the customer's complaint.", variant: 'destructive' });
            return;
        }

        try {
            const lastMovement = jobToCallBack.movements?.[jobToCallBack.movements.length - 1];
            const isCompleted = ['Completed', 'Billed', 'Rented Out'].includes(jobToCallBack.status);
            
            // Only add complaint if return is from Customer or job was already completed
            const shouldAddComplaint = isCompleted || (lastMovement && lastMovement.type === 'Customer');

            if (shouldAddComplaint) {
                const complaintData: Omit<Complaint, 'id' | 'businessId'> = {
                    jobOrderId: jobToCallBack.id,
                    customerId: jobToCallBack.customerId,
                    customerName: jobToCallBack.customerName,
                    subject: complaintSubject,
                    complaint: complaintText,
                    date: new Date().toISOString(),
                    status: 'Open',
                };
                await addComplaint(complaintData);
            }

            const updatedItems = jobToCallBack.items.map(item => ({
                ...item,
                completedStages: [],
                isCompleted: false, 
            }));

            await updateDoc(doc(db, 'job_orders', jobToCallBack.id), {
                status: 'In Progress',
                items: updatedItems,
                isTreated: false, 
            });

            toast({ title: "Job Called Back", description: shouldAddComplaint ? "Complaint logged and workflow reset." : "Workflow reset. Job returned from partner." });
            setIsCallbackDialogOpen(false);
            setJobToCallBack(null);

        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Calling Back Job", description: error.message, variant: "destructive" });
        }
    };

    const handleDeleteJobOrder = async (jobOrder: JobOrder) => {
        if (!loggedInUser?.businessId) return;
        try {
            await archiveAndSoftDelete({
                collectionName: 'job_orders',
                id: jobOrder.id,
                docData: jobOrder,
                user: loggedInUser,
                businessId: loggedInUser.businessId,
            });
            
            toast({ title: "Job Order Deleted", description: "The job order and all its associated files have been deleted.", variant: "destructive" });
            if (selectedJobOrder?.id === jobOrder.id) {
                setSelectedJobOrder(null);
            }
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error deleting Job Order", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenItemDialog = (item: JobOrderItem | null) => {
        if (!editingJobOrder) return;
        const serialNumber = ((editingJobOrder.items?.length || 0) + 1).toString();
        const defaultDays = editingJobOrder.rentalDays || 1;
        const newItem = item ? { ...item, rentalDays: item.rentalDays || defaultDays } : { ...EMPTY_JOB_ORDER_ITEM, id: uid(), serialNumber, rentalDays: defaultDays };
        setEditingItem(newItem);
        setIsManualItem(!newItem.inventoryItemId);
        setIsItemDialogOpen(true);
    };

    const handleSaveItem = () => {
        if (!editingItem || !editingJobOrder) return;
        
        if (!editingItem.description) {
            toast({ title: "Equipment Description Required", description: "Please provide a description for the item.", variant: "destructive" });
            return;
        }

        let newItems = [...(editingJobOrder.items || [])];
        const existingItemIndex = newItems.findIndex(i => i.id === editingItem.id);

        if (existingItemIndex > -1) {
            newItems[existingItemIndex] = editingItem;
        } else {
            newItems.push(editingItem);
        }
        
        setEditingJobOrder(prev => ({...prev, items: newItems}));

        toast({ title: `Job Item ${existingItemIndex > -1 ? 'Updated' : 'Added'}` });
        setIsItemDialogOpen(false);
        setEditingItem(null);
    }

    const handleSaveSheetItems = (sheetItems: SheetItemResult[]) => {
        if (!editingJobOrder) return;
        const defaultDays = editingJobOrder.rentalDays || 1;
        const newItems: JobOrderItem[] = sheetItems.map((si, idx) => ({
            id: uid(),
            serialNumber: si.sn || String(idx + 1),
            description: si.description,
            quantity: si.quantity || 1,
            price: si.unitPrice || 0,
            rentalDays: defaultDays,
            remark: 'Pending',
        }));

        setEditingJobOrder(prev => prev ? ({ ...prev, items: newItems }) : prev);

        toast({
            title: "Sheet Items Applied!",
            description: `Loaded ${newItems.length} item(s) into Job Order.`,
        });
    };

    const handleDeleteItem = (itemId: string) => {
        if (!editingJobOrder) return;
        const newItems = (editingJobOrder.items || []).filter(i => i.id !== itemId);
        setEditingJobOrder(prev => ({...prev, items: newItems}));
        toast({ title: "Item Removed", variant: "destructive" });
    }

    const handleConfirmPosPicks = (picks: SelectedInventoryPick[]) => {
        if (!editingJobOrder) return;
        const existing = editingJobOrder.items || [];
        const baseIndex = existing.length;
        const isRental = editingJobOrder.type === 'Rental';
        const defaultDays = (editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? editingJobOrder.rentalDays : 0;

        const newItems: JobOrderItem[] = picks.map((p, idx) => ({
            id: uid(),
            serialNumber: (baseIndex + idx + 1).toString(),
            description: p.name,
            quantity: p.quantity,
            // For Rental orders: inventory sale price is NOT rental price. Default to Rate / Day if set, else 0!
            price: isRental ? (editingJobOrder.rentalRatePerDay || 0) : (p.price || 0),
            rentalDays: isRental ? (defaultDays > 0 ? defaultDays : undefined) : undefined,
            remark: isRental ? 'For Rent' : 'Pending',
            inventoryItemId: p.inventoryItemId || null,
        }));

        const combined = [...existing, ...newItems];
        setEditingJobOrder(prev => prev ? ({ ...prev, items: combined }) : null);
        setIsInventoryPosOpen(false);
        toast({
            title: isRental ? "Rental Items Added" : "Items Added",
            description: isRental 
                ? `Added ${newItems.length} item(s). Please enter the Rate / Day for each rental item.`
                : `Added ${newItems.length} item(s) from inventory catalog.`,
        });
    };

    const handleUpdateItemPrice = (itemId: string, newPrice: number) => {
        setEditingJobOrder(prev => prev ? ({
            ...prev,
            items: (prev.items || []).map(it => it.id === itemId ? { ...it, price: newPrice } : it)
        }) : null);
    };

    const handleUpdateItemRentalDays = (itemId: string, newDays: number) => {
        setEditingJobOrder(prev => prev ? ({
            ...prev,
            items: (prev.items || []).map(it => it.id === itemId ? { ...it, rentalDays: newDays } : it)
        }) : null);
    };
    
    const handleExportTemplate = async () => {
        if (!loggedInUser?.businessId) return;
        const headers = ["S/N", "Part Number", "Equipment", "Quantity", "Price"];
        const csv = Papa.unparse([headers]);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const fileName = "job_order_items_template.csv";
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
        if (!file || !editingJobOrder) return;

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                try {
                    const newItems = results.data.map((row: any, index: number) => {
                        const serialNumber = row['S/N'] || String((editingJobOrder.items?.length || 0) + index + 1);
                        const partNumber = row['Part Number'] || row['Part No'] || row['Part #'] || row['Part No.'] || row.partNumber || '';
                        const description = row.Equipment || row.description;
                        const quantity = parseInt(row.Quantity || row.quantity, 10);
                        const price = parseFloat(row.Price || row.price);

                        if (!description || isNaN(quantity) || isNaN(price)) {
                            throw new Error(`Invalid data in row ${index + 2}. Required fields: S/N, Equipment, Quantity, Price.`);
                        }

                        return {
                            id: uid(),
                            description,
                            serialNumber,
                            partNumber: partNumber ? String(partNumber).trim() : undefined,
                            quantity,
                            price,
                            remark: 'Pending',
                            inventoryItemId: null,
                        };
                    });

                    const combinedItems = [...(editingJobOrder.items || []), ...newItems];
                    setEditingJobOrder(prev => ({ ...prev, items: combinedItems }));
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

        // Reset file input
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };


    const handleUploadComplete = (uploadedPaths: DocumentReference[]) => {
        if (!jobForUpload) return;
        
        const updatedDocs = [...(jobForUpload.requestDocuments || []), ...uploadedPaths];
        if (jobForUpload.id) {
            const jobRef = doc(db, 'job_orders', jobForUpload.id);
            updateDoc(jobRef, { requestDocuments: updatedDocs }).catch(e => console.error("Error updating job docs:", e));
        }
        
        setJobOrders(prev => prev.map(jo => 
            jo.id === jobForUpload.id ? { ...jo, requestDocuments: updatedDocs, isFiled: true } : jo
        ));
        if (selectedJobOrder?.id === jobForUpload.id) {
            setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled: true } : null);
        }
        if (editingJobOrder && (editingJobOrder.id === jobForUpload.id || !jobForUpload.id)) {
            setEditingJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled: true } : null);
        }

        toast({ title: 'Uploads & Filing Complete!', description: 'Your documents have been filed and linked to the job order.'});
        setJobForUpload(null);
    };

    const handleUnlinkComplete = (updatedDocs: DocumentReference[]) => {
        if (!jobForUpload) return;
        const isFiled = updatedDocs.length > 0;
        setJobOrders(prev => prev.map(jo => 
            jo.id === jobForUpload.id ? { ...jo, requestDocuments: updatedDocs, isFiled } : jo
        ));
        if (selectedJobOrder?.id === jobForUpload.id) {
            setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled } : null);
        }
        if (editingJobOrder && (editingJobOrder.id === jobForUpload.id || !jobForUpload.id)) {
            setEditingJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled } : null);
        }
    };

    const renderFilingStatus = (job: JobOrder) => {
        const docsCount = job.requestDocuments?.length || 0;
        if (job.isFiled) {
            return (
                <Badge
                    variant="outline"
                    className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1 px-1.5 py-0.5 shrink-0"
                    title={`Filed into: ${job.filedFolderPath || 'File Manager'}`}
                >
                    <FolderCheck className="h-3 w-3 text-emerald-600" />
                    <span>Filed {docsCount > 0 ? `(${docsCount})` : ''}</span>
                </Badge>
            );
        }
        if (docsCount > 0) {
            return (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                        e.stopPropagation();
                        setJobForUpload(job);
                        setIsUploadDialogOpen(true);
                    }}
                    className="h-5 text-[10px] px-1.5 text-amber-700 border-amber-300 bg-amber-50/60 hover:bg-amber-100 gap-1 font-medium shrink-0"
                    title="Attached documents not yet filed. Click to file into File Manager."
                >
                    <FolderUp className="h-3 w-3 text-amber-600" />
                    <span>File Docs ({docsCount})</span>
                </Button>
            );
        }
        return (
            <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                    e.stopPropagation();
                    setJobForUpload(job);
                    setIsUploadDialogOpen(true);
                }}
                className="h-5 text-[10px] px-1.5 text-muted-foreground hover:text-foreground gap-1 border border-dashed border-border hover:border-foreground/40 shrink-0"
                title="Link from File Manager or Upload new"
            >
                <Paperclip className="h-3 w-3" />
                <span>Link File</span>
            </Button>
        );
    };

    const handleToggleDocumentPrivacy = async (docPath: string) => {
        if (!selectedJobOrder) return;
        
        const updatedDocs = (selectedJobOrder.requestDocuments || []).map(doc => {
            const path = typeof doc === 'string' ? doc : doc.path;
            if (path === docPath) {
                const currentPrivacy = typeof doc === 'string' ? false : (doc.isPrivate || false);
                return { path: path, isPrivate: !currentPrivacy };
            }
            return typeof doc === 'string' ? { path: doc, isPrivate: false } : doc;
        });

        await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), { requestDocuments: updatedDocs });
        
        setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
        setJobOrders(prev => prev.map(jo => jo.id === selectedJobOrder.id ? { ...jo, requestDocuments: updatedDocs } : jo));

        toast({ title: "Document Privacy Updated" });
    };

    const handleDeleteDocument = async (docPath: string) => {
        if (!selectedJobOrder || !loggedInUser?.businessId) return;

        try {
            await deleteItem(loggedInUser.businessId, { name: docPath, type: 'file', metadata: { size:0, updated: '', timeCreated: ''} }, '');

            const updatedDocs = (selectedJobOrder.requestDocuments || []).filter(doc => (typeof doc === 'string' ? doc : doc.path) !== docPath);
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), { requestDocuments: updatedDocs });

            setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs } : null);
            setJobOrders(prev => prev.map(jo => jo.id === selectedJobOrder.id ? { ...jo, requestDocuments: updatedDocs } : jo));

            toast({ title: "Document Deleted", description: "The document has been permanently deleted.", variant: "destructive" });

        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Deleting Document", description: error.message, variant: "destructive" });
        }
    };

    const handleUnlinkDocument = async (docPath: string) => {
        if (!selectedJobOrder) return;

        try {
            const updatedDocs = (selectedJobOrder.requestDocuments || []).filter(doc => (typeof doc === 'string' ? doc : doc.path) !== docPath);
            const isFiled = updatedDocs.length > 0;
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), { 
                requestDocuments: updatedDocs,
                isFiled: isFiled ? (selectedJobOrder.isFiled ?? true) : false,
                filedFolderPath: isFiled ? selectedJobOrder.filedFolderPath : null,
            });

            setSelectedJobOrder(prev => prev ? { ...prev, requestDocuments: updatedDocs, isFiled } : null);
            setJobOrders(prev => prev.map(jo => jo.id === selectedJobOrder.id ? { ...jo, requestDocuments: updatedDocs, isFiled } : jo));

            toast({ title: "Document Unlinked / Unattached", description: "The document has been detached from this job order. The original file remains in File Manager." });
        } catch (error: any) {
            console.error("Application error:", error);
            toast({ title: "Error Unlinking Document", description: error.message, variant: "destructive" });
        }
    };

    const handleUploadPoFromFiles = async (files: FileList, targetJobOrder?: JobOrder | null) => {
        const job = targetJobOrder || selectedJobOrder;
        if (!job || !loggedInUser?.businessId || !files || files.length === 0) return;

        setIsUploadingPo(true);
        const folder = `purchase_orders/${job.jobOrderNumber}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({
                    path: `${folder}/${file.name}`,
                    name: file.name,
                    isPrivate: false,
                    source: 'upload',
                });
            }

            const updatedPoDocs = [...(job.poDocuments || []), ...uploaded];
            await updateDoc(doc(db, 'job_orders', job.id), {
                poDocuments: updatedPoDocs,
            });

            const updatedJob = { ...job, poDocuments: updatedPoDocs };
            setSelectedJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));
            setWaybillJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setDocumentToPrint(prev => prev && prev.jobOrder.id === job.id ? {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    poDocuments: updatedPoDocs,
                },
            } : prev);

            toast({
                title: "Customer PO Uploaded",
                description: `${files.length} PO document(s) uploaded. Customer delivery waybill is now unlocked.`,
            });
        } catch (err: any) {
            console.error("PO upload error:", err);
            toast({
                title: "PO Upload Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setIsUploadingPo(false);
        }
    };

    const handleUploadPoDocument = async (event: React.ChangeEvent<HTMLInputElement>, targetJobOrder?: JobOrder | null) => {
        const files = event.target.files;
        if (files && files.length > 0) {
            await handleUploadPoFromFiles(files, targetJobOrder);
        }
        if (event.target) event.target.value = '';
    };

    const handleDeletePoDocument = async (docPath: string, targetJobOrder?: JobOrder | null) => {
        const job = targetJobOrder || selectedJobOrder;
        if (!job || !loggedInUser?.businessId) return;

        try {
            try {
                await deleteItem(loggedInUser.businessId, { name: docPath, type: 'file', metadata: { size: 0, updated: '', timeCreated: '' } }, '');
            } catch (storageErr) {
                console.warn("Storage deletion warning:", storageErr);
            }

            const updatedPoDocs = (job.poDocuments || []).filter(doc => (typeof doc === 'string' ? doc : doc.path) !== docPath);
            await updateDoc(doc(db, 'job_orders', job.id), {
                poDocuments: updatedPoDocs,
            });

            const updatedJob = { ...job, poDocuments: updatedPoDocs };
            setSelectedJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));
            setWaybillJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);

            toast({
                title: "PO Document Removed",
                description: "Customer PO document has been removed.",
            });
        } catch (error: any) {
            console.error("Error deleting PO document:", error);
            toast({
                title: "Error Removing PO Document",
                description: error.message,
                variant: "destructive",
            });
        }
    };

    const handleUploadCustomerRequestFromFiles = async (files: FileList, targetJobOrder?: JobOrder | null) => {
        const job = targetJobOrder || selectedJobOrder;
        if (!job || !loggedInUser?.businessId || !files || files.length === 0) return;

        setIsUploadingCustomerRequest(true);
        const folder = `customer_requests/${job.jobOrderNumber}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({
                    path: `${folder}/${file.name}`,
                    name: file.name,
                    isPrivate: false,
                    source: 'upload',
                });
            }

            const currentDocs = (job.customerRequestDocuments && job.customerRequestDocuments.length > 0)
                ? job.customerRequestDocuments
                : (job.requestDocuments || []);
            const updatedRequestDocs = [...currentDocs, ...uploaded];

            await updateDoc(doc(db, 'job_orders', job.id), {
                customerRequestDocuments: updatedRequestDocs,
                requestDocuments: updatedRequestDocs,
            });

            const updatedJob = { ...job, customerRequestDocuments: updatedRequestDocs, requestDocuments: updatedRequestDocs };
            setSelectedJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));
            setDocumentToPrint(prev => prev && prev.jobOrder.id === job.id ? {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    customerRequestDocuments: updatedRequestDocs,
                    requestDocuments: updatedRequestDocs,
                },
            } : prev);

            toast({
                title: "Customer Request Uploaded",
                description: `${files.length} request / mail document(s) uploaded. Pre-quote audit evidence on file.`,
            });
        } catch (err: any) {
            console.error("Customer request upload error:", err);
            toast({
                title: "Request Upload Failed",
                description: err.message,
                variant: "destructive",
            });
        } finally {
            setIsUploadingCustomerRequest(false);
        }
    };

    const handleUploadCustomerRequestDocument = async (event: React.ChangeEvent<HTMLInputElement>, targetJobOrder?: JobOrder | null) => {
        const files = event.target.files;
        if (files && files.length > 0) {
            await handleUploadCustomerRequestFromFiles(files, targetJobOrder);
        }
        if (event.target) event.target.value = '';
    };

    const handleDeleteCustomerRequestDocument = async (docPath: string, targetJobOrder?: JobOrder | null) => {
        const job = targetJobOrder || selectedJobOrder;
        if (!job || !loggedInUser?.businessId) return;

        try {
            try {
                await deleteItem(loggedInUser.businessId, { name: docPath, type: 'file', metadata: { size: 0, updated: '', timeCreated: '' } }, '');
            } catch (storageErr) {
                console.warn("Storage deletion warning:", storageErr);
            }

            const currentDocs = (job.customerRequestDocuments && job.customerRequestDocuments.length > 0)
                ? job.customerRequestDocuments
                : (job.requestDocuments || []);
            const updatedRequestDocs = currentDocs.filter(doc => (typeof doc === 'string' ? doc : doc.path) !== docPath);

            await updateDoc(doc(db, 'job_orders', job.id), {
                customerRequestDocuments: updatedRequestDocs,
                requestDocuments: updatedRequestDocs,
            });

            const updatedJob = { ...job, customerRequestDocuments: updatedRequestDocs, requestDocuments: updatedRequestDocs };
            setSelectedJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));

            toast({
                title: "Request Document Removed",
                description: "Customer request document has been removed.",
            });
        } catch (error: any) {
            console.error("Error deleting request document:", error);
            toast({
                title: "Error Removing Request Document",
                description: error.message,
                variant: "destructive",
            });
        }
    };

    const printPreviewPoFileInputRef = useRef<HTMLInputElement>(null);
    const printPreviewRequestFileInputRef = useRef<HTMLInputElement>(null);
    const [isSavingPoNumber, setIsSavingPoNumber] = useState(false);

    const handleOpenSignedWaybillUpload = (targetWaybill?: GeneratedDocumentRecord | null) => {
        setSignedWaybillTargetRec(targetWaybill || null);
        setIsSignedWaybillDialogOpen(true);
    };

    const handleOpenSignedWaybillFromPrintPreview = () => {
        const liveJob = (documentToPrint?.jobOrder?.id
            ? jobOrders.find(j => j.id === documentToPrint.jobOrder.id)
            : null) || selectedJobOrder || documentToPrint?.jobOrder;
        if (!liveJob) return;
        const targetTranche = selectedWaybillTrancheIds.length === 1
            ? (liveJob.generatedHistory || []).find(h => h.id === selectedWaybillTrancheIds[0]) || null
            : null;
        handleOpenSignedWaybillUpload(targetTranche);
    };

    const handleUpdateInvoicePoNumber = async (newPoNumber: string, saveToJobOrder: boolean) => {
        setActivePoNumber(newPoNumber);
        const trimmed = newPoNumber.trim();

        setDocumentToPrint(prev => {
            if (!prev) return null;
            return {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    poNumber: trimmed,
                },
            };
        });

        if (!saveToJobOrder) return;
        const targetJob = (documentToPrint?.jobOrder?.id
            ? jobOrders.find(j => j.id === documentToPrint.jobOrder.id)
            : null) || selectedJobOrder || documentToPrint?.jobOrder;
        if (!targetJob) return;

        setIsSavingPoNumber(true);
        try {
            const updatePayload: Record<string, any> = {
                poNumber: trimmed || null,
            };

            let updatedPoNumbers = targetJob.poNumbers ? [...targetJob.poNumbers] : undefined;
            if (updatedPoNumbers && updatedPoNumbers.length > 0 && selectedPoIndex >= 0 && selectedPoIndex < updatedPoNumbers.length) {
                updatedPoNumbers[selectedPoIndex] = {
                    ...updatedPoNumbers[selectedPoIndex],
                    poNumber: trimmed,
                };
                updatePayload.poNumbers = updatedPoNumbers;
            }

            await updateDoc(doc(db, 'job_orders', targetJob.id), sanitizeFirestoreData(updatePayload));

            const updatedJob: JobOrder = {
                ...targetJob,
                poNumber: trimmed || undefined,
                ...(updatedPoNumbers ? { poNumbers: updatedPoNumbers } : {}),
            };
            setJobOrders(prev => prev.map(j => j.id === targetJob.id ? updatedJob : j));
            setSelectedJobOrder(prev => prev && prev.id === targetJob.id ? updatedJob : prev);
            setWaybillJobOrder(prev => prev && prev.id === targetJob.id ? updatedJob : prev);
            setDocumentToPrint(prev => prev && prev.jobOrder.id === targetJob.id ? {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    poNumber: trimmed || undefined,
                    ...(updatedPoNumbers ? { poNumbers: updatedPoNumbers } : {}),
                },
            } : prev);

            toast({
                title: "PO Number Saved",
                description: trimmed
                    ? `Customer PO # "${trimmed}" saved to Job #${targetJob.jobOrderNumber}.`
                    : `Customer PO # cleared on Job #${targetJob.jobOrderNumber}.`,
            });
        } catch (err: any) {
            console.error("Failed updating PO number:", err);
            toast({
                title: "Failed to Save PO Number",
                description: err?.message || "Could not update PO number on Job Order.",
                variant: "destructive",
            });
        } finally {
            setIsSavingPoNumber(false);
        }
    };

    const handleDeleteSignedWaybillDocument = async (docRef: DocumentReference | string, targetJobOrder?: JobOrder | null) => {
        const job = targetJobOrder || selectedJobOrder;
        if (!job || !loggedInUser?.businessId) return;
        const docPath = typeof docRef === 'string' ? docRef : docRef.path;

        try {
            try {
                await deleteItem(loggedInUser.businessId, { name: docPath, type: 'file', metadata: { size: 0, updated: '', timeCreated: '' } }, '');
            } catch (storageErr) {
                console.warn("Storage deletion warning:", storageErr);
            }

            const updatedSignedDocs = (job.signedWaybillDocuments || []).filter(
                d => (typeof d === 'string' ? d : d.path) !== docPath
            );
            const updatedHistory = (job.generatedHistory || []).map(h => {
                if (h.signedWaybillDocument?.path === docPath) {
                    return { ...h, signedWaybillDocument: null };
                }
                return h;
            });

            const safeUpdate = sanitizeFirestoreData({
                signedWaybillDocuments: updatedSignedDocs,
                generatedHistory: updatedHistory,
            });
            await updateDoc(doc(db, 'job_orders', job.id), safeUpdate);

            const updatedJob: JobOrder = {
                ...job,
                signedWaybillDocuments: updatedSignedDocs,
                generatedHistory: updatedHistory,
            };
            setSelectedJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJob : j));
            setWaybillJobOrder(prev => prev && prev.id === job.id ? updatedJob : prev);

            toast({
                title: "Signed Waybill Removed",
                description: "The signed waybill copy has been removed from this job order.",
            });
        } catch (error: any) {
            console.error("Error deleting signed waybill document:", error);
            toast({
                title: "Error Removing Signed Waybill",
                description: error.message,
                variant: "destructive",
            });
        }
    };

    const getSelectedInvoiceMergeEntries = useCallback((jobOrder?: JobOrder | null, overrideOpts?: { waybill: boolean; po: boolean; request: boolean }) => {
        const opts = overrideOpts || invoiceMergeOptions;
        if (!jobOrder) return [] as { docRef: DocumentReference | string; category: string }[];

        const ordered: { docRef: DocumentReference | string; category: string }[] = [];
        // Strict merge order: Invoice -> Signed Waybill -> Customer PO -> Customer Request
        if (opts.waybill) {
            const wbLookup = getSignedCustomerWaybills(jobOrder, selectedWaybillTrancheIds);
            wbLookup.docs.forEach((docRef, idx) => {
                ordered.push({
                    docRef: {
                        ...docRef,
                        name: docRef.name || docRef.waybillNumber || `Signed Waybill ${idx + 1}`,
                    },
                    category: 'Signed Waybill',
                });
            });
        }

        if (opts.po) {
            (jobOrder.poDocuments || []).forEach((docRef) => {
                ordered.push({ docRef, category: 'Customer PO' });
            });
        }

        if (opts.request) {
            const reqDocs = (jobOrder.customerRequestDocuments && jobOrder.customerRequestDocuments.length > 0)
                ? jobOrder.customerRequestDocuments
                : (jobOrder.requestDocuments || []);
            reqDocs.forEach((docRef) => {
                ordered.push({ docRef, category: 'Customer Request' });
            });
        }

        return ordered;
    }, [invoiceMergeOptions, selectedWaybillTrancheIds]);

    const getSelectedInvoiceMergeAttachments = useCallback((jobOrder?: JobOrder | null, overrideOpts?: { waybill: boolean; po: boolean; request: boolean }) => {
        return getSelectedInvoiceMergeEntries(jobOrder, overrideOpts).map(e => e.docRef);
    }, [getSelectedInvoiceMergeEntries]);

    const [mergedPreviewSheets, setMergedPreviewSheets] = useState<(PreviewableDocItem & { category: string })[]>([]);
    const [isLoadingMergedPreview, setIsLoadingMergedPreview] = useState(false);

    useEffect(() => {
        let cancelled = false;
        if (!isPrintDialogOpen || documentToPrint?.type !== 'Invoice') {
            setMergedPreviewSheets([]);
            setIsLoadingMergedPreview(false);
            return;
        }
        const hasMerge = invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request;
        if (!hasMerge) {
            setMergedPreviewSheets([]);
            setIsLoadingMergedPreview(false);
            return;
        }

        const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
        const entries = getSelectedInvoiceMergeEntries(liveJob);
        if (entries.length === 0) {
            setMergedPreviewSheets([]);
            setIsLoadingMergedPreview(false);
            return;
        }

        setIsLoadingMergedPreview(true);
        (async () => {
            try {
                const resolved = await Promise.all(
                    entries.map(async (entry) => {
                        const pathStr = typeof entry.docRef === 'string' ? entry.docRef : entry.docRef.path;
                        const nameStr = (typeof entry.docRef === 'object' && entry.docRef.name) || pathStr.split('/').pop() || 'Document';
                        let url = (typeof entry.docRef === 'object' && entry.docRef.url && entry.docRef.url.startsWith('http'))
                            ? entry.docRef.url
                            : (documentUrls[pathStr] || '');
                        if (!url && pathStr && loggedInUser?.businessId) {
                            url = await getPublicUrl(loggedInUser.businessId, pathStr);
                        }
                        const knownType = typeof entry.docRef === 'object' ? ((entry.docRef as any).type || (entry.docRef as any).contentType) : undefined;
                        return {
                            url,
                            name: nameStr,
                            type: inferDocumentMimeType(nameStr || pathStr || url, knownType),
                            category: entry.category,
                        };
                    })
                );
                if (!cancelled) {
                    setMergedPreviewSheets(resolved.filter(r => Boolean(r.url)));
                }
            } catch (err) {
                console.warn("Could not load merged preview attachments:", err);
                if (!cancelled) setMergedPreviewSheets([]);
            } finally {
                if (!cancelled) setIsLoadingMergedPreview(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [isPrintDialogOpen, documentToPrint?.type, documentToPrint?.jobOrder, invoiceMergeOptions, selectedWaybillTrancheIds, jobOrders, selectedJobOrder, getSelectedInvoiceMergeEntries, documentUrls, loggedInUser?.businessId]);

    const handleModalCustomerRequestUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (!files || files.length === 0 || !loggedInUser?.businessId) return;

        setIsUploadingModalRequest(true);
        const folder = `customer_requests/${editingJobOrder?.jobOrderNumber || 'drafts'}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({ path: `${folder}/${file.name}`, name: file.name, isPrivate: false, source: 'upload' });
            }
            setEditingJobOrder(prev => {
                if (!prev) return null;
                const existing = (prev.customerRequestDocuments && prev.customerRequestDocuments.length > 0)
                    ? prev.customerRequestDocuments
                    : (prev.requestDocuments || []);
                const combined = [...existing, ...uploaded];
                return {
                    ...prev,
                    customerRequestDocuments: combined,
                    requestDocuments: combined,
                };
            });
            toast({ title: "Request Attached", description: `${files.length} customer request document(s) attached.` });
        } catch (err: any) {
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsUploadingModalRequest(false);
            if (event.target) event.target.value = '';
        }
    };

    const handleRemoveModalCustomerRequest = (index: number) => {
        setEditingJobOrder(prev => {
            if (!prev) return null;
            const existing = (prev.customerRequestDocuments && prev.customerRequestDocuments.length > 0)
                ? prev.customerRequestDocuments
                : (prev.requestDocuments || []);
            const filtered = existing.filter((_, i) => i !== index);
            return {
                ...prev,
                customerRequestDocuments: filtered,
                requestDocuments: filtered,
            };
        });
    };

    const handleModalPoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (!files || files.length === 0 || !loggedInUser?.businessId) return;

        setIsUploadingModalPo(true);
        const folder = `purchase_orders/${editingJobOrder?.jobOrderNumber || 'drafts'}`;
        const uploaded: DocumentReference[] = [];

        try {
            for (let i = 0; i < files.length; i++) {
                const file = files[i];
                await uploadFile(loggedInUser.businessId, folder, file, () => {});
                uploaded.push({ path: `${folder}/${file.name}`, name: file.name, isPrivate: false, source: 'upload' });
            }
            setEditingJobOrder(prev => {
                if (!prev) return null;
                const existing = prev.poDocuments || [];
                return {
                    ...prev,
                    poDocuments: [...existing, ...uploaded],
                };
            });
            toast({ title: "PO Document Attached", description: `${files.length} client PO document(s) attached.` });
        } catch (err: any) {
            toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
        } finally {
            setIsUploadingModalPo(false);
            if (event.target) event.target.value = '';
        }
    };

    const handleRemoveModalPoDocument = (index: number) => {
        setEditingJobOrder(prev => {
            if (!prev) return null;
            const existing = prev.poDocuments || [];
            return {
                ...prev,
                poDocuments: existing.filter((_, i) => i !== index),
            };
        });
    };

    const handleOpenPoBypassDialog = (job: JobOrder) => {
        setBypassTargetJobOrder(job);
        const defaultAdmin = adminUsers.find(u => u.id === loggedInUser?.id) || adminUsers[0] || loggedInUser;
        setPoBypassAdminId(defaultAdmin?.id || '');
        setPoBypassReason('');
        setIsPoBypassDialogOpen(true);
    };

    const handleConfirmPoBypass = async () => {
        const targetJob = bypassTargetJobOrder || waybillJobOrder || selectedJobOrder;
        if (!targetJob) return;
        const authorizingUser = (users || []).find(u => u.id === poBypassAdminId) || loggedInUser;
        if (!authorizingUser) {
            toast({ title: "Admin Required", description: "Please select an Administrator authorizing the bypass.", variant: "destructive" });
            return;
        }

        setIsSubmittingPoBypass(true);
        try {
            const bypassRecord = {
                bypassed: true,
                authorizedById: authorizingUser.id,
                authorizedByName: authorizingUser.name,
                reason: poBypassReason.trim() || 'Management approval without PO upload',
                bypassedAt: new Date().toISOString()
            };

            await updateDoc(doc(db, 'job_orders', targetJob.id), {
                poBypass: bypassRecord
            });

            const updatedJobOrder: JobOrder = {
                ...targetJob,
                poBypass: bypassRecord
            };

            if (waybillJobOrder && waybillJobOrder.id === targetJob.id) {
                setWaybillJobOrder(updatedJobOrder);
            }
            if (selectedJobOrder && selectedJobOrder.id === targetJob.id) {
                setSelectedJobOrder(updatedJobOrder);
            }
            setJobOrders(prev => prev.map(j => j.id === targetJob.id ? updatedJobOrder : j));

            toast({
                title: "PO Bypass Authorized",
                description: `Customer delivery waybill authorization granted by ${authorizingUser.name}.`,
            });
            setIsPoBypassDialogOpen(false);
            setBypassTargetJobOrder(null);
        } catch (err: any) {
            console.error("Error authorizing PO bypass:", err);
            toast({
                title: "Authorization Failed",
                description: err?.message || "Could not save PO bypass authorization.",
                variant: "destructive"
            });
        } finally {
            setIsSubmittingPoBypass(false);
        }
    };

    const handleRevokePoBypass = async (job: JobOrder) => {
        try {
            await updateDoc(doc(db, 'job_orders', job.id), {
                poBypass: null
            });

            const updatedJobOrder: JobOrder = {
                ...job,
                poBypass: null
            };

            if (waybillJobOrder && waybillJobOrder.id === job.id) {
                setWaybillJobOrder(updatedJobOrder);
            }
            if (selectedJobOrder && selectedJobOrder.id === job.id) {
                setSelectedJobOrder(updatedJobOrder);
            }
            setJobOrders(prev => prev.map(j => j.id === job.id ? updatedJobOrder : j));

            toast({
                title: "Bypass Revoked",
                description: "PO bypass has been revoked. An authorized PO document is required again for customer delivery.",
            });
        } catch (err: any) {
            console.error("Error revoking PO bypass:", err);
            toast({
                title: "Revocation Failed",
                description: err?.message || "Could not revoke PO bypass.",
                variant: "destructive"
            });
        }
    };

    const resolveDocRefForPreview = async (docRef: DocumentReference | string): Promise<PreviewableDocItem> => {
        const pathStr = typeof docRef === 'string' ? docRef : docRef.path;
        const nameStr = (typeof docRef === 'object' && docRef.name) || pathStr.split('/').pop() || 'Document';
        let url = (typeof docRef === 'object' && docRef.url && docRef.url.startsWith('http')) ? docRef.url : (documentUrls[pathStr] || '');
        if (!url && loggedInUser?.businessId) {
            url = await getPublicUrl(loggedInUser.businessId, pathStr);
        }
        const knownType = typeof docRef === 'object' ? ((docRef as any).type || (docRef as any).contentType) : undefined;
        const fileType = inferDocumentMimeType(nameStr || pathStr || url, knownType);
        return { url, name: nameStr, type: fileType };
    };

    const handlePreviewMultipleDocuments = async (docRefs: (DocumentReference | string)[], initialIndex = 0) => {
        if (!loggedInUser?.businessId || !docRefs || docRefs.length === 0) return;
        try {
            const resolved = await Promise.all(docRefs.map(resolveDocRefForPreview));
            setPreviewFiles(resolved);
            setPreviewFileIndex(Math.max(0, Math.min(resolved.length - 1, initialIndex)));
            setIsDocPreviewOpen(true);
        } catch (err: any) {
            console.error("Error previewing documents:", err);
            toast({ variant: 'destructive', title: 'Error Loading Document', description: err.message });
        }
    };

    const handlePreviewDocument = async (docRef: DocumentReference | string) => {
        await handlePreviewMultipleDocuments([docRef], 0);
    };
    
    const navigateToJobOrderFolder = () => {
        if (!selectedJobOrder) return;
        const path = `${selectedJobOrder.customerName}/${selectedJobOrder.jobOrderNumber}`;
        router.push(`/file-manager?path=${encodeURIComponent(path)}`);
    };
    
    const handleOpenRequestDetails = (request: (Request & { requesterName?: string; usedCost?: number })) => {
        setSelectedRequest(request);
        setRequestDetailsOpen(true);
    };
    
    const getEffectiveJobVatRate = useCallback((job: JobOrder | null | undefined): number => {
        if (!job) return 0;
        if (job.vatPercentage && job.vatPercentage > 0) return job.vatPercentage;
        if (job.vat && job.vat > 0) {
            const gross = calculateJobSubtotal(job);
            const disc = job.discount || (job.discountPercentage ? (gross * job.discountPercentage) / 100 : 0);
            const net = Math.max(0, gross - disc);
            if (net > 0) {
                return Math.round(((job.vat / net) * 100) * 100) / 100;
            }
        }
        return 0;
    }, [calculateJobSubtotal]);

    const availablePrintTaxes = useMemo(() => {
        const baseTaxes = [...(taxes || [])];
        const job = documentToPrint?.jobOrder || selectedJobOrder;
        const effectiveRate = getEffectiveJobVatRate(job);
        if (effectiveRate > 0) {
            const hasMatchingTax = baseTaxes.some(
                t => Math.abs(t.rate - effectiveRate) < 0.01 || t.name.toLowerCase().includes('vat')
            );
            if (!hasMatchingTax && job) {
                baseTaxes.push({
                    id: 'job-form-vat',
                    businessId: job.businessId,
                    name: 'VAT',
                    rate: effectiveRate,
                    type: 'Added',
                    is_default: false,
                });
            }
        }
        if (job?.otherTaxes && Array.isArray(job.otherTaxes)) {
            job.otherTaxes.forEach(ot => {
                if (!baseTaxes.some(t => t.id === ot.id || (t.name.toLowerCase() === ot.name.toLowerCase() && Math.abs(t.rate - ot.rate) < 0.01))) {
                    baseTaxes.push({
                        id: ot.id,
                        businessId: job?.businessId || '',
                        name: ot.name,
                        rate: ot.rate,
                        type: ot.type || 'Added',
                        is_default: false,
                    });
                }
            });
        }
        customPrintTaxes.forEach(cpt => {
            if (!baseTaxes.some(t => t.id === cpt.id)) {
                baseTaxes.push(cpt);
            }
        });
        return baseTaxes;
    }, [taxes, documentToPrint?.jobOrder, selectedJobOrder, getEffectiveJobVatRate, customPrintTaxes]);

    const handleAddCustomPrintTax = () => {
        if (!newPrintTaxName.trim()) {
            toast({ title: "Tax Name Required", description: "Please enter a tax name (e.g. WHT, NCD).", variant: "destructive" });
            return;
        }
        const rateNum = parseFloat(newPrintTaxRate);
        if (isNaN(rateNum) || rateNum <= 0) {
            toast({ title: "Valid Rate Required", description: "Please enter a tax percentage greater than 0.", variant: "destructive" });
            return;
        }
        const customTax: Tax = {
            id: `cpt_${Date.now()}`,
            name: newPrintTaxName.trim(),
            rate: rateNum,
            type: 'Added',
            is_default: false,
            businessId: loggedInUser?.businessId || '',
        };
        setCustomPrintTaxes(prev => [...prev, customTax]);
        setSelectedTaxIds(prev => new Set([...prev, customTax.id]));
        setNewPrintTaxName('');
        setNewPrintTaxRate('');
        setIsAddPrintTaxOpen(false);
        toast({ title: "Tax Added", description: `${customTax.name} (${customTax.rate}%) added to preview.` });
    };

    const handleOpenPrintDialog = (type: 'List' | 'Quote' | 'Invoice' | 'Waybill' | 'Full Report' | 'Proforma Invoice') => {
      if (!selectedJobOrder) return;
      
      setActiveHistoryRecord(null);
      setSessionHistoryId(null);
      const initDiscVal = selectedJobOrder.discount ?? null;
      let initDiscPct = selectedJobOrder.discountPercentage ?? null;
      if (initDiscVal !== null && initDiscVal > 0 && initDiscPct !== null && initDiscPct > 0) {
          const gross = selectedJobGrossSubtotal || 0;
          if (gross > 0) {
              initDiscPct = parseFloat(((initDiscVal / gross) * 100).toFixed(2));
          }
      }
      setPrintDiscountPercentage(initDiscPct);
      setPrintDiscountAmount(initDiscVal);
      setIsAddPrintTaxOpen(false);
      setNewPrintTaxName('');
      setNewPrintTaxRate('');
      setShowSortCode(false);
      setShowSwiftCode(false);
      setShowCorrespondingBank(false);
      setPaymentTerms('');
      setHideInvoicePaymentStatus(true);
      setHideRentalTotal(selectedJobOrder.type === 'Rental' && (type === 'Quote' || type === 'List'));
      
      // Auto-select client default bank accounts if configured
      const matchedCust = (customers || []).find(c =>
        (selectedJobOrder.customerId && (c.id === selectedJobOrder.customerId || selectedJobOrder.customerId.split(',').map(s=>s.trim()).includes(c.id))) ||
        (selectedJobOrder.customerName && c.name?.trim().toLowerCase() === selectedJobOrder.customerName?.trim().toLowerCase())
      );
      const custBankIds = (Array.isArray(matchedCust?.defaultBankAccountIds) && matchedCust.defaultBankAccountIds.length > 0)
        ? matchedCust.defaultBankAccountIds
        : (matchedCust?.defaultBankAccountId ? [matchedCust.defaultBankAccountId] : []);
      const validBankIds = custBankIds.filter(id => (businessProfile?.bankAccounts || []).some(b => b.id === id));
      if (validBankIds.length > 0) {
        setSelectedBankIds(new Set(validBankIds));
      } else {
        setSelectedBankIds(new Set());
      }
      setHidePricesInQuote(type === 'List'); // Default List to hiding unit & total price (S/N, description, Qty only)
      setSplitPercentage(100); // Default to 100% full valuation
      setPrintHeaderStyle(businessProfile?.headerStyle || (businessProfile?.headerBannerUrl ? 'banner' : 'standard'));
      if (type === 'Invoice') {
          const pastQuote = (selectedJobOrder.generatedHistory || [])
              .slice()
              .reverse()
              .find(h => h.type === 'Quote');
          if (pastQuote?.displayCurrency) {
              setSelectedPrintCurrency(pastQuote.displayCurrency);
          } else {
              setSelectedPrintCurrency(selectedJobOrder.currency || currency || 'NGN');
          }
      } else {
          setSelectedPrintCurrency(selectedJobOrder.currency || currency || 'NGN');
      }

      // Pre-check any taxes applied to the job order for Invoice, Proforma Invoice, and Full Report (Quotes and Lists carry no taxes)
      if (type !== 'Waybill' && type !== 'Quote' && type !== 'List') {
          const effectiveRate = getEffectiveJobVatRate(selectedJobOrder);
          const initialTaxIds = new Set<string>();
          if (effectiveRate > 0) {
              const matchedByRate = (taxes || []).find(t => Math.abs(t.rate - effectiveRate) < 0.01);
              const matchedByVatName = (taxes || []).find(t => t.name.toLowerCase().includes('vat') || t.is_default);
              const matchedId = matchedByRate?.id || matchedByVatName?.id || 'job-form-vat';
              initialTaxIds.add(matchedId);
          }
          if (Array.isArray(selectedJobOrder.otherTaxes)) {
              selectedJobOrder.otherTaxes.forEach(ot => {
                  initialTaxIds.add(ot.id);
              });
          }
          setSelectedTaxIds(initialTaxIds);
      } else {
          setSelectedTaxIds(new Set());
      }

      // Initialize all items as selected by default for the document
      const allItemIds = new Set((selectedJobOrder.items || []).map(item => item.id));
      setSelectedPrintItemIds(allItemIds);

      // Reset Delivery Waybill Tranche selections & Invoice Merge options
      setSelectedWaybillTrancheIds([]);
      setSelectedWaybillTrancheSuffix('');
      setActiveWaybillNumber('');
      setActiveWaybillDate('');
      setInvoiceMergeOptions({ waybill: false, po: false, request: false });

      // Detect and initialize PO selection & Invoice Suffix (Only for Invoice)
      const pos = getJobOrderPOs(selectedJobOrder);
      if (type === 'Invoice' && pos.length > 0) {
          setSelectedPoIndex(0);
          const firstSuffix = pos[0].suffix || 'A';
          setSelectedPoSuffix(firstSuffix);
          setActivePoNumber(pos[0].poNumber);
          setSplitPercentage(100);
          setCustomInvoiceNumber(`${selectedJobOrder.jobOrderNumber}-${firstSuffix}`);
      } else {
          setSelectedPoIndex(0);
          setSelectedPoSuffix('');
          setActivePoNumber(type === 'Invoice' ? (selectedJobOrder.poNumber || '') : '');
          setSplitPercentage(100);
          if (type === 'Invoice') {
              setCustomInvoiceNumber(selectedJobOrder.jobOrderNumber);
          } else if (type === 'Proforma Invoice') {
              setCustomInvoiceNumber(`PI-${selectedJobOrder.jobOrderNumber}`);
          } else if (type === 'List') {
              setCustomInvoiceNumber(`LIST-${selectedJobOrder.jobOrderNumber}`);
          } else if (type === 'Quote') {
              setCustomInvoiceNumber(`QUOTE-${selectedJobOrder.jobOrderNumber}`);
          } else if (type === 'Waybill') {
              const wbCount = (selectedJobOrder.generatedHistory || []).filter(h => h.type === 'Waybill').length;
              setCustomInvoiceNumber(`WB-${selectedJobOrder.jobOrderNumber}-${wbCount + 1}`);
          } else {
              setCustomInvoiceNumber('');
          }
      }

      setCustomContactPerson(selectedJobOrder.contactPerson || '');

      // Initialize Initiator & Signatories
      const defaultStaff = loggedInUser?.name || '';
      const defaultStaffPortfolio = loggedInUser?.portfolio || '';
      const defaultStaffTitle = loggedInUser?.portfolio || loggedInUser?.department || '';
      const jobAuthorizerUser = selectedJobOrder.approvedById ? users.find(u => u.id === selectedJobOrder.approvedById) : null;
      const resolvedAuthName = selectedJobOrder.authorizedSignatory || jobAuthorizerUser?.name || defaultStaff;
      const resolvedAuthTitle = selectedJobOrder.authorizedSignatoryTitle || jobAuthorizerUser?.portfolio || jobAuthorizerUser?.department || defaultStaffTitle;
      setInitiatorName(defaultStaff);
      setInitiatorEmail(loggedInUser?.email || '');
      setInitiatorPortfolio(defaultStaffPortfolio);
      setAuthorizedSignatory(resolvedAuthName);
      setAuthorizedSignatoryTitle(resolvedAuthTitle);
      setSignerName(resolvedAuthName);
      setSignerSignatureUrl(jobAuthorizerUser?.signatureUrl || loggedInUser?.signatureUrl || '');
      const contactPersonName = selectedJobOrder.contactPerson || '';
      if (contactPersonName) {
          setIncludeCustomerContactPerson(true);
          setCustomerSignatory(contactPersonName);
      } else {
          setIncludeCustomerContactPerson(false);
          setCustomerSignatory('');
      }

      setDocumentToPrint({ jobOrder: selectedJobOrder, type, items: selectedJobOrder.items });
      setIsPrintDialogOpen(true);
    };

    const handleOpenInvoiceForWaybillTranche = (jobOrder: JobOrder, waybill: GeneratedDocumentRecord, trancheIdx: number) => {
        if (!jobOrder) return;

        setActiveHistoryRecord(null);
        setSessionHistoryId(null);
        setShowSortCode(false);
        setShowSwiftCode(false);
        setShowCorrespondingBank(false);
        setPaymentTerms('');
        setHideInvoicePaymentStatus(true);

        // Auto-select client default bank accounts if configured
        const matchedCust = (customers || []).find(c =>
            (jobOrder.customerId && (c.id === jobOrder.customerId || jobOrder.customerId.split(',').map(s=>s.trim()).includes(c.id))) ||
            (jobOrder.customerName && c.name?.trim().toLowerCase() === jobOrder.customerName?.trim().toLowerCase())
        );
        const custBankIds = (Array.isArray(matchedCust?.defaultBankAccountIds) && matchedCust.defaultBankAccountIds.length > 0)
            ? matchedCust.defaultBankAccountIds
            : (matchedCust?.defaultBankAccountId ? [matchedCust.defaultBankAccountId] : []);
        const validBankIds = custBankIds.filter(id => (businessProfile?.bankAccounts || []).some(b => b.id === id));
        if (validBankIds.length > 0) {
            setSelectedBankIds(new Set(validBankIds));
        } else {
            setSelectedBankIds(new Set());
        }
        setHidePricesInQuote(false);
        setSplitPercentage(100);
        setSelectedPrintCurrency(waybill.displayCurrency || jobOrder.currency || currency || 'NGN');

        const effectiveRate = getEffectiveJobVatRate(jobOrder);
        if (effectiveRate > 0) {
            const matchedByRate = (taxes || []).find(t => Math.abs(t.rate - effectiveRate) < 0.01);
            const matchedByVatName = (taxes || []).find(t => t.name.toLowerCase().includes('vat') || t.is_default);
            const matchedId = matchedByRate?.id || matchedByVatName?.id || 'job-form-vat';
            setSelectedTaxIds(new Set([matchedId]));
        } else {
            setSelectedTaxIds(new Set());
        }

        // Use the exact items and delivered quantities from this delivery waybill!
        const finalItems: JobOrderItem[] = (waybill.items && waybill.items.length > 0)
            ? waybill.items.map(wbItem => {
                const joItem = (jobOrder.items || []).find(j => j.id === wbItem.id);
                const deliveredQty = (wbItem.quantity !== undefined && wbItem.quantity !== null && Number(wbItem.quantity) > 0)
                    ? Number(wbItem.quantity)
                    : (joItem?.quantity || 1);
                const unitPrice = (wbItem.price !== undefined && wbItem.price !== null && Number(wbItem.price) > 0)
                    ? Number(wbItem.price)
                    : (joItem?.price || 0);
                return {
                    ...(joItem || {}),
                    ...wbItem,
                    quantity: deliveredQty,
                    price: unitPrice,
                    rentalDays: wbItem.rentalDays ?? joItem?.rentalDays ?? jobOrder.rentalDays,
                    partNumber: wbItem.partNumber || joItem?.partNumber || '',
                } as JobOrderItem;
            })
            : (jobOrder.items || []);

        setSelectedPrintItemIds(new Set(finalItems.map(i => i.id)));

        const trancheSuffix = `WB${trancheIdx + 1}`;
        setSelectedWaybillTrancheIds([waybill.id]);
        setSelectedWaybillTrancheSuffix(trancheSuffix);
        setActiveWaybillNumber(waybill.documentNumber || `WB-${jobOrder.jobOrderNumber}-${trancheIdx + 1}`);
        setActiveWaybillDate(waybill.date);
        setInvoiceMergeOptions({ waybill: false, po: false, request: false });

        const pos = getJobOrderPOs(jobOrder);
        if (pos.length > 0) {
            setSelectedPoIndex(0);
            setSelectedPoSuffix(pos[0].suffix || 'A');
            setActivePoNumber(pos[0].poNumber);
        } else {
            setSelectedPoIndex(0);
            setSelectedPoSuffix('');
            setActivePoNumber('');
        }

        setCustomInvoiceNumber(`${jobOrder.jobOrderNumber}-${trancheSuffix}`);
        setCustomContactPerson(jobOrder.contactPerson || '');

        // Initialize Initiator & Signatories
        const defaultStaff = loggedInUser?.name || '';
        const defaultStaffPortfolio = loggedInUser?.portfolio || '';
        const defaultStaffTitle = loggedInUser?.portfolio || loggedInUser?.department || '';
        const jobAuthorizerUser = jobOrder.approvedById ? users.find(u => u.id === jobOrder.approvedById) : null;
        const resolvedAuthName = jobOrder.authorizedSignatory || jobAuthorizerUser?.name || defaultStaff;
        const resolvedAuthTitle = jobOrder.authorizedSignatoryTitle || jobAuthorizerUser?.portfolio || jobAuthorizerUser?.department || defaultStaffTitle;
        setInitiatorName(defaultStaff);
        setInitiatorEmail(loggedInUser?.email || '');
        setInitiatorPortfolio(defaultStaffPortfolio);
        setAuthorizedSignatory(resolvedAuthName);
        setAuthorizedSignatoryTitle(resolvedAuthTitle);
        setSignerName(resolvedAuthName);
        setSignerSignatureUrl(jobAuthorizerUser?.signatureUrl || loggedInUser?.signatureUrl || '');
        const contactPersonName = jobOrder.contactPerson || '';
        if (contactPersonName) {
            setIncludeCustomerContactPerson(true);
            setCustomerSignatory(contactPersonName);
        } else {
            setIncludeCustomerContactPerson(false);
            setCustomerSignatory('');
        }

        const trancheJobOrder: JobOrder = {
            ...jobOrder,
            items: finalItems,
        };
        setDocumentToPrint({ jobOrder: trancheJobOrder, type: 'Invoice', items: finalItems });
        setIsPrintDialogOpen(true);
        toast({
            title: `Invoice for Delivery Tranche #${trancheIdx + 1}`,
            description: `Configured invoice for ${finalItems.length} item(s) delivered under Waybill #${waybill.documentNumber || (trancheIdx + 1)}.`,
        });
    };

    const handleReopenGeneratedHistory = (record: GeneratedDocumentRecord) => {
        if (!selectedJobOrder) return;
        setActiveHistoryRecord(record);
        setSessionHistoryId(record.id);
        setCustomInvoiceNumber(record.documentNumber || (record.type === 'Proforma Invoice' ? `PI-${selectedJobOrder.jobOrderNumber}` : record.type === 'Quote' ? `QUOTE-${selectedJobOrder.jobOrderNumber}` : record.type === 'List' ? `LIST-${selectedJobOrder.jobOrderNumber}` : record.type === 'Waybill' ? (record.waybillNumber || `WB-${selectedJobOrder.jobOrderNumber}`) : selectedJobOrder.jobOrderNumber));
        setCustomContactPerson(record.jobOrderSnapshot?.contactPerson || selectedJobOrder.contactPerson || '');
        setSelectedPrintCurrency(record.displayCurrency || selectedJobOrder.currency || currency || 'NGN');
        setHidePricesInQuote(record.hidePrices !== undefined && record.hidePrices !== null ? Boolean(record.hidePrices) : record.type === 'List');
        setSplitPercentage(record.splitPercentage && record.splitPercentage > 0 ? record.splitPercentage : 100);
        setShowSortCode(Boolean(record.showSortCode));
        setShowSwiftCode(Boolean(record.showSwiftCode));
        setShowCorrespondingBank(Boolean(record.showCorrespondingBank));
        setPaymentTerms(record.paymentTerms || '');
        setHideInvoicePaymentStatus(record.hideInvoicePaymentStatus !== undefined && record.hideInvoicePaymentStatus !== null ? Boolean(record.hideInvoicePaymentStatus) : true);
        setHideRentalTotal(record.hideRentalTotal !== undefined && record.hideRentalTotal !== null ? Boolean(record.hideRentalTotal) : Boolean((record.jobOrderSnapshot?.type === 'Rental' || selectedJobOrder.type === 'Rental') && (record.type === 'Quote' || record.type === 'List')));

        // Restore Header Style exactly as it was when captured
        if (record.headerStyle) {
            setPrintHeaderStyle(record.headerStyle);
        } else if (record.jobOrderSnapshot?.headerStyle) {
            setPrintHeaderStyle(record.jobOrderSnapshot.headerStyle as 'standard' | 'banner');
        } else {
            setPrintHeaderStyle(businessProfile?.headerStyle || (businessProfile?.headerBannerUrl ? 'banner' : 'standard'));
        }

        if (record.type === 'Invoice') {
            setSelectedPoSuffix(record.poSuffix || '');
            setActivePoNumber(record.poNumber || '');
            const restoredWbIds = record.waybillIds && record.waybillIds.length > 0
                ? record.waybillIds
                : (record.waybillId ? [record.waybillId] : []);
            setSelectedWaybillTrancheIds(restoredWbIds);
            setSelectedWaybillTrancheSuffix(record.waybillTrancheSuffix || '');
            setActiveWaybillNumber(record.waybillNumber || '');
            setInvoiceMergeOptions({
                waybill: Boolean(record.mergedAttachments?.waybill),
                po: Boolean(record.mergedAttachments?.po),
                request: Boolean(record.mergedAttachments?.request),
            });
            const pos = getJobOrderPOs(selectedJobOrder);
            const matchIdx = record.poNumber 
                ? pos.findIndex(p => p.poNumber === record.poNumber) 
                : (record.poSuffix ? pos.findIndex(p => p.suffix === record.poSuffix) : 0);
            setSelectedPoIndex(matchIdx >= 0 ? matchIdx : 0);
        } else {
            setSelectedPoSuffix('');
            setActivePoNumber('');
            setSelectedPoIndex(0);
            setSelectedWaybillTrancheIds([]);
            setSelectedWaybillTrancheSuffix('');
            setActiveWaybillNumber('');
            setInvoiceMergeOptions({ waybill: false, po: false, request: false });
        }

        // Restore Taxes faithfully for all non-waybill documents (Invoice, Proforma Invoice, Full Report; Quotes & Lists carry no taxes)
        if (record.type === 'Waybill' || record.type === 'Quote' || record.type === 'List') {
            setSelectedTaxIds(new Set());
        } else {
            if (record.selectedTaxes && record.selectedTaxes.length > 0) {
                setCustomPrintTaxes(prev => {
                    const existingIds = new Set(prev.map(t => t.id));
                    const missing = record.selectedTaxes!.filter(t => !existingIds.has(t.id));
                    return missing.length > 0 ? [...prev, ...missing] : prev;
                });
                setSelectedTaxIds(new Set(record.selectedTaxes.map(t => t.id)));
            } else {
                setSelectedTaxIds(new Set());
            }
        }
        setSelectedBankIds(new Set((record.selectedBankAccounts || []).map(b => b.id)));

        // Restore Initiator & Signatories from Snapshot
        setInitiatorName(record.initiatorName || record.generatedByName || loggedInUser?.name || '');
        setInitiatorEmail(record.initiatorEmail || loggedInUser?.email || '');
        setInitiatorPortfolio(record.initiatorPortfolio || '');
        setAuthorizedSignatory(record.authorizedSignatory || '');
        setAuthorizedSignatoryTitle(record.authorizedSignatoryTitle || '');
        setSignerName(record.signerName || record.authorizedSignatory || '');
        setSignerSignatureUrl(record.signerSignatureUrl || '');
        setCustomerSignatory(record.customerSignatory || '');
        setIncludeCustomerContactPerson(Boolean(record.customerSignatory));

        // Reconstruct historical Job Order snapshot so preview NEVER reflects subsequent edits to live job order
        const snap = record.jobOrderSnapshot || {};
        const snapshotItems: JobOrderItem[] = (record.items && record.items.length > 0) 
            ? record.items 
            : (snap.items || selectedJobOrder.items || []);

        // Resolve historical rentalDays:
        let historicalRentalDays: number | null | undefined = undefined;
        if (snap.rentalDays !== undefined) {
            historicalRentalDays = snap.rentalDays;
        } else if (record.rentalDays !== undefined) {
            historicalRentalDays = record.rentalDays;
        } else if (selectedJobOrder.type === 'Rental') {
            const hasItemDays = snapshotItems.some(it => it.rentalDays && it.rentalDays > 0);
            if (hasItemDays) {
                historicalRentalDays = snapshotItems.find(it => it.rentalDays && it.rentalDays > 0)?.rentalDays;
            } else {
                historicalRentalDays = null; // Undetermined / empty rental days when quote was first saved
            }
        }

        const histDisc = (snap.discount !== undefined && snap.discount !== null) ? snap.discount : (record.discount !== undefined ? record.discount : null);
        let histDiscPct = (snap.discountPercentage !== undefined && snap.discountPercentage !== null) ? snap.discountPercentage : (record.discountPercentage !== undefined ? record.discountPercentage : null);
        if (histDisc !== null && histDisc > 0 && histDiscPct !== null && histDiscPct > 0) {
            const histGross = snapshotItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
            if (histGross > 0) {
                histDiscPct = parseFloat(((histDisc / histGross) * 100).toFixed(2));
            }
        }

        const historicalJobOrder: JobOrder = {
            ...selectedJobOrder,
            ...snap,
            id: selectedJobOrder.id,
            jobOrderNumber: snap.jobOrderNumber || selectedJobOrder.jobOrderNumber,
            type: snap.type || selectedJobOrder.type,
            items: snapshotItems,
            rentalDays: historicalRentalDays !== undefined 
                ? (historicalRentalDays && historicalRentalDays > 0 ? historicalRentalDays : undefined) 
                : undefined,
            rentalStartDate: snap.rentalStartDate !== undefined ? snap.rentalStartDate : (record.rentalStartDate || (historicalRentalDays ? selectedJobOrder.rentalStartDate : undefined)),
            rentalEndDate: snap.rentalEndDate !== undefined ? snap.rentalEndDate : (record.rentalEndDate || (historicalRentalDays ? selectedJobOrder.rentalEndDate : undefined)),
            rentalCharges: (snap.rentalCharges !== undefined && snap.rentalCharges !== null) ? snap.rentalCharges : ((record.rentalCharges !== undefined && record.rentalCharges !== null) ? record.rentalCharges : (record.type === 'Quote' ? [] : (selectedJobOrder.rentalCharges || []))),
            discount: histDisc !== null ? histDisc : 0,
            discountPercentage: histDiscPct !== null ? histDiscPct : 0,
            vat: snap.vat !== undefined ? snap.vat : (record.vat !== undefined ? record.vat : null),
            vatPercentage: snap.vatPercentage !== undefined ? snap.vatPercentage : (record.vatPercentage !== undefined ? record.vatPercentage : null),
            finalCost: (snap.finalCost !== undefined && snap.finalCost !== null) ? snap.finalCost : (record.finalCost ?? 0),
            customerName: record.recipientName || snap.customerName || selectedJobOrder.customerName,
            customerAddress: record.recipientAddress || snap.customerAddress || selectedJobOrder.customerAddress,
            poNumber: record.poNumber || snap.poNumber || selectedJobOrder.poNumber,
        };

        setSelectedPrintItemIds(new Set(snapshotItems.map(i => i.id)));
        setPrintDiscountPercentage(histDiscPct);
        setPrintDiscountAmount(histDisc);
        if (record.recipientType) {
            setWaybillRecipientType(record.recipientType);
        }

        setDocumentToPrint({
            jobOrder: historicalJobOrder,
            type: record.type as 'List' | 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice',
            items: snapshotItems,
            recipientType: record.recipientType || undefined,
            recipientName: record.recipientName || historicalJobOrder.customerName || undefined,
            recipientAddress: record.recipientAddress || historicalJobOrder.customerAddress || undefined,
            remark: record.remark || undefined,
            generatedDate: record.date,
        });
        setIsPrintDialogOpen(true);
    };

    const handleDeleteGeneratedHistory = async (recordId: string) => {
        if (!selectedJobOrder) return;
        try {
            const recordToDelete = (selectedJobOrder.generatedHistory || []).find(h => h.id === recordId);
            const updatedHistory = (selectedJobOrder.generatedHistory || []).filter(h => h.id !== recordId);
            
            const updatePayload: Record<string, any> = {
                generatedHistory: updatedHistory,
            };

            // If the deleted document was a Waybill, roll back item delivery status & sync movements
            if (recordToDelete?.type === 'Waybill') {
                const remainingWaybills = updatedHistory.filter(h => h.type === 'Waybill');
                
                // Recalculate item delivered quantities from remaining Waybill documents
                const updatedItems = (selectedJobOrder.items || []).map(item => {
                    let totalDelivered = 0;
                    remainingWaybills.forEach(wb => {
                        const line = (wb.items || []).find(it => it.id === item.id);
                        if (line) {
                            totalDelivered += (line.quantity || 1);
                        }
                    });
                    const clamped = Math.min(item.quantity, totalDelivered);
                    return {
                        ...item,
                        waybilledQuantity: clamped,
                        waybilled: clamped >= item.quantity && item.quantity > 0,
                    };
                });
                updatePayload.items = updatedItems;

                // Also clean up movement associated with this waybill
                const updatedMovements = (selectedJobOrder.movements || []).filter(m => {
                    if (m.waybillId && m.waybillId === recordId) return false;
                    if (remainingWaybills.length === 0) return false;
                    return true;
                });
                updatePayload.movements = updatedMovements;

                // If job was completed because of the waybill, revert status if not all items delivered
                const allStillDelivered = updatedItems.every(i => (i.waybilledQuantity ?? (i.waybilled ? i.quantity : 0)) >= i.quantity);
                if (!allStillDelivered && ['Completed', 'Rented Out'].includes(selectedJobOrder.status)) {
                    const wasInWorkshop = Boolean(selectedJobOrder.isTreated || (selectedJobOrder.items || []).some(i => (i.completedStages && i.completedStages.length > 0) || i.completedQuantity));
                    updatePayload.status = wasInWorkshop ? 'In Progress' : 'Not Started';
                }
            }

            const safeData = sanitizeFirestoreData(updatePayload);
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), safeData);
            const updatedJob = { ...selectedJobOrder, ...safeData };
            setSelectedJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === selectedJobOrder.id ? updatedJob : j));
            toast({
                title: "History Record Removed",
                description: recordToDelete?.type === 'Waybill'
                    ? "Waybill removed and item delivery quantities have been restored."
                    : "The generated document entry was removed from history."
            });
        } catch (err: any) {
            toast({ title: "Error Removing Record", description: err.message, variant: "destructive" });
        }
    };

    const handleOpenEditMovementDialog = (movement: JobMovement) => {
        setEditingMovement({ ...movement });
        setIsEditMovementDialogOpen(true);
    };

    const handleSaveEditedMovement = async () => {
        if (!selectedJobOrder || !editingMovement) return;
        try {
            const updatedMovements = (selectedJobOrder.movements || []).map(m =>
                m.id === editingMovement.id ? editingMovement : m
            );
            const updatePayload = { movements: updatedMovements };
            const safeData = sanitizeFirestoreData(updatePayload);
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), safeData);
            const updatedJob = { ...selectedJobOrder, ...safeData };
            setSelectedJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === selectedJobOrder.id ? updatedJob : j));
            setIsEditMovementDialogOpen(false);
            setEditingMovement(null);
            toast({ title: "Movement Log Updated", description: "Movement details saved successfully." });
        } catch (err: any) {
            toast({ title: "Error Updating Movement", description: err.message, variant: "destructive" });
        }
    };

    const handleDeleteMovement = async (movementId: string) => {
        if (!selectedJobOrder) return;
        try {
            const mvToDelete = (selectedJobOrder.movements || []).find(m => m.id === movementId);
            const updatedMovements = (selectedJobOrder.movements || []).filter(m => m.id !== movementId);

            // Remaining waybill documents in history
            const remainingWaybills = (selectedJobOrder.generatedHistory || []).filter(h => h.type === 'Waybill' && h.id !== mvToDelete?.waybillId);

            const updatedItems = (selectedJobOrder.items || []).map(item => {
                let totalDelivered = 0;
                // Sum from remaining waybills
                remainingWaybills.forEach(wb => {
                    const line = (wb.items || []).find(it => it.id === item.id);
                    if (line) totalDelivered += (line.quantity || 1);
                });
                // Fallback to remaining movements if no waybills
                if (remainingWaybills.length === 0 && updatedMovements.length > 0) {
                    updatedMovements.filter(m => m.type !== 'Return').forEach(m => {
                        if (m.itemDetails && m.itemDetails.length > 0) {
                            const d = m.itemDetails.find(it => it.id === item.id);
                            if (d) totalDelivered += d.quantity;
                        } else {
                            const matched = (m.items || []).some(desc => desc === item.description || desc.startsWith(item.description));
                            if (matched) {
                                const qtyMatch = m.items.find(desc => desc.startsWith(item.description))?.match(/\(Qty:\s*(\d+)\)/);
                                totalDelivered += qtyMatch ? parseInt(qtyMatch[1]) : 1;
                            }
                        }
                    });
                }
                const clamped = Math.min(item.quantity, totalDelivered);
                return {
                    ...item,
                    waybilledQuantity: clamped,
                    waybilled: clamped >= item.quantity && item.quantity > 0,
                };
            });

            const updatePayload: Record<string, any> = {
                movements: updatedMovements,
                items: updatedItems,
            };

            const allStillDelivered = updatedItems.every(i => (i.waybilledQuantity ?? (i.waybilled ? i.quantity : 0)) >= i.quantity);
            if (!allStillDelivered && ['Completed', 'Rented Out'].includes(selectedJobOrder.status)) {
                const wasInWorkshop = Boolean(selectedJobOrder.isTreated || (selectedJobOrder.items || []).some(i => (i.completedStages && i.completedStages.length > 0) || i.completedQuantity));
                updatePayload.status = wasInWorkshop ? 'In Progress' : 'Not Started';
            }

            const safeData = sanitizeFirestoreData(updatePayload);
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), safeData);
            const updatedJob = { ...selectedJobOrder, ...safeData };
            setSelectedJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === selectedJobOrder.id ? updatedJob : j));
            toast({ title: "Movement Deleted", description: "Movement removed and item delivery quantities have been reset." });
        } catch (err: any) {
            toast({ title: "Error Deleting Movement", description: err.message, variant: "destructive" });
        }
    };

    const handleResetItemDelivery = async (itemId: string) => {
        const targetJob = waybillJobOrder || selectedJobOrder;
        if (!targetJob) return;
        try {
            const updatedItems = (targetJob.items || []).map(i =>
                i.id === itemId ? { ...i, waybilled: false, waybilledQuantity: 0 } : i
            );
            const updatePayload: Record<string, any> = { items: updatedItems };
            if (['Completed', 'Rented Out'].includes(targetJob.status)) {
                const wasInWorkshop = Boolean(targetJob.isTreated || (targetJob.items || []).some(i => (i.completedStages && i.completedStages.length > 0) || i.completedQuantity));
                updatePayload.status = wasInWorkshop ? 'In Progress' : 'Not Started';
            }
            const safeData = sanitizeFirestoreData(updatePayload);
            await updateDoc(doc(db, 'job_orders', targetJob.id), safeData);
            
            const updatedJob = { ...targetJob, ...safeData };
            if (waybillJobOrder) setWaybillJobOrder(updatedJob);
            setSelectedJobOrder(prev => prev && prev.id === updatedJob.id ? { ...prev, ...safeData } : prev);
            setJobOrders(prev => prev.map(j => j.id === updatedJob.id ? { ...j, ...safeData } : j));
            
            setSelectedWaybillItems(prev => ({ ...prev, [itemId]: true }));
            const itemQty = updatedItems.find(i => i.id === itemId)?.quantity || 1;
            setWaybillItemQuantities(prev => ({ ...prev, [itemId]: itemQty }));
            
            toast({ title: "Delivery Reset", description: "Item delivery status has been reset. You can now generate a new waybill." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
    };

    const handleResetAllItemDeliveries = async () => {
        const targetJob = waybillJobOrder || selectedJobOrder;
        if (!targetJob) return;
        try {
            const updatedItems = (targetJob.items || []).map(i => ({
                ...i,
                waybilled: false,
                waybilledQuantity: 0
            }));
            const updatePayload: Record<string, any> = { 
                items: updatedItems,
                movements: [],
            };
            if (['Completed', 'Rented Out'].includes(targetJob.status)) {
                const wasInWorkshop = Boolean(targetJob.isTreated || (targetJob.items || []).some(i => (i.completedStages && i.completedStages.length > 0) || i.completedQuantity));
                updatePayload.status = wasInWorkshop ? 'In Progress' : 'Not Started';
            }
            const safeData = sanitizeFirestoreData(updatePayload);
            await updateDoc(doc(db, 'job_orders', targetJob.id), safeData);
            
            const updatedJob = { ...targetJob, ...safeData };
            if (waybillJobOrder) setWaybillJobOrder(updatedJob);
            setSelectedJobOrder(prev => prev && prev.id === updatedJob.id ? { ...prev, ...safeData } : prev);
            setJobOrders(prev => prev.map(j => j.id === updatedJob.id ? { ...j, ...safeData } : j));
            
            const allSelected: Record<string, boolean> = {};
            const allQtys: Record<string, number> = {};
            updatedItems.forEach(i => {
                allSelected[i.id] = true;
                allQtys[i.id] = i.quantity;
            });
            setSelectedWaybillItems(allSelected);
            setWaybillItemQuantities(allQtys);
            
            toast({ title: "All Deliveries Reset", description: "All items have been reset to not delivered and unlocked for waybills." });
        } catch (err: any) {
            toast({ title: "Error", description: err.message, variant: "destructive" });
        }
    };

    const saveGeneratedDocumentToHistory = async (
        actionType: 'PDF' | 'Excel' | 'Saved',
        extra?: { pdfUrl?: string; pdfPath?: string; forceNew?: boolean }
    ) => {
        if (!documentToPrint) return null;
        const latestJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
        const isFirstSaveInSession = !sessionHistoryId && !activeHistoryRecord;
        const recordId = (!extra?.forceNew && sessionHistoryId) ? sessionHistoryId : `gen_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

        const currentSelectedBanks = (businessProfile?.bankAccounts || []).filter(acc => selectedBankIds.has(acc.id));
        const currentSelectedTaxes = (documentToPrint.type === 'Waybill' || documentToPrint.type === 'Quote' || documentToPrint.type === 'List')
            ? []
            : availablePrintTaxes.filter(tax => selectedTaxIds.has(tax.id));

        const docNum = documentToPrint.type === 'Invoice'
            ? (customInvoiceNumber || latestJob.jobOrderNumber)
            : documentToPrint.type === 'Proforma Invoice'
            ? (customInvoiceNumber || `PI-${latestJob.jobOrderNumber}`)
            : documentToPrint.type === 'List'
            ? (customInvoiceNumber || `LIST-${latestJob.jobOrderNumber}`)
            : documentToPrint.type === 'Quote'
            ? (customInvoiceNumber || `QUOTE-${latestJob.jobOrderNumber}`)
            : documentToPrint.type === 'Waybill'
            ? (customInvoiceNumber || activeWaybillNumber || `WB-${latestJob.jobOrderNumber}`)
            : `${documentToPrint.type.toUpperCase()}-${latestJob.jobOrderNumber}`;

        const snapshotRentalDays = (latestJob.type === 'Rental' || documentToPrint.jobOrder.type === 'Rental')
            ? (documentToPrint.jobOrder.rentalDays && documentToPrint.jobOrder.rentalDays > 0 
                ? documentToPrint.jobOrder.rentalDays 
                : (latestJob.rentalDays && latestJob.rentalDays > 0 ? latestJob.rentalDays : null))
            : null;

        const sanitizedSnapshotItems: JobOrderItem[] = (documentToPrint.items || []).map(it => {
            const clean: Record<string, any> = { ...it };
            if (latestJob.type === 'Rental' || documentToPrint.jobOrder.type === 'Rental') {
                clean.rentalDays = (it.rentalDays !== undefined && it.rentalDays !== null)
                    ? it.rentalDays
                    : (snapshotRentalDays || null);
            }
            for (const [k, v] of Object.entries(clean)) {
                if (v === undefined) clean[k] = null;
            }
            return clean as JobOrderItem;
        });

        const addedTaxRate = currentSelectedTaxes
            .filter(t => t.type === 'Added')
            .reduce((acc, t) => acc + (t.rate || 0), 0);

        const snapshotRentalCharges = documentToPrint.jobOrder.rentalCharges 
            ? JSON.parse(JSON.stringify(documentToPrint.jobOrder.rentalCharges)) 
            : (latestJob.rentalCharges ? JSON.parse(JSON.stringify(latestJob.rentalCharges)) : []);
        
        const isJobRental = latestJob.type === 'Rental' || documentToPrint.jobOrder.type === 'Rental';
        const snapshotItemsGross = sanitizedSnapshotItems.reduce((acc, item) => {
            const days = isJobRental
                ? ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : (snapshotRentalDays && snapshotRentalDays > 0 ? snapshotRentalDays : 1))
                : 1;
            return acc + (item.price || 0) * item.quantity * days;
        }, 0);
        const snapshotChargesGross = isJobRental
            ? snapshotRentalCharges.reduce((acc: number, ch: any) => acc + (ch.amount || 0), 0)
            : 0;
        const snapshotGross = snapshotItemsGross + snapshotChargesGross;
        const rawDiscountPct = (printDiscountPercentage !== null && printDiscountPercentage !== undefined)
            ? printDiscountPercentage
            : (activeHistoryRecord ? (activeHistoryRecord.discountPercentage ?? documentToPrint.jobOrder.discountPercentage ?? null) : (documentToPrint.jobOrder.discountPercentage ?? latestJob.discountPercentage ?? null));
        const rawDiscountVal = (printDiscountAmount !== null && printDiscountAmount !== undefined)
            ? printDiscountAmount
            : (activeHistoryRecord ? (activeHistoryRecord.discount ?? documentToPrint.jobOrder.discount ?? 0) : (documentToPrint.jobOrder.discount ?? latestJob.discount ?? 0));

        let snapshotDiscountAmt = 0;
        if (rawDiscountVal > 0) {
            snapshotDiscountAmt = Math.min(snapshotGross, rawDiscountVal);
        } else if (rawDiscountPct !== null && rawDiscountPct > 0) {
            snapshotDiscountAmt = Math.round(((snapshotGross * rawDiscountPct) / 100) * 100) / 100;
        }
        const snapshotDiscountPct = (rawDiscountPct !== null && rawDiscountPct !== undefined && rawDiscountPct > 0) ? rawDiscountPct : null;
        const snapshotNetAfterDisc = Math.max(0, snapshotGross - snapshotDiscountAmt);
        const snapshotVat = addedTaxRate > 0 ? Math.round(((snapshotNetAfterDisc * addedTaxRate) / 100) * 100) / 100 : null;
        const snapshotFinalCost = Math.round((snapshotNetAfterDisc + (snapshotVat || 0)) * 100) / 100;

        const jobSnapshot: any = {
            id: latestJob.id,
            jobOrderNumber: latestJob.jobOrderNumber,
            type: documentToPrint.jobOrder.type || latestJob.type,
            status: latestJob.status,
            date: latestJob.date,
            customerName: documentToPrint.recipientName || latestJob.customerName || null,
            customerAddress: documentToPrint.recipientAddress || latestJob.customerAddress || null,
            customerId: latestJob.customerId || null,
            contactPerson: customContactPerson || latestJob.contactPerson || null,
            rentalDays: snapshotRentalDays ?? null,
            rentalStartDate: documentToPrint.jobOrder.rentalStartDate || latestJob.rentalStartDate || null,
            rentalEndDate: documentToPrint.jobOrder.rentalEndDate || latestJob.rentalEndDate || null,
            rentalCharges: snapshotRentalCharges,
            discount: snapshotDiscountAmt,
            discountPercentage: snapshotDiscountPct,
            vat: snapshotVat,
            vatPercentage: addedTaxRate > 0 ? addedTaxRate : null,
            finalCost: snapshotFinalCost,
            currency: documentToPrint.jobOrder.currency || latestJob.currency || currency || 'NGN',
            exchangeRate: documentToPrint.jobOrder.exchangeRate ?? latestJob.exchangeRate ?? 1,
            poNumber: activePoNumber || latestJob.poNumber || null,
            items: sanitizedSnapshotItems,
            headerStyle: printHeaderStyle,
        };

        const newRecord: GeneratedDocumentRecord = {
            id: recordId,
            type: documentToPrint.type,
            date: (!extra?.forceNew && activeHistoryRecord?.date) ? activeHistoryRecord.date : new Date().toISOString(),
            generatedById: loggedInUser?.id || null,
            generatedByName: loggedInUser?.name || 'Staff',
            documentNumber: docNum,
            items: sanitizedSnapshotItems,
            totalItemsInJob: (documentToPrint.jobOrder.items || latestJob.items || []).length,
            selectedTaxes: currentSelectedTaxes.map(t => ({
                id: t.id,
                name: t.name,
                rate: t.rate,
                type: t.type,
                is_default: Boolean(t.is_default),
                businessId: t.businessId || latestJob.businessId || '',
            })),
            selectedBankAccounts: currentSelectedBanks,
            hidePrices: Boolean(hidePricesInQuote),
            recipientType: documentToPrint.type === 'Waybill' ? (documentToPrint.recipientType || waybillRecipientType || 'Customer') : null,
            recipientName: documentToPrint.recipientName || latestJob.customerName || null,
            recipientAddress: documentToPrint.recipientAddress || latestJob.customerAddress || null,
            remark: documentToPrint.remark || null,
            action: actionType,
            pdfUrl: extra?.pdfUrl || activeHistoryRecord?.pdfUrl || null,
            pdfPath: extra?.pdfPath || activeHistoryRecord?.pdfPath || null,
            displayCurrency: selectedPrintCurrency || documentToPrint.jobOrder.currency || currency || 'NGN',
            conversionRate: printConversionRate,
            rateDate: (!extra?.forceNew && activeHistoryRecord?.rateDate) ? activeHistoryRecord.rateDate : ((!extra?.forceNew && activeHistoryRecord?.date) ? activeHistoryRecord.date : new Date().toISOString()),
            isRateLocked: true,
            splitPercentage: (splitPercentage && splitPercentage > 0 && splitPercentage !== 100) ? splitPercentage : null,
            poNumber: activePoNumber || latestJob.poNumber || null,
            poSuffix: selectedPoSuffix || null,
            waybillId: selectedWaybillTrancheId || activeHistoryRecord?.waybillId || null,
            waybillIds: selectedWaybillTrancheIds.length > 0 ? selectedWaybillTrancheIds : (activeHistoryRecord?.waybillIds || null),
            waybillNumber: activeWaybillNumber || activeHistoryRecord?.waybillNumber || null,
            waybillTrancheSuffix: selectedWaybillTrancheSuffix || activeHistoryRecord?.waybillTrancheSuffix || null,
            authorizedSignatory: authorizedSignatory || null,
            authorizedSignatoryTitle: authorizedSignatoryTitle || null,
            signerName: signerName || null,
            signerSignatureUrl: signerSignatureUrl || null,
            customerSignatory: includeCustomerContactPerson && customerSignatory ? customerSignatory : null,
            headerStyle: printHeaderStyle,
            jobOrderSnapshot: jobSnapshot,
            rentalDays: snapshotRentalDays ?? null,
            rentalStartDate: jobSnapshot.rentalStartDate ?? null,
            rentalEndDate: jobSnapshot.rentalEndDate ?? null,
            rentalCharges: snapshotRentalCharges,
            discount: snapshotDiscountAmt,
            discountPercentage: snapshotDiscountPct,
            vat: snapshotVat,
            vatPercentage: addedTaxRate > 0 ? addedTaxRate : null,
            finalCost: snapshotFinalCost,
            showSortCode: (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice') ? Boolean(showSortCode) : null,
            showSwiftCode: (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice') ? Boolean(showSwiftCode) : null,
            showCorrespondingBank: (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice') ? Boolean(showCorrespondingBank) : null,
            paymentTerms: (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice') && paymentTerms.trim().length > 0 ? paymentTerms.trim() : null,
            hideInvoicePaymentStatus: documentToPrint.type === 'Invoice' ? Boolean(hideInvoicePaymentStatus) : null,
            hideRentalTotal: Boolean(hideRentalTotal),
            initiatorName: initiatorName || loggedInUser?.name || null,
            initiatorEmail: initiatorEmail || loggedInUser?.email || null,
            initiatorPortfolio: initiatorPortfolio || null,
            mergedAttachments: documentToPrint.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)
                ? {
                    waybill: Boolean(invoiceMergeOptions.waybill),
                    po: Boolean(invoiceMergeOptions.po),
                    request: Boolean(invoiceMergeOptions.request),
                }
                : null,
            mergedWaybillIds: documentToPrint.type === 'Invoice' && invoiceMergeOptions.waybill
                ? getSignedCustomerWaybills(latestJob, selectedWaybillTrancheIds).docs
                    .map(d => d.waybillId)
                    .filter((id): id is string => Boolean(id))
                : null,
        };

        const existingHistory = latestJob.generatedHistory || [];
        const updatedHistory = existingHistory.some(h => h.id === recordId)
            ? existingHistory.map(h => h.id === recordId ? newRecord : h)
            : [...existingHistory, newRecord];

        const updateData: Record<string, any> = {
            generatedHistory: updatedHistory,
        };

        // Sync VAT on the Job Order with the taxes selected in Print Preview for Invoice / Full Report
        if ((documentToPrint.type === 'Invoice' || documentToPrint.type === 'Full Report') && (!activeHistoryRecord || extra?.forceNew)) {
            const addedTaxRate = currentSelectedTaxes
                .filter(t => t.type === 'Added')
                .reduce((acc, t) => acc + (t.rate || 0), 0);
            const gross = calculateJobSubtotal(latestJob);
            const disc = latestJob.discountPercentage && latestJob.discountPercentage > 0
                ? Math.round(((gross * latestJob.discountPercentage) / 100) * 100) / 100
                : (latestJob.discount || 0);
            const netAfterDisc = Math.max(0, gross - disc);
            if (addedTaxRate > 0) {
                const syncedVat = Math.round(((netAfterDisc * addedTaxRate) / 100) * 100) / 100;
                updateData.vatPercentage = addedTaxRate;
                updateData.vat = syncedVat;
                updateData.finalCost = Math.round((netAfterDisc + syncedVat) * 100) / 100;
            } else {
                updateData.vatPercentage = null;
                updateData.vat = null;
                updateData.finalCost = Math.round(netAfterDisc * 100) / 100;
            }
        }

        // If this is a brand-new Waybill generation (not re-opening an old history entry), also record the physical movement
        if (documentToPrint.type === 'Waybill' && (isFirstSaveInSession || extra?.forceNew)) {
            const effRecipientType = documentToPrint.recipientType || waybillRecipientType || 'Customer';
            const stockDeductions: { inventoryItemId: string; deductQty: number }[] = [];

            const updatedItems = (latestJob.items || []).map(jobItem => {
                const waybillLine = (documentToPrint.items || []).find(wbItem => wbItem.id === jobItem.id);
                if (waybillLine) {
                    const prevDelivered = jobItem.waybilledQuantity ?? (jobItem.waybilled ? jobItem.quantity : 0);
                    const trancheQty = waybillLine.quantity || 1;
                    const newDelivered = Math.min(jobItem.quantity, prevDelivered + trancheQty);
                    const isFullyDelivered = newDelivered >= jobItem.quantity;

                    let nextStockDeducted = jobItem.stockDeductedQuantity ?? (latestJob.status === 'Rented Out' ? jobItem.quantity : 0);
                    if (latestJob.type === 'Rental' && effRecipientType === 'Customer' && jobItem.inventoryItemId) {
                        const newlyDeducted = Math.max(0, newDelivered - nextStockDeducted);
                        if (newlyDeducted > 0) {
                            stockDeductions.push({ inventoryItemId: jobItem.inventoryItemId, deductQty: newlyDeducted });
                            nextStockDeducted += newlyDeducted;
                        }
                    }

                    // Core rule: customer-delivered units cannot remain pending
                    const prevCompleted = jobItem.completedQuantity ?? (jobItem.isCompleted ? jobItem.quantity : 0);
                    const nextCompleted = effRecipientType === 'Customer'
                        ? Math.min(jobItem.quantity, Math.max(prevCompleted, newDelivered))
                        : prevCompleted;
                    const isItemCompleted = nextCompleted >= jobItem.quantity;

                    return {
                        ...jobItem,
                        waybilledQuantity: newDelivered,
                        waybilled: isFullyDelivered,
                        ...(effRecipientType === 'Customer' ? {
                            completedQuantity: nextCompleted,
                            isCompleted: isItemCompleted,
                            remark: isItemCompleted ? resolveCompletedItemRemark(jobItem.remark) : jobItem.remark,
                            ...(latestJob.type === 'Rental' && isItemCompleted ? { preRentalInspected: true } : {}),
                        } : {}),
                        ...(latestJob.type === 'Rental' ? { stockDeductedQuantity: nextStockDeducted } : {}),
                    };
                }
                return jobItem;
            });

            const isCustomerBypassed = effRecipientType === 'Customer' && Boolean(latestJob.poBypass?.bypassed) && (!latestJob.poDocuments || latestJob.poDocuments.length === 0);
            const bypassNote = isCustomerBypassed ? ` [PO Bypassed by ${latestJob.poBypass?.authorizedByName || 'Admin'}${latestJob.poBypass?.reason ? `: ${latestJob.poBypass.reason}` : ''}]` : '';

            const movement: JobMovement = {
                id: uid(),
                waybillId: recordId,
                date: new Date().toISOString(),
                type: effRecipientType,
                recipientName: documentToPrint.recipientName || latestJob.customerName,
                recipientAddress: documentToPrint.recipientAddress || latestJob.customerAddress || 'N/A',
                details: (documentToPrint.remark || (effRecipientType === 'Partner' ? `Sent to partner for specialized work.` : `Delivered to customer.`)) + bypassNote,
                items: (documentToPrint.items || []).map(i => `${i.description} (Qty: ${i.quantity})`),
                itemDetails: (documentToPrint.items || []).map(i => ({ id: i.id, quantity: i.quantity || 1 })),
            };

            updateData.items = updatedItems;
            updateData.movements = [...(latestJob.movements || []), movement];
            if (effRecipientType === 'Customer') {
                const allItemsFullyDelivered = updatedItems.every(i => (i.waybilledQuantity ?? (i.waybilled ? i.quantity : 0)) >= i.quantity);
                if (allItemsFullyDelivered) {
                    updateData.status = latestJob.type === 'Rental' ? 'Rented Out' : 'Completed';
                }
            }

            if (stockDeductions.length > 0) {
                try {
                    await runTransaction(db, async (tx) => {
                        const invReads = await Promise.all(
                            stockDeductions.map(async (sd) => {
                                const invRef = doc(db, 'inventory', sd.inventoryItemId);
                                const snap = await tx.get(invRef);
                                return { invRef, snap, deductQty: sd.deductQty };
                            })
                        );
                        invReads.forEach(({ invRef, snap, deductQty }) => {
                            if (snap.exists()) {
                                const curr = Number(snap.data().quantity) || 0;
                                tx.update(invRef, { quantity: curr - deductQty });
                            }
                        });
                    });
                } catch (invErr) {
                    console.error("Failed to deduct rental stock on waybill:", invErr);
                }
            }
        }

        const safeUpdateData = sanitizeFirestoreData(updateData);
        await updateDoc(doc(db, 'job_orders', latestJob.id), safeUpdateData);

        const updatedJob: JobOrder = {
            ...latestJob,
            ...safeUpdateData,
        };
        setSelectedJobOrder(updatedJob);
        setJobOrders(prev => prev.map(j => j.id === latestJob.id ? updatedJob : j));
        setDocumentToPrint(prev => {
            if (!prev) return null;
            if (activeHistoryRecord && !extra?.forceNew) {
                return prev;
            }
            return {
                ...prev,
                jobOrder: newRecord.jobOrderSnapshot ? ({ ...updatedJob, ...newRecord.jobOrderSnapshot } as JobOrder) : updatedJob
            };
        });
        setSessionHistoryId(recordId);
        setActiveHistoryRecord(newRecord);
        return newRecord;
    };

    const handleSnapshotItemTextChange = (itemId: string, field: 'partNumber' | 'description', value: string) => {
        setDocumentToPrint(prev => {
            if (!prev) return null;
            const updatedItems = (prev.items || []).map(it => it.id === itemId ? { ...it, [field]: value } : it);
            const updatedJobItems = (prev.jobOrder.items || []).map(it => it.id === itemId ? { ...it, [field]: value } : it);
            return {
                ...prev,
                items: updatedItems,
                jobOrder: {
                    ...prev.jobOrder,
                    items: updatedJobItems,
                }
            };
        });
    };

    const handleSnapshotItemChange = (itemId: string, field: 'quantity' | 'price', value: number) => {
        setDocumentToPrint(prev => {
            if (!prev) return null;
            const updatedItems = (prev.items || []).map(it => {
                if (it.id === itemId) {
                    return { ...it, [field]: value };
                }
                return it;
            });
            const updatedJobItems = (prev.jobOrder.items || []).map(it => {
                if (it.id === itemId) {
                    return { ...it, [field]: value };
                }
                return it;
            });

            let nextDiscount = prev.jobOrder.discount;
            if (prev.jobOrder.discountPercentage && prev.jobOrder.discountPercentage > 0) {
                const isJobRental = prev.jobOrder.type === 'Rental';
                const defaultDays = (prev.jobOrder.rentalDays && prev.jobOrder.rentalDays > 0) ? prev.jobOrder.rentalDays : 1;
                const gross = updatedItems.reduce((acc, it) => {
                    const days = isJobRental ? ((it.rentalDays && it.rentalDays > 0) ? it.rentalDays : defaultDays) : 1;
                    return acc + (it.price || 0) * (it.quantity || 1) * days;
                }, 0) + (isJobRental ? ((prev.jobOrder.rentalCharges || []).reduce((acc: number, c: any) => acc + (c.amount || 0), 0)) : 0);
                nextDiscount = gross > 0 ? Math.round(((gross * prev.jobOrder.discountPercentage) / 100) * 100) / 100 : 0;
                setPrintDiscountAmount(nextDiscount);
            }

            return {
                ...prev,
                items: updatedItems,
                jobOrder: {
                    ...prev.jobOrder,
                    items: updatedJobItems,
                    discount: nextDiscount,
                }
            };
        });
    };

    const handleSnapshotDiscountPctChange = (valStr: string) => {
        if (valStr === '') {
            // User cleared the percentage: remove percentage and KEEP the amount!
            setPrintDiscountPercentage(null);
            setDocumentToPrint(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    jobOrder: {
                        ...prev.jobOrder,
                        discountPercentage: undefined,
                    }
                };
            });
            return;
        }

        const pct = Math.max(0, Math.min(100, parseFloat(valStr) || 0));
        const isJobRental = documentToPrint?.jobOrder.type === 'Rental';
        const gross = (documentToPrint?.items || []).reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0)
            + (isJobRental ? ((documentToPrint?.jobOrder.rentalCharges || []).reduce((acc: number, c: any) => acc + (c.amount || 0), 0)) : 0);
        const calculatedAmt = gross > 0 ? Math.round(((gross * pct) / 100) * 100) / 100 : null;

        setPrintDiscountPercentage(pct);
        setPrintDiscountAmount(calculatedAmt);
        setDocumentToPrint(prev => {
            if (!prev) return null;
            return {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    discountPercentage: pct,
                    discount: calculatedAmt !== null ? calculatedAmt : undefined,
                }
            };
        });
    };

    const handleSnapshotDiscountAmtChange = (valStr: string) => {
        if (valStr === '') {
            // User cleared amount: reset both
            setPrintDiscountAmount(null);
            setPrintDiscountPercentage(null);
            setDocumentToPrint(prev => {
                if (!prev) return null;
                return {
                    ...prev,
                    jobOrder: {
                        ...prev.jobOrder,
                        discount: undefined,
                        discountPercentage: undefined,
                    }
                };
            });
            return;
        }

        const amt = Math.max(0, parseFloat(valStr) || 0);
        const isJobRental = documentToPrint?.jobOrder.type === 'Rental';
        const gross = (documentToPrint?.items || []).reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0)
            + (isJobRental ? ((documentToPrint?.jobOrder.rentalCharges || []).reduce((acc: number, c: any) => acc + (c.amount || 0), 0)) : 0);
        const accuratePct = gross > 0 ? parseFloat(((amt / gross) * 100).toFixed(2)) : null;

        setPrintDiscountAmount(amt);
        setPrintDiscountPercentage(accuratePct);
        setDocumentToPrint(prev => {
            if (!prev) return null;
            return {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    discount: amt,
                    discountPercentage: accuratePct !== null ? accuratePct : undefined,
                }
            };
        });
    };

    const handleRemoveSnapshotDiscountPercentage = () => {
        setPrintDiscountPercentage(null);
        setDocumentToPrint(prev => {
            if (!prev) return null;
            return {
                ...prev,
                jobOrder: {
                    ...prev.jobOrder,
                    discountPercentage: undefined,
                }
            };
        });
    };

    const buildMergedInvoicePdfIfSelected = async (): Promise<{ blob: Blob; attachedCount: number; skippedNames: string[] } | null> => {
        if (!printRef.current || !documentToPrint || !loggedInUser?.businessId) return null;
        if (documentToPrint.type !== 'Invoice') return null;
        const hasAnyMerge = invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request;
        if (!hasAnyMerge) return null;

        const freshJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
        const selectedAttachments = getSelectedInvoiceMergeAttachments(freshJob);
        if (selectedAttachments.length === 0) {
            toast({
                title: "No Matching Attachments Found",
                description: "The selected document categories currently have no uploaded files on this Job Order. Proceeding with Invoice only.",
            });
            return null;
        }

        const basePdf = await renderElementToSmartJsPdf(printRef.current, { margin: 10, scale: 2 });
        const baseBuffer = basePdf.output('arraybuffer');
        const merged = await mergePdfWithAttachments({
            basePdfBuffer: baseBuffer,
            attachments: selectedAttachments,
            businessId: loggedInUser.businessId,
        });

        if (merged.skippedNames.length > 0) {
            toast({
                title: "Some Attachments Could Not Be Merged",
                description: `Skipped unreadable files: ${merged.skippedNames.join(', ')}`,
                variant: "destructive",
            });
        }

        return merged;
    };

    const handleUpdateHistoryRecord = async () => {
        if (!documentToPrint || !activeHistoryRecord) return;
        if ((documentToPrint.items || []).length === 0) {
            toast({ title: "No Items Selected", description: "Please select at least one item before updating the snapshot.", variant: "destructive" });
            return;
        }
        setIsSavingHistory(true);
        try {
            let extraPdf: { pdfUrl?: string; pdfPath?: string } = {};
            if (documentToPrint.type === 'Invoice' && loggedInUser?.businessId && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)) {
                const merged = await buildMergedInvoicePdfIfSelected();
                if (merged) {
                    const safeDocNum = (customInvoiceNumber || documentToPrint.jobOrder.jobOrderNumber).replace(/[^a-zA-Z0-9._-]/g, '_');
                    const fileName = `Invoice-${safeDocNum}-Merged-${Date.now()}.pdf`;
                    const filePath = `generated_documents/${fileName}`;
                    await uploadFile(loggedInUser.businessId, 'generated_documents', new File([merged.blob], fileName, { type: 'application/pdf' }), () => {});
                    const url = await getPublicUrl(loggedInUser.businessId, filePath);
                    extraPdf = { pdfUrl: url, pdfPath: filePath };
                }
            }
            const updated = await saveGeneratedDocumentToHistory('Saved', { ...extraPdf, forceNew: false });
            if (updated) {
                toast({
                    title: extraPdf.pdfUrl ? "Historical Snapshot Updated (with Merged PDF)" : "Historical Snapshot Updated",
                    description: `${updated.type} #${updated.documentNumber || updated.id} has been updated directly in Generated History. Live Job Order remains unchanged.`,
                });
            }
        } catch (err: any) {
            toast({ title: "Failed to Update History", description: err.message, variant: "destructive" });
        } finally {
            setIsSavingHistory(false);
        }
    };

    const handleSaveToHistoryOnly = async (forceNew = false) => {
        if (!documentToPrint) return;
        if ((documentToPrint.items || []).length === 0) {
            toast({ title: "No Items Selected", description: "Please select at least one item before saving to history.", variant: "destructive" });
            return;
        }
        setIsSavingHistory(true);
        try {
            let extraPdf: { pdfUrl?: string; pdfPath?: string } = {};
            if (documentToPrint.type === 'Invoice' && loggedInUser?.businessId && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)) {
                const merged = await buildMergedInvoicePdfIfSelected();
                if (merged) {
                    const safeDocNum = (customInvoiceNumber || documentToPrint.jobOrder.jobOrderNumber).replace(/[^a-zA-Z0-9._-]/g, '_');
                    const fileName = `Invoice-${safeDocNum}-Merged-${Date.now()}.pdf`;
                    const filePath = `generated_documents/${fileName}`;
                    await uploadFile(loggedInUser.businessId, 'generated_documents', new File([merged.blob], fileName, { type: 'application/pdf' }), () => {});
                    const url = await getPublicUrl(loggedInUser.businessId, filePath);
                    extraPdf = { pdfUrl: url, pdfPath: filePath };
                }
            }
            const saved = await saveGeneratedDocumentToHistory('Saved', { ...extraPdf, forceNew });
            if (saved) {
                setActiveHistoryRecord(saved);
                toast({
                    title: extraPdf.pdfUrl ? `Saved Merged Invoice Copy to History` : `Saved to Generated History`,
                    description: `${saved.type} (${saved.items.length} of ${saved.totalItemsInJob || saved.items.length} item(s)) has been saved to Job #${documentToPrint.jobOrder.jobOrderNumber}'s Generated History.`,
                });
            }
        } catch (err: any) {
            toast({ title: "Failed to Save History", description: err.message, variant: "destructive" });
        } finally {
            setIsSavingHistory(false);
        }
    };

    const handleCompanionUpdateCurrency = async (newCurrency: string, updateJobOrder: boolean) => {
        setSelectedPrintCurrency(newCurrency);
        if (updateJobOrder && documentToPrint?.jobOrder?.id) {
            try {
                const jobOrderId = documentToPrint.jobOrder.id;
                await updateDoc(doc(db, 'job_orders', jobOrderId), { currency: newCurrency });
                setJobOrders(prev => prev.map(jo => jo.id === jobOrderId ? { ...jo, currency: newCurrency } : jo));
                setSelectedJobOrder(prev => prev && prev.id === jobOrderId ? { ...prev, currency: newCurrency } : prev);
                setDocumentToPrint(prev => prev ? { ...prev, jobOrder: { ...prev.jobOrder, currency: newCurrency } } : null);
                toast({ title: "Job Order Currency Updated", description: `Currency set to ${newCurrency} across the entire Job Order.` });
            } catch (err: any) {
                console.error("Error updating Job Order currency:", err);
                toast({ title: "Error", description: "Failed to update Job Order currency: " + err.message, variant: "destructive" });
            }
        }
    };

    const handleCompanionUpdateContactPerson = async (newContact: string, updateJobOrder: boolean) => {
        setCustomContactPerson(newContact);
        if (updateJobOrder && documentToPrint?.jobOrder?.id) {
            try {
                const jobOrderId = documentToPrint.jobOrder.id;
                await updateDoc(doc(db, 'job_orders', jobOrderId), { contactPerson: newContact });
                setJobOrders(prev => prev.map(jo => jo.id === jobOrderId ? { ...jo, contactPerson: newContact } : jo));
                setSelectedJobOrder(prev => prev && prev.id === jobOrderId ? { ...prev, contactPerson: newContact } : prev);
                setDocumentToPrint(prev => prev ? { ...prev, jobOrder: { ...prev.jobOrder, contactPerson: newContact } } : null);
                toast({ title: "Job Order Contact Person Updated", description: `Contact person set to ${newContact} on the Job Order.` });
            } catch (err: any) {
                console.error("Error updating Job Order contact person:", err);
                toast({ title: "Error", description: "Failed to update contact person: " + err.message, variant: "destructive" });
            }
        }
    };

    const handleCompanionSaveToJobOrder = async () => {
        if (!documentToPrint?.jobOrder?.id) return;
        try {
            const jobOrderId = documentToPrint.jobOrder.id;
            const currentJob = jobOrders.find(j => j.id === jobOrderId) || documentToPrint.jobOrder;
            const canPersistEditedItems = !activeHistoryRecord && !selectedWaybillTrancheId;
            const syncedItems = canPersistEditedItems
                ? (documentToPrint.jobOrder.items || currentJob.items || [])
                : (currentJob.items || []);
            const effectiveJobForCalc: JobOrder = {
                ...currentJob,
                items: syncedItems,
            };
            
            // Calculate active added tax rate
            const activeTaxes = availablePrintTaxes.filter(t => selectedTaxIds.has(t.id));
            const addedTaxRate = activeTaxes
                .filter(t => t.type === 'Added')
                .reduce((acc, t) => acc + (t.rate || 0), 0);
            
            const gross = calculateJobSubtotal(effectiveJobForCalc);
            const disc = effectiveJobForCalc.discountPercentage && effectiveJobForCalc.discountPercentage > 0
                ? Math.round(((gross * effectiveJobForCalc.discountPercentage) / 100) * 100) / 100
                : (effectiveJobForCalc.discount || 0);
            const netAfterDisc = Math.max(0, gross - disc);
            const syncedVat = addedTaxRate > 0 ? Math.round(((netAfterDisc * addedTaxRate) / 100) * 100) / 100 : 0;

            const updates: Record<string, any> = {
                currency: selectedPrintCurrency || currentJob.currency || currency || 'NGN',
                contactPerson: customContactPerson || currentJob.contactPerson || '',
            };

            if (canPersistEditedItems) {
                updates.items = syncedItems;
                const effectiveVat = (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice' || documentToPrint.type === 'Full Report')
                    ? syncedVat
                    : (currentJob.vat || 0);
                updates.finalCost = Math.round((netAfterDisc + effectiveVat) * 100) / 100;
                if (effectiveJobForCalc.discountPercentage && effectiveJobForCalc.discountPercentage > 0) {
                    updates.discount = disc;
                }
            }

            // If Invoice / Proforma / Full Report, also update taxes on Job Order
            if (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice' || documentToPrint.type === 'Full Report') {
                updates.vatPercentage = addedTaxRate;
                updates.vat = syncedVat;
            }

            // If split is configured
            if (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Proforma Invoice') {
                if (splitPercentage && splitPercentage > 0 && splitPercentage !== 100) {
                    updates.splitPercentage = splitPercentage;
                }
            }

            const safeData = sanitizeFirestoreData(updates);
            await updateDoc(doc(db, 'job_orders', jobOrderId), safeData);
            
            const updatedJob = { ...currentJob, ...safeData };
            setJobOrders(prev => prev.map(jo => jo.id === jobOrderId ? updatedJob : jo));
            setSelectedJobOrder(updatedJob);
            setDocumentToPrint(prev => {
                if (!prev) return null;
                if (!canPersistEditedItems) {
                    return { ...prev, jobOrder: { ...prev.jobOrder, currency: updates.currency, contactPerson: updates.contactPerson } };
                }
                const refreshedSelected = (updatedJob.items || []).filter((it: JobOrderItem) => selectedPrintItemIds.has(it.id));
                return { ...prev, items: refreshedSelected, jobOrder: updatedJob };
            });
            
            toast({
                title: "Job Order Updated",
                description: `All companion changes (items, quantities, prices, currency: ${updates.currency}, contact: ${updates.contactPerson || 'None'}) have been saved to the Job Order.`,
            });
        } catch (err: any) {
            console.error("Error saving companion changes to Job Order:", err);
            toast({ title: "Failed to Update Job Order", description: err.message, variant: "destructive" });
        }
    };

    const handleTogglePrintItem = (itemId: string) => {
        if (!documentToPrint) return;
        const newSet = new Set(selectedPrintItemIds);
        if (newSet.has(itemId)) {
            newSet.delete(itemId);
        } else {
            newSet.add(itemId);
        }
        setSelectedPrintItemIds(newSet);
        const filteredItems = (documentToPrint.jobOrder.items || []).filter(it => newSet.has(it.id));
        setDocumentToPrint({ ...documentToPrint, items: filteredItems });
    };

    const handleSelectAllPrintItems = () => {
        if (!documentToPrint) return;
        const allIds = new Set((documentToPrint.jobOrder.items || []).map(it => it.id));
        setSelectedPrintItemIds(allIds);
        setDocumentToPrint({ ...documentToPrint, items: [...(documentToPrint.jobOrder.items || [])] });
    };

    const handleDeselectAllPrintItems = () => {
        if (!documentToPrint) return;
        setSelectedPrintItemIds(new Set());
        setDocumentToPrint({ ...documentToPrint, items: [] });
    };

    const renderElementToSmartJsPdfLocal = async (element: HTMLElement, margin = 10, scale = 2): Promise<jsPDF> => {
        return renderElementToSmartJsPdf(element, { margin, scale });
    };

    const handlePrintDocument = async () => {
        if (!printRef.current || !documentToPrint) return;
        const docTitle = `${documentToPrint.type}-${customInvoiceNumber || documentToPrint.jobOrder.jobOrderNumber}`;
        const hasMergeSelections = documentToPrint.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request);
        if (hasMergeSelections) {
            setIsPreparingInvoicePrint(true);
            try {
                const merged = await buildMergedInvoicePdfIfSelected();
                if (merged) {
                    printPdfBlob(merged.blob, docTitle);
                    return;
                }
            } catch (err: any) {
                console.error("Failed preparing merged invoice for print:", err);
                toast({
                    title: "Merge Print Failed",
                    description: err.message || "Falling back to printing the Invoice alone.",
                    variant: "destructive",
                });
            } finally {
                setIsPreparingInvoicePrint(false);
            }
        }
        printHtmlElement(printRef.current, docTitle);
    };

    const handleGeneratePdf = async () => {
        if (!printRef.current || !documentToPrint || !loggedInUser?.businessId) return;
      
        setIsGeneratingPdf(true);
        try {
            const content = printRef.current;
            let pdfBlob: Blob;
            let fileName = `${documentToPrint.type}-${documentToPrint.jobOrder.jobOrderNumber}.pdf`;

            const hasMergeSelections = documentToPrint.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request);
            if (hasMergeSelections) {
                const merged = await buildMergedInvoicePdfIfSelected();
                if (merged) {
                    pdfBlob = merged.blob;
                    const safeDocNum = (customInvoiceNumber || documentToPrint.jobOrder.jobOrderNumber).replace(/[^a-zA-Z0-9._-]/g, '_');
                    fileName = `Invoice-${safeDocNum}-Merged-${Date.now()}.pdf`;
                } else {
                    const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
                    pdfBlob = pdf.output('blob');
                }
            } else {
                const pdf = await renderElementToSmartJsPdf(content, { margin: 10, scale: 2 });
                pdfBlob = pdf.output('blob');
            }

            const filePath = `generated_documents/${fileName}`;
            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
            
            const url = await getPublicUrl(loggedInUser.businessId, filePath);

            // Save snapshot to Job Order's Generated History before navigating to PDF viewer
            await saveGeneratedDocumentToHistory('PDF', { pdfUrl: url, pdfPath: filePath });

            if (documentToPrint.type === 'Waybill') {
                setIsWaybillDialogOpen(false);
                setWaybillJobOrder(null);
            }
            
            sessionStorage.setItem('pdfUrl', url);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
      
        } catch (error: any) {
            console.error("PDF Generation/Upload Error: ", error);
            toast({ title: "Error Processing PDF", description: `An unexpected error occurred: ${error.message}`, variant: "destructive" });
        } finally {
            setIsGeneratingPdf(false);
            setIsPrintDialogOpen(false);
        }
    };

    const handleGenerateExcel = async () => {
        if (!printRef.current || !documentToPrint) return;
        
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
            link.download = `${documentToPrint.type}-${documentToPrint.jobOrder.jobOrderNumber}.xls`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            await saveGeneratedDocumentToHistory('Excel');
            if (documentToPrint.type === 'Waybill') {
                setIsWaybillDialogOpen(false);
                setWaybillJobOrder(null);
            }

            toast({ title: "Excel Downloaded & Saved to History", description: `${documentToPrint.type} exported to Excel and recorded in Generated History.` });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Excel Export Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsGeneratingExcel(false);
        }
    };
    
    const handleOpenCostingDialog = () => {
        if (!selectedJobOrder) return;
        setCostingItems(selectedJobOrder.items.map(item => ({ ...item })));
        const discVal = selectedJobOrder.discount ?? undefined;
        let discPct = selectedJobOrder.discountPercentage ?? undefined;
        if (discVal !== undefined && discVal > 0 && discPct !== undefined && discPct > 0) {
            const subtotal = selectedJobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0);
            if (subtotal > 0) {
                discPct = parseFloat(((discVal / subtotal) * 100).toFixed(2));
            }
        }
        setCostingDiscount(discVal);
        setCostingDiscountPercentage(discPct);
        setCostingVat(selectedJobOrder.vat ?? undefined);
        setCostingVatPercentage(selectedJobOrder.vatPercentage ?? undefined);
        setTotalCost(selectedJobOrder.finalCost || selectedJobOrder.items.reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0));
        setCostingPaymentStatus(selectedJobOrder.paymentStatus);
        setIsCostingDialogOpen(true);
    };

    const handleCostingItemChange = (itemId: string, newPrice: number) => {
        setCostingItems(prevItems => {
            const updated = prevItems.map(item =>
                item.id === itemId ? { ...item, price: newPrice } : item
            );
            const subtotal = updated.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
            let discountAmt = costingDiscount || 0;
            if (costingDiscountPercentage !== undefined && costingDiscountPercentage > 0) {
                discountAmt = (subtotal * costingDiscountPercentage) / 100;
                setCostingDiscount(discountAmt);
            }
            const netAfterDisc = Math.max(0, subtotal - discountAmt);
            let vatAmt = costingVat || 0;
            if (costingVatPercentage !== undefined && costingVatPercentage > 0) {
                vatAmt = (netAfterDisc * costingVatPercentage) / 100;
                setCostingVat(vatAmt);
            }
            setTotalCost(Math.round((netAfterDisc + vatAmt) * 100) / 100);
            return updated;
        });
    };

    const handleCostingDiscountPercentageChange = (pctValue: string) => {
        if (pctValue === '') {
            // User cleared percentage: remove percentage and KEEP discount amount intact!
            setCostingDiscountPercentage(undefined);
            return;
        }
        const pct = parseFloat(pctValue);
        const subtotal = costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
        const amt = (!isNaN(pct) && subtotal > 0)
            ? Math.round(((subtotal * pct) / 100) * 100) / 100
            : undefined;
        const netAfterDisc = Math.max(0, subtotal - (amt || 0));
        const vatAmt = (costingVatPercentage !== undefined && costingVatPercentage > 0)
            ? Math.round(((netAfterDisc * costingVatPercentage) / 100) * 100) / 100
            : (costingVat || 0);

        setCostingDiscountPercentage(!isNaN(pct) ? pct : undefined);
        setCostingDiscount(amt);
        if (costingVatPercentage !== undefined && costingVatPercentage > 0) {
            setCostingVat(vatAmt);
        }
        setTotalCost(Math.round((netAfterDisc + vatAmt) * 100) / 100);
    };

    const handleCostingDiscountAmountChange = (amtValue: string) => {
        if (amtValue === '') {
            // User cleared amount: reset both
            setCostingDiscount(undefined);
            setCostingDiscountPercentage(undefined);
            const subtotal = costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
            const vatAmt = (costingVatPercentage !== undefined && costingVatPercentage > 0)
                ? Math.round(((subtotal * costingVatPercentage) / 100) * 100) / 100
                : (costingVat || 0);
            setTotalCost(Math.round((subtotal + vatAmt) * 100) / 100);
            return;
        }

        const amt = parseFloat(amtValue);
        const subtotal = costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
        const accuratePct = (!isNaN(amt) && subtotal > 0)
            ? parseFloat(((amt / subtotal) * 100).toFixed(2))
            : undefined;
        const netAfterDisc = Math.max(0, subtotal - (amt || 0));
        const vatAmt = (costingVatPercentage !== undefined && costingVatPercentage > 0)
            ? Math.round(((netAfterDisc * costingVatPercentage) / 100) * 100) / 100
            : (costingVat || 0);

        setCostingDiscount(!isNaN(amt) ? amt : undefined);
        setCostingDiscountPercentage(accuratePct);
        if (costingVatPercentage !== undefined && costingVatPercentage > 0) {
            setCostingVat(vatAmt);
        }
        setTotalCost(Math.round((netAfterDisc + vatAmt) * 100) / 100);
    };

    const handleRemoveCostingDiscountPercentage = () => {
        setCostingDiscountPercentage(undefined);
    };

    const handleCostingVatPercentageChange = (pctValue: string) => {
        const pct = pctValue === '' ? undefined : parseFloat(pctValue);
        const subtotal = costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
        const discountAmt = costingDiscount || 0;
        const netAfterDisc = Math.max(0, subtotal - discountAmt);
        const amt = (pct !== undefined && !isNaN(pct) && netAfterDisc > 0)
            ? Math.round(((netAfterDisc * pct) / 100) * 100) / 100
            : undefined;

        setCostingVatPercentage(pct !== undefined && !isNaN(pct) ? pct : undefined);
        setCostingVat(amt);
        setTotalCost(Math.round((netAfterDisc + (amt || 0)) * 100) / 100);
    };

    const handleCostingVatAmountChange = (amtValue: string) => {
        const amt = amtValue === '' ? undefined : parseFloat(amtValue);
        const subtotal = costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0);
        const discountAmt = costingDiscount || 0;
        const netAfterDisc = Math.max(0, subtotal - discountAmt);
        const pct = (amt !== undefined && !isNaN(amt) && netAfterDisc > 0)
            ? Math.round(((amt / netAfterDisc) * 100) * 100) / 100
            : undefined;

        setCostingVat(amt !== undefined && !isNaN(amt) ? amt : undefined);
        setCostingVatPercentage(pct);
        setTotalCost(Math.round((netAfterDisc + (amt || 0)) * 100) / 100);
    };

    const handleTotalCostChange = (newTotal: number) => {
        setTotalCost(newTotal);
    };

    const handleSaveCosts = async () => {
        if (!selectedJobOrder) return;
    
        const existingPayments = selectedJobOrder.payments || [];
        const totalPaid = existingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        let paymentStatus: PaymentStatus = costingPaymentStatus;
        let finalPayments = [...existingPayments];
    
        if (costingPaymentStatus === 'Fully Paid') {
            paymentStatus = 'Fully Paid';
            finalPayments = [{
                id: uid(),
                date: new Date().toISOString(),
                amount: totalCost,
                method: paymentTypes[0]?.name || 'Bank Transfer'
            }];
        } else if (costingPaymentStatus === 'Unpaid') {
            paymentStatus = 'Unpaid';
            finalPayments = [];
        } else if (costingPaymentStatus === 'Partially Paid') {
            paymentStatus = 'Partially Paid';
            if (finalPayments.length === 0 || totalPaid >= totalCost || totalPaid === 0) {
                finalPayments = [{
                    id: uid(),
                    date: new Date().toISOString(),
                    amount: 0,
                    method: paymentTypes[0]?.name || 'Bank Transfer'
                }];
            }
        } else if (totalCost > 0 && totalPaid >= totalCost) {
            paymentStatus = 'Fully Paid';
        } else if (totalPaid > 0) {
            paymentStatus = 'Partially Paid';
        } else {
            paymentStatus = 'Unpaid';
        }
        
        const updatedData = {
            items: costingItems,
            finalCost: totalCost,
            discount: costingDiscount !== undefined ? costingDiscount : null,
            discountPercentage: costingDiscountPercentage !== undefined ? costingDiscountPercentage : null,
            vat: costingVat !== undefined ? costingVat : null,
            vatPercentage: costingVatPercentage !== undefined ? costingVatPercentage : null,
            paymentStatus: paymentStatus,
            payments: finalPayments,
        };

        try {
            await updateDoc(doc(db, 'job_orders', selectedJobOrder.id), updatedData);
            
            const updatedJobOrder = { ...selectedJobOrder, ...updatedData };
            setSelectedJobOrder(updatedJobOrder);
            setJobOrders(prev => prev.map(jo => jo.id === updatedJobOrder.id ? updatedJobOrder : jo));
            
            toast({ title: "Costs Updated", description: `The final cost for this job has been set to ${currency}${totalCost.toFixed(2)}.` });
            setIsCostingDialogOpen(false);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Saving Costs", description: error.message, variant: "destructive" });
        }
    };

    const handleRemarkChange = async (itemId: string, newRemark: string) => {
        if (!selectedJobOrder) return;

        const updatedItems = selectedJobOrder.items.map(item =>
            item.id === itemId ? { ...item, remark: newRemark } : item
        );

        const updatedJobOrder = {
            ...selectedJobOrder,
            items: updatedItems,
        };

        const jobRef = doc(db, 'job_orders', selectedJobOrder.id);

        try {
            await updateDoc(jobRef, { items: updatedItems });
            setSelectedJobOrder(updatedJobOrder);
            setJobOrders(prev => prev.map(jo => jo.id === updatedJobOrder.id ? updatedJobOrder : jo));
        } catch (error) {
              console.error("Application error:", error);
            toast({
                title: "Error Saving Remark",
                description: "Could not save the change. Please try again.",
                variant: "destructive",
            });
        }
    };
    
    const handleToggleComplaintStatus = async (complaintId: string, currentStatus: 'Open' | 'Resolved') => {
        const nStatus = currentStatus === 'Open' ? 'Resolved' : 'Open';
        try {
            await updateComplaint(complaintId, { status: nStatus });
            toast({ title: `Complaint marked as ${nStatus}` });
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error updating status", description: error.message, variant: "destructive" });
        }
    };
    
    const canGenerateInvoice = (job: JobOrder) => {
        const hasPayment = job.paymentStatus === 'Partially Paid' || job.paymentStatus === 'Fully Paid';
        const hasFinalCost = (job.finalCost || 0) > 0;
        return hasFinalCost || hasPayment;
    };

    const canGenerateWaybill = (job: JobOrder) => {
        return job.items.some(item => item.isCompleted);
    }

    const getEditingJobOrderNetTotal = (job: Partial<JobOrder> | null): number => {
        if (!job) return 0;
        const isRental = job.type === 'Rental';
        const orderRentalDays = job.rentalDays && job.rentalDays > 0 ? job.rentalDays : 1;
        const items = job.items || [];
        const calculatedEquipmentTotal = isRental
            ? items.reduce((acc, item) => {
                const days = item.rentalDays && item.rentalDays > 0 ? item.rentalDays : orderRentalDays;
                return acc + (item.price || 0) * (item.quantity || 1) * days;
            }, 0)
            : items.reduce((acc, item) => acc + (item.price || 0) * (item.quantity || 1), 0);
        const rentalChargesTotal = isRental
            ? (job.rentalCharges || []).reduce((acc, c) => acc + (c.amount || 0), 0)
            : 0;
        const grossTotal = calculatedEquipmentTotal + rentalChargesTotal;
        const discountAmt = job.discount || (job.discountPercentage ? (grossTotal * job.discountPercentage) / 100 : 0);
        const netAfterDiscount = Math.max(0, grossTotal - discountAmt);
        const vatAmt = job.vat || (job.vatPercentage ? (netAfterDiscount * job.vatPercentage) / 100 : 0);
        const netTotal = Math.round((netAfterDiscount + vatAmt) * 100) / 100;
        return netTotal > 0 ? netTotal : (job.finalCost || 0);
    };

    const handleJobPaymentStatusChange = (newStatus: PaymentStatus) => {
        if (!editingJobOrder) return;
        const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
        const defaultMethod = paymentTypes[0]?.name || 'Bank Transfer';

        if (newStatus === 'Fully Paid') {
            const fullPayment: Payment = {
                id: uid(),
                date: new Date().toISOString(),
                amount: netTotal,
                method: defaultMethod,
            };
            setEditingJobOrder(prev => ({
                ...prev,
                paymentStatus: 'Fully Paid',
                payments: [fullPayment],
            }));
        } else if (newStatus === 'Partially Paid') {
            const existingPayments = editingJobOrder.payments || [];
            const existingTotal = existingPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
            
            if (existingPayments.length === 0 || existingTotal === 0 || (netTotal > 0 && existingTotal >= netTotal)) {
                const partialPayment: Payment = {
                    id: uid(),
                    date: new Date().toISOString(),
                    amount: 0,
                    method: defaultMethod,
                };
                setEditingJobOrder(prev => ({
                    ...prev,
                    paymentStatus: 'Partially Paid',
                    payments: [partialPayment],
                }));
            } else {
                setEditingJobOrder(prev => ({
                    ...prev,
                    paymentStatus: 'Partially Paid',
                }));
            }
        } else {
            // Unpaid
            setEditingJobOrder(prev => ({
                ...prev,
                paymentStatus: 'Unpaid',
                payments: [],
            }));
        }
    };

    const handleAddPayment = () => {
        if (!editingJobOrder) return;
        const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
        const defaultMethod = paymentTypes[0]?.name || 'Bank Transfer';
        const newPayment: Payment = {
            id: uid(),
            date: new Date().toISOString(),
            amount: 0,
            method: defaultMethod,
        };
        const newPayments = [...(editingJobOrder.payments || []), newPayment];
        const sum = newPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        let derivedStatus: PaymentStatus = editingJobOrder.paymentStatus || 'Partially Paid';
        if (netTotal > 0 && sum >= netTotal) {
            derivedStatus = 'Fully Paid';
        } else {
            derivedStatus = 'Partially Paid';
        }
        setEditingJobOrder(prev => ({ ...prev, paymentStatus: derivedStatus, payments: newPayments }));
    };

    const handlePaymentChange = (paymentId: string, field: 'amount' | 'date' | 'method', value: string | number) => {
        if (!editingJobOrder) return;
        const updatedPayments = (editingJobOrder.payments || []).map(p => {
            if (p.id === paymentId) {
                return { ...p, [field]: value };
            }
            return p;
        });
        const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
        const totalPaid = updatedPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
        let derivedStatus: PaymentStatus = editingJobOrder.paymentStatus || 'Unpaid';
        if (netTotal > 0 && totalPaid >= netTotal) {
            derivedStatus = 'Fully Paid';
        } else if (totalPaid > 0) {
            derivedStatus = 'Partially Paid';
        } else if (updatedPayments.length > 0) {
            derivedStatus = 'Partially Paid';
        } else {
            derivedStatus = 'Unpaid';
        }
        setEditingJobOrder(prev => ({ ...prev, paymentStatus: derivedStatus, payments: updatedPayments }));
    };

    const handleRemovePayment = (paymentId: string) => {
        if (!editingJobOrder) return;
        const updatedPayments = (editingJobOrder.payments || []).filter(p => p.id !== paymentId);
        const netTotal = getEditingJobOrderNetTotal(editingJobOrder);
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
        setEditingJobOrder(prev => ({ ...prev, paymentStatus: derivedStatus, payments: updatedPayments }));
    };

    const handleOpenWaybillDialog = (jobOrder: JobOrder) => {
        const hasActiveWaybills = (jobOrder.generatedHistory || []).some(h => h.type === 'Waybill');
        const hasCustomerMovements = (jobOrder.movements || []).some(m => m.type === 'Customer' || (!m.type && m.recipientName));
        
        let effectiveItems = jobOrder.items || [];
        if (!hasActiveWaybills && !hasCustomerMovements) {
            // Self-heal stale waybilled flags
            effectiveItems = effectiveItems.map(i => ({ ...i, waybilled: false, waybilledQuantity: 0 }));
            updateDoc(doc(db, 'job_orders', jobOrder.id), sanitizeFirestoreData({ items: effectiveItems })).catch(console.error);
        }

        const effectiveJob = { ...jobOrder, items: effectiveItems };
        setWaybillJobOrder(effectiveJob);

        const initialSelected: Record<string, boolean> = {};
        const initialQuantities: Record<string, number> = {};
        effectiveItems.forEach(item => {
            const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
            const remaining = Math.max(0, item.quantity - delivered);
            if (remaining > 0) {
                initialSelected[item.id] = true;
                initialQuantities[item.id] = remaining;
            } else {
                initialSelected[item.id] = false;
                initialQuantities[item.id] = item.quantity;
            }
        });

        // If no items were selected (e.g. all had remaining 0), select all by default so user is never locked out
        const anySelected = Object.values(initialSelected).some(Boolean);
        if (!anySelected && effectiveItems.length > 0) {
            effectiveItems.forEach(item => {
                initialSelected[item.id] = true;
                initialQuantities[item.id] = item.quantity;
            });
        }

        setSelectedWaybillItems(initialSelected);
        setWaybillItemQuantities(initialQuantities);
        setWaybillRecipientType('Customer');
        setWaybillPartnerName('');
        setWaybillPartnerAddress('');
        setWaybillRemark('');
        setIsWaybillDialogOpen(true);
    };

    const handleWaybillItemToggle = (itemId: string) => {
        setSelectedWaybillItems(prev => ({
            ...prev,
            [itemId]: !prev[itemId]
        }));
    };

    const handleConfirmWaybillGeneration = () => {
        if (!waybillJobOrder) return;

        const itemsToWaybill = (waybillJobOrder.items || [])
            .filter(item => selectedWaybillItems[item.id])
            .map(item => {
                const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
                const remaining = Math.max(0, item.quantity - delivered);
                const requestedQty = waybillItemQuantities[item.id] ?? remaining;
                const finalQty = Math.max(1, Math.min(requestedQty, remaining > 0 ? remaining : item.quantity));
                return {
                    ...item,
                    quantity: finalQty
                };
            });

        if (itemsToWaybill.length === 0) {
            toast({ title: "No Items Selected", description: "Please select at least one item to generate a waybill.", variant: "destructive" });
            return;
        }

        if (waybillRecipientType === 'Partner' && (!waybillPartnerName || !waybillPartnerAddress)) {
            toast({ title: "Partner Details Required", description: "Please enter the partner's name and address.", variant: "destructive" });
            return;
        }

        if (waybillRecipientType === 'Customer') {
            const hasPo = Boolean(waybillJobOrder.poDocuments && waybillJobOrder.poDocuments.length > 0);
            const isBypassed = Boolean(waybillJobOrder.poBypass?.bypassed);
            if (!hasPo && !isBypassed) {
                toast({
                    title: "Customer PO Required",
                    description: "You must upload the Customer's Purchase Order (PO) document or have an Admin bypass authorized before generating a delivery waybill for this customer.",
                    variant: "destructive"
                });
                return;
            }
        }

        setActiveHistoryRecord(null);
        setSessionHistoryId(null);
        setShowSortCode(false);
        setShowSwiftCode(false);
        setShowCorrespondingBank(false);
        setPaymentTerms('');
        setHideInvoicePaymentStatus(true);
        setSelectedPrintItemIds(new Set(itemsToWaybill.map(it => it.id)));

        const wbCount = (waybillJobOrder.generatedHistory || []).filter(h => h.type === 'Waybill').length;
        setCustomInvoiceNumber(`WB-${waybillJobOrder.jobOrderNumber}-${wbCount + 1}`);
        setCustomContactPerson(waybillJobOrder.contactPerson || '');

        // Initialize Initiator & Signatories
        const defaultStaff = loggedInUser?.name || '';
        const defaultStaffPortfolio = loggedInUser?.portfolio || '';
        const defaultStaffTitle = loggedInUser?.portfolio || loggedInUser?.department || '';
        const jobAuthorizerUser = waybillJobOrder.approvedById ? users.find(u => u.id === waybillJobOrder.approvedById) : null;
        const resolvedAuthName = waybillJobOrder.authorizedSignatory || jobAuthorizerUser?.name || defaultStaff;
        const resolvedAuthTitle = waybillJobOrder.authorizedSignatoryTitle || jobAuthorizerUser?.portfolio || jobAuthorizerUser?.department || defaultStaffTitle;
        setInitiatorName(defaultStaff);
        setInitiatorEmail(loggedInUser?.email || '');
        setInitiatorPortfolio(defaultStaffPortfolio);
        setAuthorizedSignatory(resolvedAuthName);
        setAuthorizedSignatoryTitle(resolvedAuthTitle);
        setSignerName(resolvedAuthName);
        setSignerSignatureUrl(jobAuthorizerUser?.signatureUrl || loggedInUser?.signatureUrl || '');
        const contactPersonName = waybillJobOrder.contactPerson || '';
        if (contactPersonName && waybillRecipientType === 'Customer') {
            setIncludeCustomerContactPerson(true);
            setCustomerSignatory(contactPersonName);
        } else {
            setIncludeCustomerContactPerson(false);
            setCustomerSignatory('');
        }

        setDocumentToPrint({
            jobOrder: waybillJobOrder,
            type: 'Waybill',
            items: itemsToWaybill,
            recipientType: waybillRecipientType,
            recipientName: waybillRecipientType === 'Partner' ? waybillPartnerName : waybillJobOrder.customerName,
            recipientAddress: waybillRecipientType === 'Partner' ? waybillPartnerAddress : (waybillJobOrder.customerAddress || 'N/A'),
            remark: waybillRemark,
        });
        setIsPrintDialogOpen(true);
    };

    const handleSelectCustomer = (customerId: string) => {
        const customer = customers.find(c => c.id === customerId);
        if (!customer) return;

        if (isMultiCustomer) {
            setEditingJobOrder(prev => {
                if (!prev) return null;
                const currentIds = (prev.customerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
                const currentNames = (prev.customerName?.split(',') || []).map(s => s.trim()).filter(Boolean);

                const isAlreadySelected = currentIds.includes(customer.id) || currentNames.some(n => n.toLowerCase() === customer.name.toLowerCase());

                const newIds = isAlreadySelected
                    ? currentIds.filter(id => id !== customer.id)
                    : [...currentIds, customer.id];

                const newNames = isAlreadySelected
                    ? currentNames.filter(name => name.toLowerCase() !== customer.name.toLowerCase())
                    : [...currentNames, customer.name];

                const updatedCustomerName = newNames.join(', ');
                let updatedJobNumber = prev.jobOrderNumber;
                if (!prev.id && updatedCustomerName) {
                    updatedJobNumber = generateNewJobNumber(updatedCustomerName, prev.date, customer.companyCode || undefined);
                }

                return {
                    ...prev,
                    customerId: newIds.join(','),
                    customerName: updatedCustomerName,
                    customerAddress: isAlreadySelected ? prev.customerAddress : (prev.customerAddress || customer.address || null),
                    contactPerson: !isAlreadySelected && customer.contactPerson ? customer.contactPerson : (prev.contactPerson || ''),
                    jobOrderNumber: updatedJobNumber,
                };
            });
        } else {
            setEditingJobOrder(prev => {
                if (!prev) return null;
                let updatedJobNumber = prev.jobOrderNumber;
                if (!prev.id) {
                    updatedJobNumber = generateNewJobNumber(customer.name, prev.date, customer.companyCode || undefined);
                }
                return { 
                    ...prev, 
                    customerId: customer.id, 
                    customerName: customer.name, 
                    customerAddress: customer.address || null,
                    contactPerson: customer.contactPerson || '',
                    jobOrderNumber: updatedJobNumber 
                };
            });
            setCustomerPopoverOpen(false);
        }
    };

    const handleRemoveCustomerByName = (nameToRemove: string) => {
        setEditingJobOrder(prev => {
            if (!prev) return null;
            const currentNames = (prev.customerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
            const remainingNames = currentNames.filter(n => n.toLowerCase() !== nameToRemove.toLowerCase());
            
            const matchedCustomer = customers.find(c => c.name.toLowerCase() === nameToRemove.toLowerCase());
            const currentIds = (prev.customerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
            const remainingIds = matchedCustomer ? currentIds.filter(id => id !== matchedCustomer.id) : currentIds;

            return {
                ...prev,
                customerId: remainingIds.join(','),
                customerName: remainingNames.join(', ')
            };
        });
    };


    const handleCreateNewCustomer = (name: string) => {
        setNewCustomerName(name);
        setIsNewCustomerDialogOpen(true);
    };

    const handleSaveNewCustomer = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const name = formData.get("name") as string;
        const email = formData.get("email") as string;
        const phone = formData.get("phone") as string;
        const address = formData.get("address") as string;
        const contactPerson = formData.get("contactPerson") as string;
        const companyCode = (formData.get("companyCode") as string)?.trim().toUpperCase() || undefined;
        const rawBankIds = formData.getAll("defaultBankAccountIds").map(String).filter(Boolean);
        const defaultBankAccountId = rawBankIds[0] || null;
        const defaultBankAccountIds = rawBankIds.length > 0 ? rawBankIds : null;

        if (!name) {
            toast({ title: "Name is required", variant: "destructive" });
            return;
        }
        try {
            await addCustomer({
              name,
              email: email || null,
              phone: phone || null,
              address: address || null,
              contactPerson: contactPerson || null,
              companyCode: companyCode || null,
              defaultBankAccountId,
              defaultBankAccountIds,
            });
            toast({ title: "Customer Created", description: `"${name}" has been added to your client base.` });
            
            setEditingJobOrder(prev => {
                if (!prev) return null;
                const updatedJobNum = !prev.id ? generateNewJobNumber(name, prev.date, companyCode) : prev.jobOrderNumber;
                return {
                    ...prev,
                    customerId: `cust_${Date.now()}`,
                    customerName: name,
                    customerAddress: address || null,
                    contactPerson: contactPerson || '',
                    jobOrderNumber: updatedJobNum,
                };
            });

            setIsNewCustomerDialogOpen(false);
            setCustomerPopoverOpen(false);
            
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error creating customer", description: error.message, variant: "destructive" });
        }
    };
    
    const handleJobSelectionChange = (jobId: string, isSelected: boolean) => {
        setSelectedJobOrderIds(prev => {
            const newSelection = new Set(prev);
            if (isSelected) {
                newSelection.add(jobId);
            } else {
                newSelection.delete(jobId);
            }
            return newSelection;
        });
    };
    
    const handleBulkDelete = async () => {
        const idsToDelete = Array.from(selectedJobOrderIds);
        if (idsToDelete.length === 0 || !loggedInUser?.businessId) return;
    
        const jobsToDelete = jobOrders.filter(jo => idsToDelete.includes(jo.id));
    
        const batch = writeBatch(db);
        jobsToDelete.forEach(job => {
            batch.delete(doc(db, "job_orders", job.id));
        });
    
        try {
            await batch.commit();
            toast({ title: `${jobsToDelete.length} job order(s) deleted`, variant: "destructive" });
    
            if (selectedJobOrder && idsToDelete.includes(selectedJobOrder.id)) {
                setSelectedJobOrder(null);
            }
            setSelectedJobOrderIds(new Set());
    
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error during bulk delete", description: error.message, variant: "destructive" });
        }
    };
    
    const handleOpenReturnWaybill = async (filePath?: string) => {
        if (!filePath || !loggedInUser?.businessId) return;
        try {
            const url = filePath.startsWith('http') ? filePath : await getPublicUrl(loggedInUser.businessId, filePath);
            if (url) window.open(url, '_blank', 'noopener,noreferrer');
        } catch (e: any) {
            toast({ title: 'Could not open return waybill', description: e.message, variant: 'destructive' });
        }
    };

    const handleOpenReturnDialog = (item: JobOrderItem, defaultMode: 'send_to_workshop' | 'inspect_and_confirm' = 'send_to_workshop') => {
        setItemToReturn(item);
        setReturnWaybillFile(null);
        setUploadProgress(0);
        setReturnActionType(item.returnPendingInspection ? 'inspect_and_confirm' : defaultMode);
        setReturnCondition(item.returnCondition || 'Good (Ready for Stock / Re-Rent)');
        setReturnInspectionNotes(item.returnInspectionNotes || '');
        setIsReturnDialogOpen(true);
    };

    const handleConfirmReturn = async () => {
        if (!selectedJobOrder || !itemToReturn || !loggedInUser?.businessId) {
            toast({ title: 'Error', description: 'Missing required return information.', variant: 'destructive' });
            return;
        }

        if (!returnWaybillFile && !itemToReturn.returnDocumentPath) {
            toast({ title: 'Return Waybill Required', description: 'Please upload the customer\'s return waybill document.', variant: 'destructive' });
            return;
        }

        setIsProcessingReturn(true);
        setUploadProgress(0);
        try {
            let filePath = itemToReturn.returnDocumentPath || '';
            if (returnWaybillFile) {
                const folderPath = `${selectedJobOrder.customerName}/${selectedJobOrder.jobOrderNumber}/returns`;
                const newFileName = `${Date.now()}-${returnWaybillFile.name}`;
                const renamedFile = new File([returnWaybillFile], newFileName, { type: returnWaybillFile.type });
                filePath = `${folderPath}/${newFileName}`;
                await uploadFile(loggedInUser.businessId!, folderPath, renamedFile, setUploadProgress);
            }

            await runTransaction(db, async (transaction) => {
                const jobRef = doc(db, 'job_orders', selectedJobOrder.id);
                const jobDocPromise = transaction.get(jobRef);
                
                let targetInvId = itemToReturn.inventoryItemId;
                if (!targetInvId && itemToReturn.description) {
                    const norm = itemToReturn.description.trim().toLowerCase();
                    targetInvId = inventory.find(i => i.name?.trim().toLowerCase() === norm)?.id;
                }

                let invRef;
                let invDocPromise;
                if (targetInvId && returnActionType === 'inspect_and_confirm') {
                    invRef = doc(db, 'inventory', targetInvId);
                    invDocPromise = transaction.get(invRef);
                }
    
                const [jobDoc, invDoc] = await Promise.all([jobDocPromise, invDocPromise]);
    
                if (!jobDoc.exists()) {
                    throw new Error("Job order not found.");
                }
    
                const jobData = jobDoc.data() as JobOrder;
                const isSendToWorkshop = returnActionType === 'send_to_workshop';

                const updatedItems = jobData.items.map(item => {
                    if (item.id === itemToReturn.id) {
                        if (isSendToWorkshop) {
                            return {
                                ...item,
                                returnPendingInspection: true,
                                returnReceivedAt: new Date().toISOString(),
                                returnReceivedBy: loggedInUser?.name || 'Staff',
                                returnDocumentPath: filePath || item.returnDocumentPath || '',
                                returnInspectionNotes: returnInspectionNotes || item.returnInspectionNotes || '',
                                inventoryItemId: targetInvId || item.inventoryItemId,
                            };
                        } else {
                            return {
                                ...item,
                                returned: true,
                                returnPendingInspection: false,
                                returnInspected: true,
                                returnInspectedAt: new Date().toISOString(),
                                returnInspectedBy: loggedInUser?.name || 'Staff',
                                returnCondition: returnCondition,
                                returnInspectionNotes: returnInspectionNotes,
                                returnDocumentPath: filePath || item.returnDocumentPath || '',
                                inventoryItemId: targetInvId || item.inventoryItemId,
                            };
                        }
                    }
                    return item;
                });

                const returnMovement: JobMovement = {
                    id: `mv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                    date: new Date().toISOString(),
                    type: 'Return',
                    recipientName: `${selectedJobOrder.customerName} → Workshop`,
                    recipientAddress: 'Workshop Inspection Yard',
                    details: isSendToWorkshop
                        ? `Customer return logged for "${itemToReturn.description}". Routed to Workshop for physical condition inspection and return confirmation.${returnInspectionNotes ? ` Notes: ${returnInspectionNotes}` : ''}`
                        : `Customer return inspected & confirmed (${returnCondition}) by ${loggedInUser?.name || 'Staff'}. Restocked into inventory.${returnInspectionNotes ? ` Notes: ${returnInspectionNotes}` : ''}`,
                    items: [`${itemToReturn.description} (Qty: ${itemToReturn.quantity})`],
                };

                const nextMovements = [...(jobData.movements || []), returnMovement];

                transaction.update(jobRef, sanitizeFirestoreData({
                    items: updatedItems,
                    movements: nextMovements,
                }));
    
                // Restock inventory only upon inspection confirmation
                if (!isSendToWorkshop && invRef && invDoc?.exists()) {
                    const newQuantity = (invDoc.data().quantity || 0) + itemToReturn.quantity;
                    transaction.update(invRef, { quantity: newQuantity });
                }

                setSelectedJobOrder(prev => prev && prev.id === selectedJobOrder.id ? { ...prev, items: updatedItems, movements: nextMovements } : prev);
                setJobOrders(prev => prev.map(j => j.id === selectedJobOrder.id ? { ...j, items: updatedItems, movements: nextMovements } : j));
            });
    
            if (returnActionType === 'send_to_workshop') {
                toast({
                    title: 'Routed to Workshop',
                    description: `${itemToReturn.description} received and sent to Workshop for physical condition inspection and return confirmation.`,
                });
            } else {
                toast({
                    title: 'Item Returned & Inspected',
                    description: `${itemToReturn.description} marked as returned (${returnCondition}) and inventory updated.`,
                });
            }
            setIsReturnDialogOpen(false);
            setItemToReturn(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: 'Error Processing Return', description: error.message, variant: 'destructive' });
        } finally {
            setIsProcessingReturn(false);
            setUploadProgress(0);
        }
    };


    const handleSetManualItem = (manual: boolean) => {
        setIsManualItem(manual);
        if (manual && editingItem) {
            setEditingItem(prev => ({
                ...(prev || EMPTY_JOB_ORDER_ITEM),
                description: '',
                price: 0,
                inventoryItemId: undefined
            }));
        }
    };

    const handleInventoryItemSelect = (invItem: InventoryItem) => {
        if (editingItem) {
            const isRental = editingJobOrder?.type === 'Rental';
            const updatedItem: JobOrderItem = {
                ...editingItem,
                description: invItem.name,
                price: isRental ? (editingJobOrder?.rentalRatePerDay || 0) : invItem.price,
                rentalDays: isRental ? (editingJobOrder?.rentalDays || undefined) : undefined,
                inventoryItemId: invItem.id,
            };
            setEditingItem(updatedItem);
            setInventoryPopoverOpen(false);
        }
    };

    const getJobOrderFinancials = useCallback((jo: JobOrder) => {
        return getJobOrderTrueFinancials(jo);
    }, []);

    const activeDossierJobOrders = useMemo(() => {
        const baseList = selectedJobOrderIds.size > 0
            ? jobOrders.filter(jo => selectedJobOrderIds.has(jo.id))
            : sortedJobOrders;

        return [...baseList].sort((a, b) => {
            const timeA = a.date ? new Date(a.date).getTime() : 0;
            const timeB = b.date ? new Date(b.date).getTime() : 0;
            if (timeB !== timeA) return timeB - timeA;
            return (b.jobOrderNumber || "").localeCompare(a.jobOrderNumber || "");
        });
    }, [jobOrders, selectedJobOrderIds, sortedJobOrders]);

    const dossierTotals = useMemo(() => {
        let gross = 0;
        let discount = 0;
        let vat = 0;
        let net = 0;
        let paid = 0;
        let balance = 0;

        activeDossierJobOrders.forEach(jo => {
            const f = getJobOrderTrueFinancials(jo);
            const joCurr = jo.currency || currency || 'NGN';
            const rate = jo.exchangeRate;

            const convGross = convertToBaseCurrency(f.gross, joCurr, currency, exchangeRates, rate);
            const convDiscount = convertToBaseCurrency(f.discount, joCurr, currency, exchangeRates, rate);
            const convVat = convertToBaseCurrency(f.vat, joCurr, currency, exchangeRates, rate);
            const convNet = convertToBaseCurrency(f.net, joCurr, currency, exchangeRates, rate);
            const convPaid = convertToBaseCurrency(f.paid, joCurr, currency, exchangeRates, rate);
            const convBalance = convertToBaseCurrency(f.balance, joCurr, currency, exchangeRates, rate);

            gross += convGross.baseAmount;
            discount += convDiscount.baseAmount;
            vat += convVat.baseAmount;
            net += convNet.baseAmount;
            paid += convPaid.baseAmount;
            balance += convBalance.baseAmount;
        });

        return { gross, discount, vat, net, paid, balance };
    }, [activeDossierJobOrders, currency, exchangeRates]);

    const handleGenerateJobOrderReport = async () => {
        if (!canViewFinancials) {
            toast({ title: "Access Restricted", description: "You do not have permission to generate reports.", variant: "destructive" });
            return;
        }
        if (!loggedInUser?.businessId) {
            toast({ title: "Error", description: "Could not identify business to save the export.", variant: "destructive" });
            return;
        }
        setIsGeneratingReport(true);
        try {
            const baseList = selectedJobOrderIds.size > 0
                ? jobOrders.filter(jo => selectedJobOrderIds.has(jo.id))
                : sortedJobOrders;

            const activeJobs = [...baseList].sort((a, b) => {
                const timeA = a.date ? new Date(a.date).getTime() : 0;
                const timeB = b.date ? new Date(b.date).getTime() : 0;
                if (timeB !== timeA) return timeB - timeA;
                return (b.jobOrderNumber || "").localeCompare(a.jobOrderNumber || "");
            });

            if (activeJobs.length === 0) {
                toast({ title: "No Records", description: "There are no job orders to export.", variant: "destructive" });
                return;
            }

            // Pre-resolve URLs with cache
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

            const rows = await Promise.all(
                activeJobs.map(async (jo, index) => {
                    const f = getJobOrderFinancials(jo);
                    const joCurrency = jo.currency || currency || 'NGN';

                    // Detailed items summary
                    const itemsSummary = (jo.items || []).map((it, idx) => {
                        return `${idx + 1}. ${it.description} (Qty: ${it.quantity || 1} @ ${joCurrency} ${(it.price || 0).toLocaleString()}${it.serialNumber ? ` | S/N: ${it.serialNumber}` : ''})`;
                    }).join(" | ");

                    // Payment details
                    const paymentsList = jo.payments || [];
                    const paymentDetails = paymentsList.length > 0
                        ? paymentsList.map(p => {
                            const dStr = p.date ? (() => { try { return format(new Date(p.date), 'yyyy-MM-dd'); } catch { return p.date; } })() : '-';
                            return `${dStr}: ${joCurrency} ${(Number(p.amount) || 0).toLocaleString()} via ${p.method || 'Cash'}`;
                        }).join(" | ")
                        : (f.paid > 0 ? `${joCurrency} ${f.paid.toLocaleString()} (Paid)` : "No payments recorded");

                    // Customer Request Evidence (Mail / RFQ) - Pre-Quote Audit Evidence
                    const reqDocs = ((jo as any).customerRequestDocuments && (jo as any).customerRequestDocuments.length > 0)
                        ? (jo as any).customerRequestDocuments
                        : (jo.requestDocuments || []);
                    const requestLinks = await Promise.all(reqDocs.map(async (d: any) => {
                        const pathOrUrl = typeof d === 'string' ? d : (d.url || d.path);
                        const resolved = await resolveUrl(pathOrUrl);
                        const fileName = (typeof d === 'object' && d.name) || (pathOrUrl ? pathOrUrl.split('/').pop() : 'Request');
                        return resolved ? `${resolved} (${fileName})` : (pathOrUrl || '');
                    }));
                    const customerRequestEvidenceColumn = requestLinks.filter(Boolean).join(" | ");

                    // Client Purchase Order (PO) Documents
                    const poDocs = jo.poDocuments || [];
                    const poLinks = await Promise.all(poDocs.map(async (d: any) => {
                        const pathOrUrl = typeof d === 'string' ? d : (d.url || d.path);
                        const resolved = await resolveUrl(pathOrUrl);
                        const fileName = (typeof d === 'object' && d.name) || (pathOrUrl ? pathOrUrl.split('/').pop() : 'PO Doc');
                        return resolved ? `${resolved} (${fileName})` : (pathOrUrl || '');
                    }));
                    const clientPoDocumentsColumn = poLinks.filter(Boolean).join(" | ");

                    // Generated Document History (Quote, Proforma, Waybill, Invoice)
                    const historyRecords = jo.generatedHistory || [];
                    const historyLinks = await Promise.all(historyRecords.map(async (h) => {
                        const url = await resolveUrl(h.pdfUrl || h.pdfPath);
                        const dateStr = h.date ? (() => { try { return format(new Date(h.date), 'yyyy-MM-dd'); } catch { return h.date; } })() : '';
                        return url ? `${url} (${h.action || 'Saved'} ${dateStr})` : (h.pdfPath || `${h.type} ${dateStr}`);
                    }));
                    const generatedHistoryColumn = historyLinks.filter(Boolean).join(" | ");

                    // Attached Files
                    const rawDocRefs: (DocumentReference | string)[] = [
                        ...(jo.requestDocuments || []),
                        ...(jo.poDocuments || []),
                    ];
                    (jo.items || []).forEach(it => {
                        if (it.returnDocumentPath) {
                            rawDocRefs.push(it.returnDocumentPath);
                        }
                    });
                    const attachedLinks = await Promise.all(rawDocRefs.map(async (d) => {
                        const pathOrUrl = typeof d === 'string' ? d : (d.url || d.path);
                        return await resolveUrl(pathOrUrl);
                    }));
                    const attachedFilesColumn = attachedLinks.filter(Boolean).join(" | ");

                    const poStr = jo.poNumber || (jo.poNumbers?.map(p => p.poNumber).filter(Boolean).join(', ')) || "—";
                    const convNet = convertToBaseCurrency(f.net, joCurrency, currency, exchangeRates, jo.exchangeRate);
                    const convPaid = convertToBaseCurrency(f.paid, joCurrency, currency, exchangeRates, jo.exchangeRate);
                    const convBalance = convertToBaseCurrency(f.balance, joCurrency, currency, exchangeRates, jo.exchangeRate);

                    return {
                        "S/N": index + 1,
                        "Job Order No.": jo.jobOrderNumber,
                        "Date": jo.date ? (() => { try { return format(new Date(jo.date), 'yyyy-MM-dd'); } catch { return jo.date; } })() : "—",
                        "Customer": jo.customerName || "—",
                        "Customer Address": jo.customerAddress || "—",
                        "Type": jo.type,
                        "Status": jo.status,
                        "PO Number": poStr,
                        "Contact Person": jo.contactPerson || "—",
                        "Description": jo.description || "—",
                        "Items Summary": itemsSummary || "—",
                        "Currency": joCurrency,
                        "Gross Amount": f.gross.toFixed(2),
                        "Discount": f.discount.toFixed(2),
                        "VAT": f.vat.toFixed(2),
                        "Net Total Cost": f.net.toFixed(2),
                        "Total Paid": f.paid.toFixed(2),
                        "Balance Due": f.balance.toFixed(2),
                        [`Base Currency`]: currency,
                        [`Converted Net Total (${currency})`]: convNet.baseAmount.toFixed(2),
                        [`Converted Total Paid (${currency})`]: convPaid.baseAmount.toFixed(2),
                        [`Converted Balance Due (${currency})`]: convBalance.baseAmount.toFixed(2),
                        "Payment Status": jo.paymentStatus || "Unpaid",
                        "Payment History": paymentDetails,
                        "Customer Request Evidence (Mail/RFQ - Pre-Quote)": customerRequestEvidenceColumn || "—",
                        "Generated Document History": generatedHistoryColumn || "—",
                        "Client PO Documents": clientPoDocumentsColumn || (jo.poBypass?.bypassed ? `Bypassed by ${jo.poBypass.authorizedByName}` : "—"),
                        "Attached Files": attachedFilesColumn || "—",
                    };
                })
            );

            const csvString = Papa.unparse(rows);
            const blob = new Blob(["\uFEFF" + csvString], { type: "text/csv;charset=utf-8;" });
            const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
            const fileName = `Job_Orders_Operations_Report_${nowFormatted}.csv`;
            const filePath = `generated_documents/${fileName}`;

            await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
            const publicUrl = await getPublicUrl(loggedInUser.businessId, filePath);

            sessionStorage.setItem('pdfUrl', publicUrl);
            sessionStorage.setItem('returnPath', pathname);
            router.push('/pdf-viewer');
        } catch (error: any) {
            console.error("Job Order Report Generation Error: ", error);
            toast({ title: "Report Generation Failed", description: error.message || "An error occurred while generating the CSV report.", variant: "destructive" });
        } finally {
            setIsGeneratingReport(false);
        }
    };

    const handleExport = handleGenerateJobOrderReport;

    const handleGenerateWorkshopRegisterPdf = async () => {
        try {
            const baseList = selectedJobOrderIds.size > 0
                ? jobOrders.filter(jo => selectedJobOrderIds.has(jo.id))
                : sortedJobOrders;

            if (baseList.length === 0) {
                toast({ title: "No Records", description: "There are no job orders to include in the workshop register.", variant: "destructive" });
                return;
            }

            const activeJobs = [...baseList].sort((a, b) => {
                const timeA = a.date ? new Date(a.date).getTime() : 0;
                const timeB = b.date ? new Date(b.date).getTime() : 0;
                if (timeB !== timeA) return timeB - timeA;
                return (b.jobOrderNumber || "").localeCompare(a.jobOrderNumber || "");
            });

            const dateRangeStr = date?.from 
                ? (date.to ? `${format(date.from, "dd MMM yyyy")} – ${format(date.to, "dd MMM yyyy")}` : `From ${format(date.from, "dd MMM yyyy")}`) 
                : "All Filtered Records";

            const doc = generateWorkshopRegisterPdf(activeJobs, {
                dateRangeText: dateRangeStr,
                businessProfile,
                generatedByName: loggedInUser?.name || loggedInUser?.email || "Operations",
            });

            const pdfBlob = doc.output("blob");
            const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
            const fileName = `Workshop_Delivery_Register_${nowFormatted}.pdf`;

            downloadBlob(pdfBlob, fileName);

            if (loggedInUser?.businessId) {
                try {
                    const filePath = `generated_documents/${fileName}`;
                    await uploadFile(loggedInUser.businessId, 'generated_documents', new File([pdfBlob], fileName, { type: 'application/pdf' }), () => {});
                } catch (uploadErr) {
                    console.warn("Background upload of register PDF failed:", uploadErr);
                }
            }

            toast({
                title: "Register PDF Downloaded",
                description: `Workshop & Delivery Register compiled for ${activeJobs.length} job orders without prices.`,
            });
        } catch (error: any) {
            console.error("Workshop Register PDF Generation Error: ", error);
            toast({ title: "Generation Failed", description: error.message || "An error occurred while generating the PDF.", variant: "destructive" });
        }
    };

    const handleGenerateWorkshopRegisterCsv = async () => {
        try {
            const baseList = selectedJobOrderIds.size > 0
                ? jobOrders.filter(jo => selectedJobOrderIds.has(jo.id))
                : sortedJobOrders;

            if (baseList.length === 0) {
                toast({ title: "No Records", description: "There are no job orders to include in the workshop register.", variant: "destructive" });
                return;
            }

            const activeJobs = [...baseList].sort((a, b) => {
                const timeA = a.date ? new Date(a.date).getTime() : 0;
                const timeB = b.date ? new Date(b.date).getTime() : 0;
                if (timeB !== timeA) return timeB - timeA;
                return (b.jobOrderNumber || "").localeCompare(a.jobOrderNumber || "");
            });

            const { rows } = extractWorkshopRegisterRows(activeJobs);

            const csvRows = rows.map(r => ({
                "S/N": r.sn,
                "Date": r.dateStr,
                "Job Order #": r.jobOrderNumber,
                "Customer / Client": r.customerName,
                "Part Number": r.partNumber,
                "Equipment / Item Description": r.description,
                "Serial Number": r.serialNumber || "—",
                "Quantity": r.orderQuantity,
                "Done": "",
                "Deliv.": "",
                "Ground": "",
                "Remark": "",
            }));

            const csvString = Papa.unparse(csvRows);
            const blob = new Blob(["\uFEFF" + csvString], { type: "text/csv;charset=utf-8;" });
            const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
            const fileName = `Workshop_Items_Delivery_Register_${nowFormatted}.csv`;

            downloadBlob(blob, fileName);

            if (loggedInUser?.businessId) {
                try {
                    const filePath = `generated_documents/${fileName}`;
                    await uploadFile(loggedInUser.businessId, 'generated_documents', new File([blob], fileName, { type: 'text/csv' }), () => {});
                } catch (uploadErr) {
                    console.warn("Background upload of register CSV failed:", uploadErr);
                }
            }

            toast({
                title: "Register CSV Downloaded",
                description: `Exported ${csvRows.length} items across ${activeJobs.length} job orders to Excel/CSV.`,
            });
        } catch (error: any) {
            console.error("Workshop Register CSV Generation Error: ", error);
            toast({ title: "Export Failed", description: error.message || "An error occurred while generating the CSV.", variant: "destructive" });
        }
    };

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

        if (activeDossierJobOrders.length === 0) {
            toast({ title: "No Records", description: "There are no active job orders to compile.", variant: "destructive" });
            return;
        }

        setIsGeneratingDossier(true);
        setDossierResult(null);
        cancelDossierRef.current = false;
        setDossierProgress({
            current: 0,
            total: activeDossierJobOrders.length,
            stepText: "Initializing audit dossier...",
            percent: 2,
        });

        const sliceHtmlToJsPdfBuffer = async (element: HTMLElement): Promise<ArrayBuffer> => {
            const tempPdf = await renderElementToSmartJsPdf(element, { 
                margin: 10, 
                scale: 1.5,
                imageType: 'JPEG',
                imageQuality: 0.82
            });
            return tempPdf.output('arraybuffer');
        };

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
                        const blob = new Blob([buffer]);
                        if (typeof createImageBitmap === "function") {
                            const imgBitmap = await createImageBitmap(blob);
                            const canvas = document.createElement("canvas");
                            canvas.width = imgBitmap.width;
                            canvas.height = imgBitmap.height;
                            const ctx = canvas.getContext("2d");
                            ctx?.drawImage(imgBitmap, 0, 0);
                            const dataUrl = canvas.toDataURL("image/png");
                            const b64 = dataUrl.split(",")[1];
                            const binaryStr = atob(b64);
                            const bytes = new Uint8Array(binaryStr.length);
                            for (let i = 0; i < binaryStr.length; i++) {
                                bytes[i] = binaryStr.charCodeAt(i);
                            }
                            embeddedImg = await doc.embedPng(bytes);
                        } else {
                            const imgUrl = URL.createObjectURL(blob);
                            const img = new window.Image();
                            await new Promise((resolve, reject) => {
                                img.onload = resolve;
                                img.onerror = reject;
                                img.src = imgUrl;
                            });
                            const canvas = document.createElement("canvas");
                            canvas.width = img.naturalWidth || img.width;
                            canvas.height = img.naturalHeight || img.height;
                            const ctx = canvas.getContext("2d");
                            ctx?.drawImage(img, 0, 0);
                            URL.revokeObjectURL(imgUrl);
                            const dataUrl = canvas.toDataURL("image/png");
                            const b64 = dataUrl.split(",")[1];
                            const binaryStr = atob(b64);
                            const bytes = new Uint8Array(binaryStr.length);
                            for (let i = 0; i < binaryStr.length; i++) {
                                bytes[i] = binaryStr.charCodeAt(i);
                            }
                            embeddedImg = await doc.embedPng(bytes);
                        }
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
                total: activeDossierJobOrders.length,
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

            // 2. Loop sequentially through each job order
            for (let i = 0; i < activeDossierJobOrders.length; i++) {
                if (cancelDossierRef.current) {
                    toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
                    return;
                }

                const jo = activeDossierJobOrders[i];
                const joNumber = jo.jobOrderNumber || jo.id.slice(0, 7).toUpperCase();
                const basePercent = 5 + Math.round(((i) / activeDossierJobOrders.length) * 90);

                // Build the list of key generated documents to compile for this job order:
                // Key document types: Quote, Waybill to original client, Invoice (including split invoices), Full Report
                interface JobDocSpec {
                    type: 'List' | 'Invoice' | 'Waybill' | 'Quote' | 'Full Report' | 'Proforma Invoice';
                    title: string;
                    pdfUrl?: string | null;
                    pdfPath?: string | null;
                    items?: JobOrderItem[];
                    customInvoiceNumber?: string;
                    selectedBankAccounts?: BankAccount[];
                    selectedTaxes?: Tax[];
                    hidePrices?: boolean;
                    recipientType?: 'Customer' | 'Partner' | null;
                    recipientName?: string;
                    recipientAddress?: string;
                    remark?: string;
                    generatedDate?: string;
                    displayCurrency?: string;
                    conversionRate?: number;
                    splitPercentage?: number;
                    poNumber?: string;
                    poSuffix?: string;
                }

                const docsToCompile: JobDocSpec[] = [];
                const historyRecords = (jo.generatedHistory || []) as GeneratedDocumentRecord[];

                // Filter valid key documents from generatedHistory
                const validHistory = historyRecords.filter(h => {
                    if (!h.type) return false;
                    if (h.type === 'Waybill') {
                        // Only include waybill to original client
                        return !h.recipientType || h.recipientType === 'Customer' || h.recipientName === jo.customerName;
                    }
                    return ['Quote', 'Invoice', 'Proforma Invoice'].includes(h.type);
                });

                // Order sequence: Quote (1), Waybill to client (2), Proforma/Invoice (3)
                const typePriority: Record<string, number> = {
                    'Quote': 1,
                    'Waybill': 2,
                    'Proforma Invoice': 3,
                    'Invoice': 4,
                };

                // Deduplicate history to ensure we compile the latest version of each document type (and split variations)
                const latestDocsByKey = new Map<string, GeneratedDocumentRecord>();
                validHistory.forEach(h => {
                    const key = `${h.type}_${h.documentNumber || ''}_${h.splitPercentage || ''}`;
                    const existing = latestDocsByKey.get(key);
                    const existingTime = existing?.date ? new Date(existing.date).getTime() : 0;
                    const hTime = h.date ? new Date(h.date).getTime() : 0;
                    if (!existing || hTime >= existingTime) {
                        latestDocsByKey.set(key, h);
                    }
                });

                const sortedHistory = Array.from(latestDocsByKey.values()).sort((a, b) => {
                    const pA = typePriority[a.type] || 99;
                    const pB = typePriority[b.type] || 99;
                    if (pA !== pB) return pA - pB;
                    const dateA = a.date ? new Date(a.date).getTime() : 0;
                    const dateB = b.date ? new Date(b.date).getTime() : 0;
                    return dateB - dateA;
                });

                if (sortedHistory.length > 0) {
                    sortedHistory.forEach(h => {
                        const splitText = h.splitPercentage ? ` (${h.splitPercentage}% Split)` : '';
                        docsToCompile.push({
                            type: h.type as any,
                            title: `${h.type}${splitText} #${h.documentNumber || jo.jobOrderNumber}`,
                            pdfUrl: h.pdfUrl,
                            pdfPath: h.pdfPath,
                            items: h.items && h.items.length > 0 ? h.items : (jo.items || []),
                            customInvoiceNumber: h.documentNumber || undefined,
                            selectedBankAccounts: h.selectedBankAccounts,
                            selectedTaxes: h.selectedTaxes,
                            hidePrices: h.hidePrices,
                            recipientType: h.recipientType,
                            recipientName: h.recipientName || jo.customerName,
                            recipientAddress: h.recipientAddress || jo.customerAddress || undefined,
                            remark: h.remark || undefined,
                            generatedDate: h.date,
                            displayCurrency: h.displayCurrency || jo.currency || currency || 'NGN',
                            conversionRate: h.conversionRate || undefined,
                            splitPercentage: h.splitPercentage || undefined,
                            poNumber: h.poNumber || undefined,
                            poSuffix: h.poSuffix || undefined,
                        });
                    });

                    // If history doesn't have a Quote and job is Quote or has items, include it
                    const hasQuote = sortedHistory.some(h => h.type === 'Quote');
                    if (!hasQuote && (jo.type === 'Quote' || (jo.items && jo.items.length > 0))) {
                        docsToCompile.unshift({
                            type: 'Quote',
                            title: `Quote #${jo.jobOrderNumber}`,
                            items: jo.items || [],
                            displayCurrency: jo.currency || currency || 'NGN',
                        });
                    }

                    // If history doesn't have an Invoice and job is Order/Rental, include it
                    const hasInvoice = sortedHistory.some(h => h.type === 'Invoice' || h.type === 'Proforma Invoice');
                    if (!hasInvoice && jo.type !== 'Quote') {
                        docsToCompile.push({
                            type: 'Invoice',
                            title: `Invoice #${jo.jobOrderNumber}`,
                            items: jo.items || [],
                            displayCurrency: jo.currency || currency || 'NGN',
                        });
                    }
                } else {
                    // History is empty: generate standard suite of official documents
                    if (jo.type === 'Quote' || (jo.items && jo.items.length > 0)) {
                        docsToCompile.push({
                            type: 'Quote',
                            title: `Quote #${jo.jobOrderNumber}`,
                            items: jo.items || [],
                            displayCurrency: jo.currency || currency || 'NGN',
                        });
                    }
                    if ((jo.items || []).some(i => i.waybilled || i.isCompleted)) {
                        docsToCompile.push({
                            type: 'Waybill',
                            title: `Waybill #${jo.jobOrderNumber}`,
                            items: (jo.items || []).filter(i => i.waybilled || i.isCompleted),
                            recipientType: 'Customer',
                            recipientName: jo.customerName,
                            recipientAddress: jo.customerAddress || undefined,
                            displayCurrency: jo.currency || currency || 'NGN',
                        });
                    }
                    if (jo.type !== 'Quote') {
                        docsToCompile.push({
                            type: 'Invoice',
                            title: `Invoice #${jo.jobOrderNumber}`,
                            items: jo.items || [],
                            displayCurrency: jo.currency || currency || 'NGN',
                        });
                    }
                }

                // Helper to fetch and append an attached document (PDF pages or image) into masterPdf
                const appendAttachedDocToMasterPdf = async (docItem: DocumentReference | string, docCategoryLabel: string) => {
                    if (cancelDossierRef.current) return;
                    const docPath = typeof docItem === 'string' ? docItem : docItem.path;
                    const docUrl = typeof docItem === 'object' && docItem.url ? docItem.url : '';
                    const targetUrl = docUrl || await resolveUrl(docPath);
                    if (!targetUrl) return;

                    try {
                        let buffer: ArrayBuffer | null = null;

                        // 1. Try direct fetch
                        try {
                            const directRes = await fetch(targetUrl);
                            if (directRes.ok) {
                                buffer = await directRes.arrayBuffer();
                            }
                        } catch (directErr) {
                            console.warn(`Direct attachment fetch failed for ${docCategoryLabel}, trying server proxy...`, directErr);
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
                                console.warn(`Proxy fetch failed for ${docCategoryLabel}:`, proxyErr);
                            }
                        }

                        // 3. Re-resolve fresh URL if needed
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
                                console.warn(`Re-resolving fresh attachment URL failed for ${docCategoryLabel}:`, freshErr);
                            }
                        }

                        if (!buffer) {
                            console.warn(`Could not retrieve file bytes for ${docCategoryLabel} on job order ${joNumber}:`, targetUrl);
                            return;
                        }

                        const header = new Uint8Array(buffer.slice(0, 4));
                        const isPdf = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46; // %PDF

                        if (isPdf) {
                            try {
                                const attachedPdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
                                const attachedPages = await masterPdf.copyPages(attachedPdf, attachedPdf.getPageIndices());
                                attachedPages.forEach(p => masterPdf.addPage(p));
                            } catch (pdfErr) {
                                console.warn(`Could not load attached PDF for ${docCategoryLabel}:`, pdfErr);
                            }
                        } else {
                            // Image (JPG, PNG, email screenshot, etc.)
                            try {
                                await embedImageIntoPdfDoc(masterPdf, buffer);
                            } catch (imgErr) {
                                console.warn(`Could not embed attached image for ${docCategoryLabel}:`, imgErr);
                            }
                        }
                    } catch (fetchErr) {
                        console.warn(`Could not fetch attachment for ${joNumber}:`, fetchErr);
                    }
                };

                // Helper to render and compile an offscreen document
                const compileOffscreenDoc = async (docSpec: JobDocSpec) => {
                    if (cancelDossierRef.current) return;
                    setDossierProgress({
                        current: i + 1,
                        total: activeDossierJobOrders.length,
                        stepText: `Job Order ${i + 1} of ${activeDossierJobOrders.length} (#${joNumber}): Compiling ${docSpec.title}...`,
                        percent: basePercent,
                    });

                    setDossierActiveDocument({
                        jobOrder: jo,
                        type: docSpec.type,
                        items: docSpec.items || jo.items || [],
                        customInvoiceNumber: docSpec.customInvoiceNumber,
                        selectedBankAccounts: docSpec.selectedBankAccounts,
                        selectedTaxes: docSpec.selectedTaxes,
                        hidePrices: docSpec.hidePrices,
                        recipientType: docSpec.recipientType,
                        recipientName: docSpec.recipientName,
                        recipientAddress: docSpec.recipientAddress,
                        waybillRemark: docSpec.remark,
                        generatedDate: docSpec.generatedDate,
                        displayCurrency: docSpec.displayCurrency,
                        conversionRate: docSpec.conversionRate,
                        splitPercentage: docSpec.splitPercentage,
                        activePoNumber: docSpec.poNumber,
                        selectedPoSuffix: docSpec.poSuffix,
                    });

                    await new Promise(r => setTimeout(r, 120));

                    if (dossierPrintRef.current) {
                        try {
                            const voucherBuffer = await sliceHtmlToJsPdfBuffer(dossierPrintRef.current);
                            const voucherPdf = await PDFDocument.load(voucherBuffer);
                            const voucherPages = await masterPdf.copyPages(voucherPdf, voucherPdf.getPageIndices());
                            voucherPages.forEach(p => masterPdf.addPage(p));
                        } catch (err) {
                            console.warn(`Failed to render offscreen ${docSpec.title}:`, err);
                        }
                    }
                };

                // AUDIT SEQUENCE IN MASTER PDF DOSSIER:
                // 1. Customer Request Evidence (Mail / RFQ) COMES FIRST - evidence before quotation
                const customerReqDocs = ((jo as any).customerRequestDocuments && (jo as any).customerRequestDocuments.length > 0)
                    ? (jo as any).customerRequestDocuments
                    : (jo.requestDocuments || []);

                if (customerReqDocs.length > 0) {
                    setDossierProgress({
                        current: i + 1,
                        total: activeDossierJobOrders.length,
                        stepText: `Job Order ${i + 1} of ${activeDossierJobOrders.length} (#${joNumber}): Compiling Customer Request Evidence (Pre-Quote)...`,
                        percent: basePercent,
                    });
                    for (const reqDoc of customerReqDocs) {
                        if (cancelDossierRef.current) break;
                        await appendAttachedDocToMasterPdf(reqDoc, 'Customer Request Evidence');
                    }
                }

                if (cancelDossierRef.current) {
                    toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
                    return;
                }

                // 2. Generated Quotation (Quote) - comes immediately after customer request evidence
                const quoteDocs = docsToCompile.filter(d => d.type === 'Quote');
                for (const docSpec of quoteDocs) {
                    if (cancelDossierRef.current) break;
                    await compileOffscreenDoc(docSpec);
                }

                // 3. Proforma Invoice
                const proformaDocs = docsToCompile.filter(d => d.type === 'Proforma Invoice');
                for (const docSpec of proformaDocs) {
                    if (cancelDossierRef.current) break;
                    await compileOffscreenDoc(docSpec);
                }

                // 4. Client Purchase Order (PO) Attached Documents
                const clientPoDocs = jo.poDocuments || [];
                if (clientPoDocs.length > 0) {
                    setDossierProgress({
                        current: i + 1,
                        total: activeDossierJobOrders.length,
                        stepText: `Job Order ${i + 1} of ${activeDossierJobOrders.length} (#${joNumber}): Compiling Client PO Documents...`,
                        percent: Math.min(95, basePercent + 2),
                    });
                    for (const poDoc of clientPoDocs) {
                        if (cancelDossierRef.current) break;
                        await appendAttachedDocToMasterPdf(poDoc, 'Client Purchase Order');
                    }
                }

                // 5. Waybill(s) to Customer / Workshop
                const waybillDocs = docsToCompile.filter(d => d.type === 'Waybill');
                for (const docSpec of waybillDocs) {
                    if (cancelDossierRef.current) break;
                    await compileOffscreenDoc(docSpec);
                }

                // 6. Commercial Invoice(s)
                const invoiceDocs = docsToCompile.filter(d => d.type === 'Invoice');
                for (const docSpec of invoiceDocs) {
                    if (cancelDossierRef.current) break;
                    await compileOffscreenDoc(docSpec);
                }

                // 7. Any remaining other documents (e.g. Full Report)
                const otherDocs = docsToCompile.filter(d => !['Quote', 'Proforma Invoice', 'Waybill', 'Invoice'].includes(d.type));
                for (const docSpec of otherDocs) {
                    if (cancelDossierRef.current) break;
                    await compileOffscreenDoc(docSpec);
                }

                // 8. Return waybills
                const returnDocs: DocumentReference[] = [];
                (jo.items || []).forEach(it => {
                    if (it.returnDocumentPath) {
                        returnDocs.push({ path: it.returnDocumentPath, name: `Return Waybill - ${it.description || it.serialNumber}` } as DocumentReference);
                    }
                });
                for (const rDoc of returnDocs) {
                    if (cancelDossierRef.current) break;
                    await appendAttachedDocToMasterPdf(rDoc, 'Return Waybill');
                }
            }

            if (cancelDossierRef.current) {
                toast({ title: "Cancelled", description: "Master PDF generation was cancelled." });
                return;
            }

            // 3. Finalize and trigger download
            setDossierProgress({
                current: activeDossierJobOrders.length,
                total: activeDossierJobOrders.length,
                stepText: "Compressing and packaging report dossier...",
                percent: 98,
            });

            const mergedPdfBytes = await masterPdf.save({ useObjectStreams: true });
            const blob = new Blob([mergedPdfBytes], { type: 'application/pdf' });
            const nowFormatted = format(new Date(), "yyyy-MM-dd_HHmm");
            const fileName = `Job_Orders_Master_Audit_Dossier_${nowFormatted}.pdf`;
            const zipFileName = `Job_Orders_Master_Report_${nowFormatted}.zip`;

            // Generate CSV summary for the report
            const csvSummaryRows = activeDossierJobOrders.map((jo, idx) => {
                const fin = getJobOrderFinancials(jo);
                return {
                    "S/N": idx + 1,
                    "Job Order #": jo.jobOrderNumber || jo.id.slice(0, 7).toUpperCase(),
                    "Customer": (customers || []).find(c => c.id === jo.customerId)?.name || jo.customerName || "N/A",
                    "Date": jo.date ? (() => { try { return format(new Date(jo.date), "yyyy-MM-dd"); } catch { return ""; } })() : "",
                    "Type": jo.type || "Order",
                    "Status": jo.status || "Pending",
                    "Payment Status": jo.paymentStatus || "Unpaid",
                    "Net Total Cost": fin.net.toFixed(2),
                    "Total Paid": fin.paid.toFixed(2),
                    "Balance Due": fin.balance.toFixed(2),
                    "Currency": jo.currency || currency || "NGN",
                    "Created By": (users || []).find(u => u.id === (jo as any).createdBy)?.name || "N/A",
                    "Assigned Staff": ((jo as any).assignedToIds || (jo as any).assignedTo || []).map((id: string) => (users || []).find(u => u.id === id)?.name).filter(Boolean).join(", ") || "Unassigned",
                };
            });
            const csvSummaryText = Papa.unparse(csvSummaryRows);

            // Create compressed ZIP archive
            const zipBlob = await createReportZip({
                pdfBlob: blob,
                pdfFileName: fileName,
                csvContent: csvSummaryText,
                csvFileName: `Job_Orders_Summary_${nowFormatted}.csv`,
                additionalFiles: [
                    {
                        name: "README.txt",
                        content: `Job Orders Master Audit Report Dossier\nGenerated: ${new Date().toLocaleString()}\nTotal Records: ${activeDossierJobOrders.length}\nCompressed PDF File: ${fileName} (${formatBytes(blob.size)})\n`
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
                    current: activeDossierJobOrders.length,
                    total: activeDossierJobOrders.length,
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
                current: activeDossierJobOrders.length,
                total: activeDossierJobOrders.length,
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
            setDossierActiveDocument(null);
        }
    };
    
    const handleOpenTaskDialog = (job: JobOrder) => {
        if (!canManageTasks) {
            toast({
                title: "Permission Denied",
                description: "Your role does not have permission to manage or create tasks.",
                variant: "destructive",
            });
            return;
        }
        if (job.status !== 'In Progress') {
            toast({ title: "Action Not Allowed", description: "Tasks can only be added to jobs that are in progress.", variant: 'destructive'});
            return;
        }
        setSelectedJobForTask(job);
        setEditingTask({ ...EMPTY_TASK, jobOrderId: job.id });
        setDueTime("17:00");
        setIsTaskDialogOpen(true);
    };

    const handleSaveTask = async () => {
        if (!editingTask || !loggedInUser?.businessId || !editingTask.jobOrderId || !editingTask.description || !editingTask.assignedToIds || editingTask.assignedToIds.length === 0 || !editingTask.dueDate) {
            toast({ title: "Missing Information", description: "Please fill out all required task fields.", variant: "destructive" });
            return;
        }

        const [hours, minutes] = dueTime.split(':').map(Number);
        const datePart = new Date(editingTask.dueDate);
        const finalDueDate = new Date(datePart.getFullYear(), datePart.getMonth(), datePart.getDate(), hours, minutes);

        const taskData: Omit<Task, 'id' | 'businessId'> = {
            jobOrderId: editingTask.jobOrderId,
            description: editingTask.description,
            assignedToIds: editingTask.assignedToIds,
            createdBy: loggedInUser.id,
            dueDate: finalDueDate.toISOString(),
            status: 'Pending',
            createdAt: new Date().toISOString(),
        };

        try {
            await addTask(taskData);
            toast({ title: "Task Created" });
            setIsTaskDialogOpen(false);
            setEditingTask(null);
            setSelectedJobForTask(null);
        } catch (error: any) {
              console.error("Application error:", error);
            toast({ title: "Error Saving Task", description: error.message, variant: "destructive" });
        }
    };

    const selectedBankAccounts = useMemo(() => {
        if (!businessProfile?.bankAccounts) return [];
        return businessProfile.bankAccounts.filter(acc => selectedBankIds.has(acc.id));
    }, [businessProfile?.bankAccounts, selectedBankIds]);

    const selectedTaxesList = useMemo(() => {
        if (documentToPrint?.type === 'Waybill' || documentToPrint?.type === 'Quote' || documentToPrint?.type === 'List') {
            return [];
        }
        return availablePrintTaxes.filter(tax => selectedTaxIds.has(tax.id));
    }, [availablePrintTaxes, selectedTaxIds, documentToPrint?.type]);

    const handleTogglePrintTax = async (taxId: string, checked: boolean) => {
        const newSet = new Set(selectedTaxIds);
        if (checked) newSet.add(taxId);
        else newSet.delete(taxId);
        setSelectedTaxIds(newSet);

        // If editing live Invoice / Full Report (not viewing an old historical snapshot),
        // keep the Job Order's VAT in sync with the Settings tax selection in Print Preview.
        if (
            documentToPrint &&
            (documentToPrint.type === 'Invoice' || documentToPrint.type === 'Full Report') &&
            !activeHistoryRecord
        ) {
            const latestJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
            const activeTaxes = availablePrintTaxes.filter(t => newSet.has(t.id));
            const addedTaxRate = activeTaxes
                .filter(t => t.type === 'Added')
                .reduce((acc, t) => acc + (t.rate || 0), 0);
            const gross = calculateJobSubtotal(latestJob);
            const disc = latestJob.discountPercentage && latestJob.discountPercentage > 0
                ? Math.round(((gross * latestJob.discountPercentage) / 100) * 100) / 100
                : (latestJob.discount || 0);
            const netAfterDisc = Math.max(0, gross - disc);
            const vatUpdate: Record<string, any> = {};
            if (addedTaxRate > 0) {
                const syncedVat = Math.round(((netAfterDisc * addedTaxRate) / 100) * 100) / 100;
                vatUpdate.vatPercentage = addedTaxRate;
                vatUpdate.vat = syncedVat;
                vatUpdate.finalCost = Math.round((netAfterDisc + syncedVat) * 100) / 100;
            } else {
                vatUpdate.vatPercentage = null;
                vatUpdate.vat = null;
                vatUpdate.finalCost = Math.round(netAfterDisc * 100) / 100;
            }
            const updatedJob: JobOrder = { ...latestJob, ...vatUpdate };
            setSelectedJobOrder(updatedJob);
            setJobOrders(prev => prev.map(j => j.id === latestJob.id ? updatedJob : j));
            setDocumentToPrint(prev => prev ? { ...prev, jobOrder: updatedJob } : null);
            try {
                await updateDoc(doc(db, 'job_orders', latestJob.id), vatUpdate);
            } catch (err) {
                console.error('Error syncing VAT from Print Preview:', err);
            }
        }
    };


    const listPaneContent = (
        <div className="flex h-full flex-col">
            <CardHeader className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <span>Job Orders</span>
                            {jobOrdersNotificationCount > 0 && (
                                <Badge variant="secondary" className="text-xs font-semibold bg-blue-100 text-blue-800">
                                    {jobOrdersNotificationCount} Active
                                </Badge>
                            )}
                        </CardTitle>
                        <CardDescription className="text-xs truncate">All jobs for your company.</CardDescription>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {isAdmin && selectedJobOrderIds.size >= 2 && (
                            <Button
                                onClick={handleOpenMergeDialog}
                                size="sm"
                                className="h-8 px-2 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-sm animate-in fade-in"
                                title={`Merge Selected (${selectedJobOrderIds.size})`}
                            >
                                <GitMerge className="h-3.5 w-3.5" /> <span className="hidden sm:inline ml-1">Merge ({selectedJobOrderIds.size})</span>
                            </Button>
                        )}
                        {canBulkDelete && selectedJobOrderIds.size > 0 && (
                            <Button onClick={handleBulkDelete} variant="destructive" size="sm" className="h-8 px-2 text-xs" title={`Delete (${selectedJobOrderIds.size})`}>
                                <Trash2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline ml-1">Delete ({selectedJobOrderIds.size})</span>
                            </Button>
                        )}
                        <Button size="sm" onClick={() => handleOpenJobOrderDialog(null)} className="h-8 px-2.5 text-xs shrink-0" disabled={!canManageJobOrders} title={!canManageJobOrders ? "Permission required: Create & Manage Job Orders" : "New Job"}>
                            <PlusCircle className="h-3.5 w-3.5" /> <span className="hidden sm:inline ml-1.5">New Job</span>
                        </Button>
                    </div>
                </div>
                {(canViewFinancials || canManageJobOrders) && (
                    <div className="flex flex-row gap-2 w-full pt-1">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    disabled={isGeneratingReport || isGeneratingDossier}
                                    title="Generate CSV / Excel Reports"
                                    className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex-1 h-8 text-xs font-medium justify-center px-2"
                                >
                                    <FileSpreadsheet className={`h-3.5 w-3.5 text-emerald-600 shrink-0 ${isGeneratingReport ? 'animate-spin' : ''}`} />
                                    <span className="hidden sm:inline truncate ml-1.5">
                                        {isGeneratingReport 
                                            ? 'Generating...' 
                                            : selectedJobOrderIds.size > 0 
                                            ? `Generate CSV (${selectedJobOrderIds.size})` 
                                            : 'Generate CSV'}
                                    </span>
                                    <ChevronDown className="ml-1 h-3 w-3 opacity-70 hidden sm:inline" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-64">
                                <DropdownMenuItem onClick={handleGenerateWorkshopRegisterCsv} className="gap-2 cursor-pointer bg-slate-50 dark:bg-slate-900/40">
                                    <ClipboardList className="h-4 w-4 text-emerald-600 shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="font-semibold text-xs text-foreground">Workshop Items Register (CSV)</span>
                                        <span className="text-[10px] text-muted-foreground">Jobs, items & quantities without prices</span>
                                    </div>
                                </DropdownMenuItem>
                                {canViewFinancials && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={handleGenerateJobOrderReport} className="gap-2 cursor-pointer">
                                            <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-xs">Full Job Orders Audit Report (CSV)</span>
                                                <span className="text-[10px] text-muted-foreground">Financials, amounts, documents & status</span>
                                            </div>
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    disabled={isGeneratingDossier || isGeneratingReport}
                                    title="Compile Reports, Printable Documents & Workshop Registers (PDF / ZIP)"
                                    className="border-red-600 text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 flex-1 h-8 text-xs font-medium justify-center px-2"
                                >
                                    <FileDown className={`h-3.5 w-3.5 text-red-600 shrink-0 ${isGeneratingDossier ? 'animate-pulse' : ''}`} />
                                    <span className="hidden sm:inline truncate ml-1.5">
                                        {isGeneratingDossier 
                                            ? 'Compiling...' 
                                            : selectedJobOrderIds.size > 0 
                                            ? `Generate Report (${selectedJobOrderIds.size})` 
                                            : 'Generate PDF / ZIP'}
                                    </span>
                                    <ChevronDown className="ml-1 h-3 w-3 opacity-70 hidden sm:inline" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuItem onClick={handleGenerateWorkshopRegisterPdf} className="gap-2 cursor-pointer bg-slate-50 dark:bg-slate-900/40">
                                    <ClipboardList className="h-4 w-4 text-primary shrink-0" />
                                    <div className="flex flex-col">
                                        <span className="font-semibold text-xs text-foreground">Workshop Delivery Register (PDF)</span>
                                        <span className="text-[10px] text-muted-foreground">Jobs, items & qty without prices (Manifest)</span>
                                    </div>
                                </DropdownMenuItem>
                                {canViewFinancials && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('zip')} className="gap-2 cursor-pointer">
                                            <FileArchive className="h-4 w-4 text-amber-600 shrink-0" />
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-xs">Download Compressed ZIP (.zip)</span>
                                                <span className="text-[10px] text-muted-foreground">Fastest & smallest download (PDF + CSV)</span>
                                            </div>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('pdf')} className="gap-2 cursor-pointer">
                                            <FileDown className="h-4 w-4 text-red-600 shrink-0" />
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-xs">Download Compressed PDF (.pdf)</span>
                                                <span className="text-[10px] text-muted-foreground">Direct instant browser download</span>
                                            </div>
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleGenerateMasterPdfDossier('cloud')} className="gap-2 cursor-pointer">
                                            <UploadCloud className="h-4 w-4 text-blue-600 shrink-0" />
                                            <div className="flex flex-col">
                                                <span className="font-semibold text-xs">Save to Cloud & Open Viewer</span>
                                                <span className="text-[10px] text-muted-foreground">Uploads copy to cloud storage</span>
                                            </div>
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                )}
            </CardHeader>
                        <div className="px-4 pb-3 space-y-3">
                            <div className="flex items-center gap-1.5 w-full">
                                <Popover>
                                    <PopoverTrigger asChild>
                                    <Button
                                        id="date"
                                        variant={"outline"}
                                        className={cn(
                                            "flex-1 justify-start text-left font-normal truncate",
                                            !date && "text-muted-foreground",
                                            isDatePinned && "border-amber-500/60 bg-amber-50/50 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200 font-medium"
                                        )}
                                    >
                                        <CalendarIcon className={cn("mr-2 h-4 w-4 shrink-0", isDatePinned && "text-amber-600")} />
                                        <span className="truncate">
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
                                        </span>
                                    </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                    <div className="p-2 border-b flex items-center justify-between bg-muted/30">
                                        <span className="text-xs font-medium text-muted-foreground">Filter by Date</span>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={isDatePinned ? "default" : "outline"}
                                            className={cn(
                                                "h-7 text-xs gap-1.5",
                                                isDatePinned && "bg-amber-600 hover:bg-amber-700 text-white"
                                            )}
                                            onClick={togglePinDateRange}
                                        >
                                            {isDatePinned ? (
                                                <>
                                                    <Pin className="h-3.5 w-3.5 fill-current rotate-45" />
                                                    <span>Pinned (Locked)</span>
                                                </>
                                            ) : (
                                                <>
                                                    <PinOff className="h-3.5 w-3.5" />
                                                    <span>Pin Date</span>
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                    <Calendar
                                        initialFocus
                                        mode="range"
                                        defaultMonth={date?.from}
                                        selected={date}
                                        onSelect={handleDateSelect}
                                        numberOfMonths={2}
                                    />
                                    </PopoverContent>
                                </Popover>
                                <Button
                                    type="button"
                                    variant={isDatePinned ? "default" : "outline"}
                                    size="icon"
                                    className={cn(
                                        "h-9 w-9 shrink-0 transition-colors",
                                        isDatePinned
                                            ? "bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                    onClick={togglePinDateRange}
                                    title={
                                        isDatePinned
                                            ? "Date range is locked/pinned. Stays on refresh. Click to unlock & return to current month."
                                            : "Pin this date range so it does not reset on page refresh"
                                    }
                                >
                                    {isDatePinned ? (
                                        <Pin className="h-4 w-4 fill-current rotate-45" />
                                    ) : (
                                        <PinOff className="h-4 w-4" />
                                    )}
                                </Button>
                            </div>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search by Job # or Customer..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9"
                                />
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground pt-0.5 px-1">
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="select-all-jobs"
                                        checked={sortedJobOrders.length > 0 && sortedJobOrders.every(j => selectedJobOrderIds.has(j.id))}
                                        onCheckedChange={(checked) => {
                                            if (checked) {
                                                setSelectedJobOrderIds(new Set(sortedJobOrders.map(j => j.id)));
                                            } else {
                                                setSelectedJobOrderIds(new Set());
                                            }
                                        }}
                                        aria-label="Select all filtered job orders"
                                    />
                                    <label htmlFor="select-all-jobs" className="cursor-pointer select-none font-medium text-slate-700 dark:text-slate-300">
                                        Select All ({sortedJobOrders.length})
                                    </label>
                                </div>
                                {selectedJobOrderIds.size > 0 && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setSelectedJobOrderIds(new Set())}
                                        className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground"
                                    >
                                        Clear ({selectedJobOrderIds.size})
                                    </Button>
                                )}
                            </div>
                        </div>
                        <CardContent className="flex-1 overflow-auto p-0">
                            <ScrollArea className="h-full">
                                <div className="divide-y">
                                    {sortedJobOrders.map(job => (
                                        <div key={job.id} className={`flex items-center gap-2 p-2 pr-4 hover:bg-accent/50 ${selectedJobOrder?.id === job.id ? 'bg-accent/80' : ''}`}>
                                            <Checkbox
                                                checked={selectedJobOrderIds.has(job.id)}
                                                onCheckedChange={(checked) => handleJobSelectionChange(job.id, !!checked)}
                                                onClick={(e) => e.stopPropagation()}
                                                aria-label={`Select job order ${job.jobOrderNumber}`}
                                                className="ml-2"
                                            />
                                            <JobOrderHoverInsight jobOrder={job} side="right" align="start">
                                                <div 
                                                    role="button" 
                                                    tabIndex={0} 
                                                    onClick={() => handleSelectJobOrder(job)} 
                                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectJobOrder(job); } }}
                                                    className="flex-1 text-left p-2 rounded-md cursor-pointer select-none"
                                                >
                                                    <div className="flex justify-between items-start">
                                                        <div className="font-semibold truncate">{job.customerName}</div>
                                                        <div className="text-xs text-muted-foreground whitespace-nowrap">{format(new Date(job.date), 'MMM d, yyyy')}</div>
                                                    </div>
                                                    <div className="flex justify-between items-center mt-1 gap-2">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <div className="text-sm text-muted-foreground truncate">#{job.jobOrderNumber}</div>
                                                            {renderFilingStatus(job)}
                                                        </div>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            {job.isMerged && (
                                                                <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] px-1 py-0">
                                                                    Merged
                                                                </Badge>
                                                            )}
                                                            {job.status === 'Not Started' && (() => {
                                                                const cd = getJobWorkshopCountdown(job, currentTime);
                                                                return (
                                                                    <Badge 
                                                                        variant="outline" 
                                                                        className={`text-[10px] px-1.5 py-0 flex items-center gap-1 font-semibold ${cd.badgeClass}`}
                                                                        title="5-day countdown: If this job is not moved to the Workshop within 5 days, it will automatically self-delete to the Deleted Log."
                                                                    >
                                                                        <Clock className="h-2.5 w-2.5 shrink-0" />
                                                                        <span>{cd.formatted.replace(' to Workshop', '')}</span>
                                                                    </Badge>
                                                                );
                                                            })()}
                                                            <JobTypeBadge type={job.type || 'Order'} />
                                                            <PaymentStatusBadge status={job.paymentStatus} />
                                                            <JobStatusBadge job={job} />
                                                        </div>
                                                    </div>
                                                </div>
                                            </JobOrderHoverInsight>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </div>
    );

    const detailPaneContent = (
        <div className="h-full overflow-y-auto">
            {selectedJobOrder ? (
                <Card className="h-full flex flex-col rounded-none border-0 md:border-l">
                    <CardHeader className="p-4 sm:p-6">
                        {isMobile && (
                            <div className="mb-2">
                                <Button 
                                    variant="ghost" 
                                    size="sm" 
                                    onClick={() => setSelectedJobOrder(null)} 
                                    className="h-8 px-2 text-xs flex items-center gap-1.5 text-muted-foreground hover:text-foreground -ml-2"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    <span>Back to Job Orders List</span>
                                </Button>
                            </div>
                        )}
                        <div className="flex justify-between items-start">
                            <div>
                                <CardTitle className="text-xl sm:text-2xl">{selectedJobOrder.type === 'Rental' ? 'Rental Order' : 'Non-Rental Order'} #{selectedJobOrder.jobOrderNumber}</CardTitle>
                                <CardDescription>
                                    For {selectedJobOrder.customerName}
                                    {selectedJobOrder.contactPerson ? <span className="font-medium text-foreground"> • Contact: {selectedJobOrder.contactPerson}</span> : null}
                                    {selectedJobOrder.poNumber ? <span className="font-semibold text-primary"> • PO #: {selectedJobOrder.poNumber}</span> : null}
                                    {` on ${format(new Date(selectedJobOrder.date), 'MMMM dd, yyyy')}`}
                                </CardDescription>
                                {selectedJobOrder.deadline && <CardDescription>Deadline: {format(new Date(selectedJobOrder.deadline), 'MMMM dd, yyyy')} ({formatDistanceToNow(new Date(selectedJobOrder.deadline), { addSuffix: true })})</CardDescription>}
                                {selectedJobOrder.type === 'Rental' && (
                                    <CardDescription className="text-primary font-medium flex items-center gap-1.5 mt-0.5">
                                        <CalendarIcon className="h-3.5 w-3.5" />
                                        {selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0 && selectedJobOrder.rentalEndDate ? (
                                            `Rental Period: ${format(new Date(selectedJobOrder.rentalStartDate || selectedJobOrder.date), 'MMM dd, yyyy')} – ${format(new Date(selectedJobOrder.rentalEndDate), 'MMM dd, yyyy')} (${selectedJobOrder.rentalDays} ${selectedJobOrder.rentalDays === 1 ? 'day' : 'days'})`
                                        ) : selectedJobOrder.rentalStartDate ? (
                                            `Rental Period: From ${format(new Date(selectedJobOrder.rentalStartDate), 'MMM dd, yyyy')} (Open-ended / Blank Days)`
                                        ) : (
                                            `Rental Period: Open-ended (Return date unknown)`
                                        )}
                                    </CardDescription>
                                )}
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <JobOrderHoverInsight jobOrder={selectedJobOrder} side="bottom" align="end">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 px-2 text-xs font-semibold gap-1.5 bg-background shadow-2xs hover:bg-muted border-primary/40 text-primary hover:text-primary cursor-pointer"
                                        title="Hover to inspect fulfillment checklist, missing PO, waybill & invoice status"
                                    >
                                        <FileCheck className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">Fulfillment Guide</span>
                                    </Button>
                                </JobOrderHoverInsight>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setIsFulfillmentCompanionOpen(true)}
                                    className="h-7 px-2.5 text-xs font-bold gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white border-0 shadow-2xs hover:shadow-sm transition-all cursor-pointer"
                                    title="Open step-by-step Fulfillment Companion for this job order"
                                >
                                    <Sparkles className="h-3.5 w-3.5 text-amber-300 animate-pulse" />
                                    <span className="hidden sm:inline">Fulfillment Companion</span>
                                    <span className="sm:hidden">Companion</span>
                                </Button>
                                {renderFilingStatus(selectedJobOrder)}
                                {selectedJobOrder.isMerged && (
                                    <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs">
                                        Merged ({selectedJobOrder.mergedFromJobOrders?.length || 2} jobs)
                                    </Badge>
                                )}
                                {isAdmin && selectedJobOrder.isMerged && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleUnmergeJobOrder(selectedJobOrder)}
                                        className="text-amber-700 border-amber-300 hover:bg-amber-50 h-7 px-2 text-xs font-medium"
                                        title="Restore original separate job orders"
                                    >
                                        <Undo2 className="h-3.5 w-3.5" /> <span className="hidden sm:inline ml-1">Unmerge</span>
                                    </Button>
                                )}
                                 <JobStatusBadge job={selectedJobOrder} />
                                <PaymentStatusBadge status={selectedJobOrder.paymentStatus} />
                                {(selectedJobOrder.authorizedSignatory || selectedJobOrder.approvedById) && (
                                    <Badge variant="outline" className="text-xs font-medium bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 gap-1" title="Authorized By">
                                        <UserCheck className="h-3 w-3 text-emerald-600" />
                                        <span>Authorized: {selectedJobOrder.authorizedSignatory || users.find(u => u.id === selectedJobOrder.approvedById)?.name || 'Admin'}</span>
                                    </Badge>
                                )}
                                {selectedJobOrder.status === 'Not Started' && (
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'move_to_review' })}
                                        className="h-7 px-2.5 text-xs font-medium bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100 dark:bg-sky-950/40 dark:text-sky-300 gap-1.5"
                                        title="Assign this Job Order to any staff member for review"
                                    >
                                        <Send className="h-3.5 w-3.5 text-sky-600" />
                                        <span>Move for Review</span>
                                    </Button>
                                )}
                                {selectedJobOrder.status === 'Not Started' && (() => {
                                    const isJobInReviewNow =
                                        selectedJobOrder.workflowStage === 'review' ||
                                        selectedJobOrder.workflowStage === 'pending_approval' ||
                                        (Array.isArray(selectedJobOrder.assignedToIds) && selectedJobOrder.assignedToIds.length > 0);
                                    return (
                                        <Button
                                            size="sm"
                                            onClick={() => setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'authorize_to_workshop' })}
                                            className="h-7 px-2.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                                            title={isJobInReviewNow ? "Select Authorizer & approve into Workshop" : `Select Authorizer & move to ${workshopSettings?.pageTitle || 'WorkFlow'}`}
                                        >
                                            <CheckCircle className="h-3.5 w-3.5" />
                                            <span>{isJobInReviewNow ? "Approve → Workshop" : `Move to ${workshopSettings?.pageTitle || 'Workshop'}`}</span>
                                        </Button>
                                    );
                                })()}
                                <Badge variant="outline" className="font-mono text-xs font-semibold">{selectedJobCurrency}</Badge>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon"><MoreHorizontal /></Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent>
                                                    <DropdownMenuItem onSelect={() => handleOpenJobOrderDialog(selectedJobOrder)}>
                                                        <Edit className="mr-2 h-4 w-4" /> Edit Details
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onSelect={() => setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'move_to_review' })}
                                                        disabled={selectedJobOrder.status !== 'Not Started'}
                                                    >
                                                        <Send className="mr-2 h-4 w-4 text-sky-600" /> Assign / Move for Review
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'authorize_to_workshop' })} disabled={selectedJobOrder.status !== 'Not Started'}>
                                                        <Wrench className="mr-2 h-4 w-4" /> Move to {workshopSettings?.pageTitle || 'WorkFlow'}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenTaskDialog(selectedJobOrder)} disabled={selectedJobOrder.status !== 'In Progress'}>
                                                        <ListChecks className="mr-2 h-4 w-4" /> Create Task
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem 
                                                        onSelect={() => handleOpenCallbackDialog(selectedJobOrder)} 
                                                        disabled={selectedJobOrder.status !== 'Completed' && selectedJobOrder.status !== 'Billed' && selectedJobOrder.status !== 'Rented Out' && (!selectedJobOrder.movements || selectedJobOrder.movements.length === 0)}
                                                    >
                                                        <Repeat className="mr-2 h-4 w-4" /> Call Back Job
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => {setJobForUpload(selectedJobOrder); setIsUploadDialogOpen(true);}}>
                                                        <UploadCloud className="mr-2 h-4 w-4" /> Upload Document
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={navigateToJobOrderFolder}>
                                                        <FolderOpen className="mr-2 h-4 w-4" /> View Files
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('List')}>
                                                        <ListChecks className="mr-2 h-4 w-4 text-cyan-600" /> Generate List
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Quote')}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Quote
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Proforma Invoice')}>
                                                        <FileCheck className="mr-2 h-4 w-4 text-sky-600" /> Generate Proforma Invoice
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Invoice')} disabled={!canGenerateInvoice(selectedJobOrder)}>
                                                        <Printer className="mr-2 h-4 w-4" /> Generate Invoice
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenWaybillDialog(selectedJobOrder)}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Waybill
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => handleOpenPrintDialog('Full Report')}>
                                                        <FileText className="mr-2 h-4 w-4" /> Generate Full Report
                                                    </DropdownMenuItem>
                                                    {isAdmin && selectedJobOrder.isMerged && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                className="text-amber-600 focus:text-amber-600 font-medium"
                                                                onSelect={() => handleUnmergeJobOrder(selectedJobOrder)}
                                                            >
                                                                <Undo2 className="mr-2 h-4 w-4" /> Unmerge Job Order
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem className="text-destructive" onSelect={() => setJobOrderToDelete(selectedJobOrder)}>
                                                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4 py-4 px-2">
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant="default" className="rounded-full h-8 w-8 p-0 flex items-center justify-center">1</Badge>
                                            <span className="text-[10px] font-semibold uppercase">Order Created</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={
                                                selectedJobOrder.status === 'In Progress' ||
                                                Boolean(selectedJobOrder.movements && selectedJobOrder.movements.length > 0) ||
                                                ['Completed', 'Billed', 'Rented Out'].includes(selectedJobOrder.status) ||
                                                Boolean(selectedJobOrder.generatedHistory && selectedJobOrder.generatedHistory.some(h => h.type === 'Waybill'))
                                                    ? 'default'
                                                    : 'outline'
                                            } className="rounded-full h-8 w-8 p-0 flex items-center justify-center">2</Badge>
                                            <span className="text-[10px] font-semibold uppercase">Workflow</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={selectedJobOrder.movements && selectedJobOrder.movements.length > 0 ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">3</Badge>
                                            <span className="text-[10px] font-semibold uppercase">Move / Waybill</span>
                                        </div>
                                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={['Completed', 'Billed', 'Rented Out'].includes(selectedJobOrder.status) ? 'default' : 'outline'} className="rounded-full h-8 w-8 p-0 flex items-center justify-center">4</Badge>
                                            <span className="text-[10px] font-semibold uppercase">Completed</span>
                                        </div>
                                    </div>
                                    {selectedJobOrder.status === 'Not Started' && (() => {
                                        const cd = getJobWorkshopCountdown(selectedJobOrder, currentTime);
                                        if (cd.isExpired) {
                                            return (
                                                <div className="mt-2 mb-2 p-3.5 rounded-xl border-2 border-rose-400 bg-rose-50/95 dark:bg-rose-950/50 shadow-md animate-in fade-in space-y-2.5">
                                                    <div className="flex items-start gap-3">
                                                        <Clock className="h-5 w-5 text-rose-600 shrink-0 mt-0.5 animate-pulse" />
                                                        <div className="space-y-1">
                                                            <p className="text-xs font-bold text-rose-900 dark:text-rose-100 flex items-center gap-1.5">
                                                                <span>⚠️ 5-Day Workshop Move Deadline Expired (Confirmation Required)</span>
                                                            </p>
                                                            <p className="text-xs text-rose-800/90 dark:text-rose-300">
                                                                This Job Order was created over 5 days ago and has not been moved to the Workshop. It has <strong>not</strong> been automatically deleted. You must choose whether to <strong>Restore</strong> (reset the 5-day timer) or <strong>Allow Delete</strong> to proceed.
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-rose-200 dark:border-rose-800 flex-wrap">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={isConfirmingExpiry}
                                                            onClick={() => handleAllowDeleteExpiredJob(selectedJobOrder as JobOrder)}
                                                            className="h-8 text-xs border-rose-300 text-rose-700 hover:bg-rose-100 hover:text-rose-900"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                                                            Allow Delete (Move to Deleted Log)
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            disabled={isConfirmingExpiry}
                                                            onClick={() => handleRestoreExpiredJob(selectedJobOrder as JobOrder)}
                                                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5 mr-1" />
                                                            Restore &amp; Reset 5-Day Timer
                                                        </Button>
                                                    </div>
                                                </div>
                                            );
                                        }
                                        return (
                                            <div className={`mt-2 mb-1 p-3 rounded-xl border flex items-center justify-between gap-3 flex-wrap ${
                                                cd.isUrgent
                                                    ? 'bg-rose-50/90 border-rose-300 dark:bg-rose-950/40 dark:border-rose-800'
                                                    : 'bg-amber-50/90 border-amber-300 dark:bg-amber-950/40 dark:border-amber-800'
                                            }`}>
                                                <div className="flex items-start gap-2.5">
                                                    <Clock className={`h-5 w-5 mt-0.5 shrink-0 ${cd.isUrgent ? 'text-rose-600 animate-pulse' : 'text-amber-600'}`} />
                                                    <div>
                                                        <p className={`text-xs font-bold ${cd.isUrgent ? 'text-rose-900 dark:text-rose-200' : 'text-amber-900 dark:text-amber-200'}`}>
                                                            5-Day Workshop Move Countdown: <span className="font-extrabold underline">{cd.formatted}</span>
                                                        </p>
                                                        <p className="text-[11px] text-muted-foreground mt-0.5">
                                                            This job must be moved to the Workshop within 5 days of creation.
                                                        </p>
                                                    </div>
                                                </div>
                                                <Button
                                                    size="sm"
                                                    onClick={() => setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'authorize_to_workshop' })}
                                                    className={`h-8 px-3.5 text-xs font-semibold shadow-xs ${
                                                        cd.isUrgent 
                                                            ? 'bg-rose-600 hover:bg-rose-700 text-white' 
                                                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                    }`}
                                                >
                                                    <Wrench className="mr-1.5 h-3.5 w-3.5" />
                                                    Move to {workshopSettings?.pageTitle || 'WorkFlow'} Now
                                                </Button>
                                            </div>
                                        );
                                    })()}
                                </CardHeader>
                                <CardContent className="flex-1 overflow-auto">
                                    <h3 className="text-lg font-semibold mb-4">Items</h3>
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="w-16 hidden sm:table-cell">S/N</TableHead>
                                                {selectedJobHasPartNumber && <TableHead className="w-28 hidden sm:table-cell">Part #</TableHead>}
                                                <TableHead>Equipment Description</TableHead>
                                                <TableHead className="text-center w-20">Qty</TableHead>
                                                {selectedJobOrder.type === 'Rental' && <TableHead className="text-center w-20 hidden md:table-cell">Days</TableHead>}
                                                <TableHead className="w-48 hidden md:table-cell">Remark</TableHead>
                                                {canViewFinancials && <TableHead className="text-right w-32 hidden sm:table-cell">{selectedJobOrder.type === 'Rental' ? 'Rate / Day' : 'Unit Price'}</TableHead>}
                                                {canViewFinancials && <TableHead className="text-right w-32">Total</TableHead>}
                                                {selectedJobOrder.type === 'Rental' && <TableHead className="text-right w-32">Actions</TableHead>}
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {selectedJobOrder.items.length > 0 ? selectedJobOrder.items.map(item => (
                                                <TableRow key={item.id}>
                                                    <TableCell className="hidden sm:table-cell">{item.serialNumber}</TableCell>
                                                    {selectedJobHasPartNumber && <TableCell className="hidden sm:table-cell font-mono text-xs text-muted-foreground">{item.partNumber || '—'}</TableCell>}
                                                    <TableCell className="font-medium">
                                                        <div>{item.description}</div>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                            {/* Item Workshop Completion Badge */}
                                                            {(() => {
                                                                const totalQty = item.quantity || 1;
                                                                const completedQty = getEffectiveItemCompletedQty(selectedJobOrder, item);
                                                                const pendingQty = Math.max(0, totalQty - completedQty);
                                                                if (completedQty >= totalQty) {
                                                                    return (
                                                                        <Badge variant="default" className="bg-green-600 hover:bg-green-700 text-white font-medium text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <CheckCircle className="h-3 w-3" />
                                                                            <span>Completed{totalQty > 1 ? ` (${totalQty}/${totalQty})` : ''}</span>
                                                                        </Badge>
                                                                    );
                                                                } else if (completedQty > 0) {
                                                                    return (
                                                                        <Badge variant="outline" className="border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <Clock className="h-3 w-3" />
                                                                            <span>{completedQty} Completed • {pendingQty} Pending</span>
                                                                        </Badge>
                                                                    );
                                                                } else {
                                                                    return (
                                                                        <Badge variant="outline" className="border-slate-300 text-slate-600 bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:bg-slate-900/40 font-normal text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <Clock className="h-3 w-3" />
                                                                            <span>{totalQty} Pending</span>
                                                                        </Badge>
                                                                    );
                                                                }
                                                            })()}

                                                            {/* Item Waybill Delivery Badge */}
                                                            {(() => {
                                                                const totalQty = item.quantity || 1;
                                                                const deliveredQty = getEffectiveItemCustomerDeliveredQty(selectedJobOrder, item);
                                                                const pendingDeliveryQty = Math.max(0, totalQty - deliveredQty);
                                                                if (deliveredQty >= totalQty) {
                                                                    return (
                                                                        <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <Truck className="h-3 w-3" />
                                                                            <span>Delivered{totalQty > 1 ? ` (${totalQty}/${totalQty})` : ''}</span>
                                                                        </Badge>
                                                                    );
                                                                } else if (deliveredQty > 0) {
                                                                    return (
                                                                        <Badge variant="outline" className="border-sky-500 text-sky-700 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300 font-medium text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <Truck className="h-3 w-3" />
                                                                            <span>{deliveredQty} Delivered • {pendingDeliveryQty} Pending</span>
                                                                        </Badge>
                                                                    );
                                                                } else {
                                                                    return (
                                                                        <Badge variant="outline" className="border-slate-200 text-slate-500 bg-slate-50/60 dark:border-slate-800 dark:text-slate-400 dark:bg-slate-950/40 font-normal text-[11px] px-2 py-0.5 flex items-center gap-1">
                                                                            <Truck className="h-3 w-3" />
                                                                            <span>{totalQty} Undelivered</span>
                                                                        </Badge>
                                                                    );
                                                                }
                                                            })()}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-center">{item.quantity}</TableCell>
                                                    {selectedJobOrder.type === 'Rental' && (
                                                        <TableCell className="text-center font-medium hidden md:table-cell">
                                                            {(item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0) ? selectedJobOrder.rentalDays : '—')}
                                                        </TableCell>
                                                    )}
                                                    <TableCell className="hidden md:table-cell">
                                                        <Textarea
                                                            value={getEffectiveItemRemark(selectedJobOrder, item)}
                                                            onChange={(e) => handleRemarkChange(item.id, e.target.value)}
                                                            className="w-full min-h-[40px] text-xs"
                                                        />
                                                    </TableCell>
                                                    {canViewFinancials && <TableCell className="text-right font-mono hidden sm:table-cell">{selectedJobSymbol}{(item.price || 0).toFixed(2)}</TableCell>}
                                                    {canViewFinancials && (
                                                        <TableCell className="text-right font-mono">
                                                            {selectedJobSymbol}{((item.price || 0) * item.quantity * (selectedJobOrder.type === 'Rental' ? ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0) ? selectedJobOrder.rentalDays : 1)) : 1)).toFixed(2)}
                                                        </TableCell>
                                                    )}
                                                    {selectedJobOrder.type === 'Rental' && (
                                                        <TableCell className="text-right">
                                                            {item.returned ? (
                                                                <div className="flex flex-col items-end gap-0.5">
                                                                    <Badge variant="outline" className="border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300 font-semibold gap-1 text-[11px]">
                                                                        <CheckCircle2 className="h-3 w-3 text-teal-600" />
                                                                        Returned
                                                                    </Badge>
                                                                    {item.returnCondition && (
                                                                        <span className="text-[10px] text-muted-foreground font-medium truncate max-w-[140px]" title={item.returnCondition}>
                                                                            {item.returnCondition.split(' ')[0]}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ) : item.returnPendingInspection ? (
                                                                <div className="flex flex-col items-end gap-1">
                                                                    <Badge variant="outline" className="border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 font-medium gap-1 text-[10px] animate-pulse">
                                                                        <Clock className="h-3 w-3" />
                                                                        In Workshop Inspection
                                                                    </Badge>
                                                                    <Button size="sm" variant="outline" className="h-6 text-[10px] px-2 border-purple-300 text-purple-700 hover:bg-purple-50" onClick={() => handleOpenReturnDialog(item, 'inspect_and_confirm')}>
                                                                        Inspect Return
                                                                    </Button>
                                                                </div>
                                                            ) : (item.waybilledQuantity || 0) > 0 || item.waybilled ? (
                                                                <Button size="sm" variant="outline" onClick={() => handleOpenReturnDialog(item, 'send_to_workshop')} title="Receive Return & Send to Workshop">
                                                                    <Undo2 className="mr-0 lg:mr-2 h-4 w-4" /> <span className="hidden lg:inline">Receive Return</span>
                                                                </Button>
                                                            ) : (
                                                                <div className="flex justify-end">
                                                                    {item.preRentalInspected || (item.completedQuantity ?? (item.isCompleted ? item.quantity : 0)) >= item.quantity ? (
                                                                        <Badge variant="outline" className="border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px] gap-1">
                                                                            <CheckCircle className="h-3 w-3 text-emerald-600" />
                                                                            Workshop Inspected
                                                                        </Badge>
                                                                    ) : (
                                                                        <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 text-[10px] gap-1">
                                                                            <Wrench className="h-3 w-3 text-amber-600" />
                                                                            Pre-Rental Prep
                                                                        </Badge>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </TableCell>
                                                    )}
                                                </TableRow>
                                            )) : (
                                                <TableRow><TableCell colSpan={selectedJobOrder.type === 'Rental' ? 8 : 6} className="h-24 text-center">No items added to this job order.</TableCell></TableRow>
                                            )}
                                        </TableBody>
                                        {canViewFinancials && (
                                            <TableFooter>
                                                <TableRow>
                                                    <TableCell colSpan={selectedJobOrder.type === 'Rental' ? 6 : 5} className="text-right font-bold hidden sm:table-cell">
                                                        {selectedJobOrder.type === 'Rental' ? 'Equipment Subtotal' : 'Subtotal'}
                                                    </TableCell>
                                                    <TableCell colSpan={2} className="text-right font-bold sm:hidden">
                                                        {selectedJobOrder.type === 'Rental' ? 'Equipment Subtotal' : 'Subtotal'}
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold font-mono">
                                                        {selectedJobSymbol}{(selectedJobOrder.type === 'Rental' ? selectedJobEquipmentSubtotal : selectedJobGrossSubtotal).toFixed(2)}
                                                    </TableCell>
                                                    {selectedJobOrder.type === 'Rental' && <TableCell className="hidden sm:table-cell" />}
                                                </TableRow>
                                            </TableFooter>
                                        )}
                                    </Table>

                                    {selectedJobOrder.type === 'Rental' && (selectedJobOrder.rentalCharges || []).length > 0 && (
                                        <div className="my-6">
                                            <h3 className="text-lg font-semibold mb-2">Additional Rental Charges</h3>
                                            <Table className="border rounded-md">
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="w-16">S/N</TableHead>
                                                        <TableHead>Charge Description</TableHead>
                                                        {canViewFinancials && <TableHead className="text-right w-36">Amount</TableHead>}
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {(selectedJobOrder.rentalCharges || []).map((charge, idx) => (
                                                        <TableRow key={charge.id || idx}>
                                                            <TableCell>{idx + 1}</TableCell>
                                                            <TableCell className="font-medium">{charge.name}</TableCell>
                                                            {canViewFinancials && <TableCell className="text-right font-mono">{selectedJobSymbol}{(charge.amount || 0).toFixed(2)}</TableCell>}
                                                        </TableRow>
                                                    ))}
                                                </TableBody>
                                                {canViewFinancials && (
                                                    <TableFooter>
                                                        <TableRow>
                                                            <TableCell colSpan={2} className="text-right font-bold">Total Additional Charges</TableCell>
                                                            <TableCell className="text-right font-bold font-mono">{selectedJobSymbol}{selectedJobChargesSubtotal.toFixed(2)}</TableCell>
                                                        </TableRow>
                                                    </TableFooter>
                                                )}
                                            </Table>
                                        </div>
                                    )}
                                    
                                    {selectedJobOrder.generalRemark && (
                                        <div className="my-6">
                                            <h3 className="text-lg font-semibold mb-2">General Remark</h3>
                                            <p className="text-sm text-muted-foreground whitespace-pre-wrap p-4 border rounded-md bg-muted/50">{selectedJobOrder.generalRemark}</p>
                                        </div>
                                    )}

                                    <Separator className="my-6" />

                                    {/* Generated History Section (Quote, Invoice, Waybill, Full Report) */}
                                    <div className="my-6">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="text-lg font-semibold flex items-center gap-2">
                                                    <FileText className="h-5 w-5 text-primary" />
                                                    Generated History
                                                </h3>
                                                 <Badge variant="secondary" className="text-xs font-semibold">
                                                    {(selectedJobOrder.generatedHistory || []).length} Saved
                                                </Badge>
                                                <span className="text-xs text-muted-foreground">
                                                    (List, Quote, Proforma Invoice, Invoice, Waybill, Full Report)
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                {(['All', 'List', 'Quote', 'Proforma Invoice', 'Invoice', 'Waybill', 'Full Report'] as const).map((tab) => {
                                                    const count = tab === 'All'
                                                        ? (selectedJobOrder.generatedHistory || []).length
                                                        : (selectedJobOrder.generatedHistory || []).filter(h => h.type === tab).length;
                                                    return (
                                                        <Button
                                                            key={tab}
                                                            type="button"
                                                            size="sm"
                                                            variant={historyFilterType === tab ? 'default' : 'outline'}
                                                            onClick={() => setHistoryFilterType(tab)}
                                                            className="h-7 px-2.5 text-xs"
                                                        >
                                                            {tab} ({count})
                                                        </Button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {(() => {
                                            const allHistory = [...(selectedJobOrder.generatedHistory || [])].sort(
                                                (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
                                            );
                                            const filteredHistory = historyFilterType === 'All'
                                                ? allHistory
                                                : allHistory.filter(h => h.type === historyFilterType);

                                            if (filteredHistory.length === 0) {
                                                return (
                                                    <div className="border border-dashed rounded-lg p-6 text-center bg-muted/20">
                                                        <p className="text-sm text-muted-foreground italic">
                                                            {historyFilterType === 'All'
                                                                ? "No generated documents saved yet. Generate a Quote, Proforma Invoice, Invoice, Waybill, or Full Report to build a history trail you can preview and re-download anytime."
                                                                : `No generated ${historyFilterType} records saved for this job order yet.`}
                                                        </p>
                                                        <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenPrintDialog('List')}>
                                                                <ListChecks className="mr-1.5 h-3.5 w-3.5 text-cyan-600" /> Generate List
                                                            </Button>
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenPrintDialog('Quote')}>
                                                                <FileText className="mr-1.5 h-3.5 w-3.5" /> Generate Quote
                                                            </Button>
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenPrintDialog('Proforma Invoice')}>
                                                                <FileCheck className="mr-1.5 h-3.5 w-3.5 text-sky-600" /> Generate Proforma Invoice
                                                            </Button>
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenPrintDialog('Invoice')} disabled={!canGenerateInvoice(selectedJobOrder)}>
                                                                <Printer className="mr-1.5 h-3.5 w-3.5" /> Generate Invoice
                                                            </Button>
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenWaybillDialog(selectedJobOrder)}>
                                                                <Truck className="mr-1.5 h-3.5 w-3.5" /> Generate Waybill
                                                            </Button>
                                                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleOpenPrintDialog('Full Report')}>
                                                                <FileText className="mr-1.5 h-3.5 w-3.5" /> Generate Full Report
                                                            </Button>
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            return (
                                                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                                                    {filteredHistory.map((rec) => {
                                                        const chronologicalIndex = (selectedJobOrder.generatedHistory || []).findIndex(h => h.id === rec.id) + 1;
                                                        const totalJobItems = rec.totalItemsInJob || (selectedJobOrder.items || []).length;
                                                        const includedCount = (rec.items || []).length;
                                                        const typeBadgeStyles: Record<GeneratedDocumentRecord['type'], string> = {
                                                            'List': 'bg-cyan-50 text-cyan-800 border-cyan-300 dark:bg-cyan-950/40 dark:text-cyan-300',
                                                            'Quote': 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300',
                                                            'Proforma Invoice': 'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/40 dark:text-sky-300',
                                                            'Invoice': 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300',
                                                            'Waybill': 'bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300',
                                                            'Full Report': 'bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300',
                                                            'Requisition': 'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-950/40 dark:text-teal-300',
                                                        };

                                                        const isRental = selectedJobOrder.type === 'Rental';
                                                        const defaultDays = (selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0) ? selectedJobOrder.rentalDays : 1;
                                                        const snapshotItemsAmount = (rec.items || []).reduce((acc, it) => {
                                                            const jobIt = it as JobOrderItem;
                                                            const days = isRental ? ((jobIt.rentalDays && jobIt.rentalDays > 0) ? jobIt.rentalDays : defaultDays) : 1;
                                                            return acc + (jobIt.price || 0) * (jobIt.quantity || 1) * days;
                                                        }, 0);

                                                        return (
                                                            <div
                                                                key={rec.id}
                                                                className="p-3.5 border rounded-lg bg-card hover:bg-accent/20 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                                                            >
                                                                <div className="space-y-1.5 flex-1 min-w-0">
                                                                    <div className="flex items-center gap-2 flex-wrap">
                                                                        <Badge variant="outline" className={cn("font-semibold text-xs", typeBadgeStyles[rec.type])}>
                                                                            {rec.type}
                                                                        </Badge>
                                                                        <span className="text-xs font-mono font-semibold text-foreground">
                                                                            {rec.documentNumber || `${rec.type.toUpperCase()}-${selectedJobOrder.jobOrderNumber}`}
                                                                        </span>
                                                                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                                                            #{chronologicalIndex > 0 ? chronologicalIndex : 1} in Trail
                                                                        </Badge>
                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                                                                            {includedCount} of {totalJobItems} item{totalJobItems === 1 ? '' : 's'}
                                                                        </Badge>
                                                                        {rec.splitPercentage && (
                                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-900 border-amber-300 font-bold dark:bg-amber-950/40 dark:text-amber-300">
                                                                                {rec.splitPercentage}% Split
                                                                            </Badge>
                                                                        )}
                                                                        {rec.waybillNumber && (
                                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-800 border-emerald-300 font-medium dark:bg-emerald-950/40 dark:text-emerald-300">
                                                                                Tranche: {rec.waybillNumber} {rec.waybillTrancheSuffix ? `(-${rec.waybillTrancheSuffix})` : ''}
                                                                            </Badge>
                                                                        )}
                                                                        {rec.type === 'Waybill' && (() => {
                                                                            const isPartner = rec.recipientType === 'Partner';
                                                                            if (isPartner) {
                                                                                return (
                                                                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-900 dark:text-slate-300 font-medium">
                                                                                        Movement (3rd Party)
                                                                                    </Badge>
                                                                                );
                                                                            }
                                                                            const clientWbs = getClientDeliveryWaybills(selectedJobOrder);
                                                                            const tIdx = clientWbs.findIndex(w => w.id === rec.id);
                                                                            const hasSignedCopy = Boolean(rec.signedWaybillDocument?.path || rec.signedWaybillDocument?.url);
                                                                            return (
                                                                                <>
                                                                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-100 text-emerald-900 border-emerald-300 font-bold dark:bg-emerald-950/50 dark:text-emerald-300">
                                                                                        Delivery (Original Client) • Tranche #{tIdx >= 0 ? tIdx + 1 : 1}
                                                                                    </Badge>
                                                                                    {hasSignedCopy ? (
                                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-green-100 text-green-900 border-green-400 font-semibold dark:bg-green-950/50 dark:text-green-300 flex items-center gap-1">
                                                                                            <CheckCircle className="h-3 w-3 text-green-600" />
                                                                                            Signed Copy Verified
                                                                                        </Badge>
                                                                                    ) : (
                                                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-amber-50 text-amber-800 border-amber-300 font-medium dark:bg-amber-950/40 dark:text-amber-300">
                                                                                            Awaiting Signed Copy
                                                                                        </Badge>
                                                                                    )}
                                                                                </>
                                                                            );
                                                                        })()}
                                                                        {rec.type === 'Invoice' && rec.mergedAttachments && (rec.mergedAttachments.waybill || rec.mergedAttachments.po || rec.mergedAttachments.request) && (
                                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-indigo-50 text-indigo-800 border-indigo-300 font-semibold dark:bg-indigo-950/40 dark:text-indigo-300">
                                                                                Merged: Invoice{[
                                                                                    rec.mergedAttachments.waybill ? 'Waybill' : null,
                                                                                    rec.mergedAttachments.po ? 'PO' : null,
                                                                                    rec.mergedAttachments.request ? 'Request' : null,
                                                                                ].filter(Boolean).map(x => ` + ${x}`).join('')}
                                                                            </Badge>
                                                                        )}
                                                                        {rec.action && (
                                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
                                                                                {rec.action}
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
                                                                        {canViewFinancials && rec.type !== 'Waybill' && !rec.hidePrices && (
                                                                            <>
                                                                                <span>•</span>
                                                                                <span className="font-mono font-semibold text-foreground">
                                                                                    Items Value: {currency}{snapshotItemsAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                                </span>
                                                                            </>
                                                                        )}
                                                                    </div>

                                                                    {rec.type === 'Waybill' && (
                                                                        <div className="text-xs bg-muted/40 p-2 rounded border space-y-0.5">
                                                                            <div className="flex items-center gap-2 flex-wrap">
                                                                                <span className="font-semibold text-primary uppercase text-[10px]">
                                                                                    {rec.recipientType || 'Customer'} Waybill
                                                                                </span>
                                                                                <span>•</span>
                                                                                <span><strong>Recipient:</strong> {rec.recipientName || selectedJobOrder.customerName}</span>
                                                                                {rec.recipientAddress && (
                                                                                    <span className="text-muted-foreground">
                                                                                        (<MapPin className="h-3 w-3 inline mr-0.5" />{rec.recipientAddress})
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            {rec.remark && (
                                                                                <p className="italic text-muted-foreground">"{rec.remark}"</p>
                                                                            )}
                                                                        </div>
                                                                    )}

                                                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                                                        {(rec.items || []).map((it, idx) => (
                                                                            <Badge key={`${it.id}-${idx}`} variant="outline" className="text-[11px] bg-background font-normal">
                                                                                {(it as any).description || (it as any).name} <span className="font-semibold ml-1">(Qty: {it.quantity})</span>
                                                                            </Badge>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center flex-wrap">
                                                                    {rec.type === 'Waybill' && rec.recipientType !== 'Partner' && (() => {
                                                                        const clientWbs = getClientDeliveryWaybills(selectedJobOrder);
                                                                        const tIdx = clientWbs.findIndex(w => w.id === rec.id);
                                                                        const signedDocs = getSignedCustomerWaybills(selectedJobOrder, rec.id).docs;
                                                                        const hasSigned = signedDocs.length > 0;
                                                                        return (
                                                                            <>
                                                                                {hasSigned && (
                                                                                    <Button
                                                                                        size="sm"
                                                                                        variant="outline"
                                                                                        className="h-8 text-xs gap-1.5 border-green-400 text-green-800 hover:bg-green-50 dark:border-green-700 dark:text-green-300 dark:hover:bg-green-950/40"
                                                                                        onClick={() => handlePreviewMultipleDocuments(signedDocs, 0)}
                                                                                        title="Preview customer-signed copy(ies) of this Waybill"
                                                                                    >
                                                                                        <Eye className="h-3.5 w-3.5 text-green-600" />
                                                                                        <span>{signedDocs.length > 1 ? `View Signed (${signedDocs.length})` : 'View Signed'}</span>
                                                                                    </Button>
                                                                                )}
                                                                                <Button
                                                                                    size="sm"
                                                                                    variant={hasSigned ? "ghost" : "outline"}
                                                                                    className={`h-8 text-xs gap-1.5 ${hasSigned ? 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300' : 'border-amber-400 text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300'}`}
                                                                                    onClick={() => handleOpenSignedWaybillUpload(rec)}
                                                                                    title={hasSigned ? "Replace the signed copy attached to this waybill" : "Upload the signed copy received back from the customer"}
                                                                                >
                                                                                    <Upload className="h-3.5 w-3.5" />
                                                                                    <span>{hasSigned ? 'Replace Signed' : 'Upload Signed Copy'}</span>
                                                                                </Button>
                                                                                <Button
                                                                                    size="sm"
                                                                                    variant="outline"
                                                                                    className="h-8 text-xs gap-1.5 border-emerald-500 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                                                                                    onClick={() => handleOpenInvoiceForWaybillTranche(selectedJobOrder, rec, tIdx >= 0 ? tIdx : 0)}
                                                                                    title={`Generate invoice specifically for this delivery tranche (${(rec.items || []).length} items)`}
                                                                                >
                                                                                    <FileText className="h-3.5 w-3.5" />
                                                                                    <span>Invoice this Tranche</span>
                                                                                </Button>
                                                                            </>
                                                                        );
                                                                    })()}
                                                                    {rec.type === 'Invoice' && rec.pdfUrl && rec.mergedAttachments && (rec.mergedAttachments.waybill || rec.mergedAttachments.po || rec.mergedAttachments.request) && (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="outline"
                                                                            className="h-8 text-xs gap-1.5 border-indigo-400 text-indigo-800 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                                                                            onClick={() => {
                                                                                sessionStorage.setItem('pdfUrl', rec.pdfUrl!);
                                                                                sessionStorage.setItem('returnPath', pathname);
                                                                                router.push('/pdf-viewer');
                                                                            }}
                                                                            title="Open the saved merged Invoice PDF packet"
                                                                        >
                                                                            <Eye className="h-3.5 w-3.5 text-indigo-600" />
                                                                            <span>Open Merged PDF</span>
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-8 text-xs gap-1.5 border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-950/40 font-medium"
                                                                        onClick={() => handleReopenGeneratedHistory(rec)}
                                                                        title={`Edit and update items, prices, quantities, VAT, or discounts on this ${rec.type} snapshot`}
                                                                    >
                                                                        <Edit2 className="h-3.5 w-3.5 text-amber-600" />
                                                                        <span>Edit Snapshot</span>
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant="default"
                                                                        className="h-8 text-xs gap-1.5"
                                                                        onClick={() => handleReopenGeneratedHistory(rec)}
                                                                        title={`Open ${rec.type} snapshot from ${format(new Date(rec.date), 'MMM d, yyyy h:mm a')} to preview and re-download PDF or Excel`}
                                                                    >
                                                                        <Download className="h-3.5 w-3.5" />
                                                                        <span>Preview & Re-Download</span>
                                                                    </Button>
                                                                    <Button
                                                                        size="icon"
                                                                        variant="ghost"
                                                                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                                        onClick={() => handleDeleteGeneratedHistory(rec.id)}
                                                                        title="Remove from Generated History"
                                                                    >
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })()}
                                    </div>

                                    <Separator className="my-6" />

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                        <div>
                                            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2"><History className="h-5 w-5" /> Movement Log</h3>
                                            <div className="space-y-4">
                                                {selectedJobOrder.movements && selectedJobOrder.movements.length > 0 ? (
                                                    selectedJobOrder.movements.map((mv, i) => (
                                                        <div key={mv.id} className="relative pl-6 border-l-2 border-primary/20 pb-4 last:pb-0">
                                                            <div className="absolute -left-[9px] top-0 h-4 w-4 rounded-full bg-primary flex items-center justify-center">
                                                                <div className="h-2 w-2 rounded-full bg-white" />
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2 flex-wrap">
                                                                <div className="text-xs font-semibold uppercase text-primary">{mv.type} MOVEMENT - {format(new Date(mv.date), "MMM d, yyyy h:mm a")}</div>
                                                                <div className="flex items-center gap-1">
                                                                    <Button
                                                                        size="icon"
                                                                        variant="ghost"
                                                                        className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                                                        onClick={() => handleOpenEditMovementDialog(mv)}
                                                                        title="Edit Movement Details"
                                                                    >
                                                                        <Pencil className="h-3 w-3" />
                                                                    </Button>
                                                                    <Button
                                                                        size="icon"
                                                                        variant="ghost"
                                                                        className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                                        onClick={() => handleDeleteMovement(mv.id)}
                                                                        title="Delete Movement & Revert Delivered Quantities"
                                                                    >
                                                                        <Trash2 className="h-3 w-3" />
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                            <p className="text-sm font-bold mt-1">Recipient: {mv.recipientName}</p>
                                                            <p className="text-xs text-muted-foreground"><MapPin className="h-3 w-3 inline mr-1" />{mv.recipientAddress}</p>
                                                            <p className="text-sm mt-2 p-2 bg-muted/50 rounded italic">"{mv.details}"</p>
                                                            <div className="mt-2 flex flex-wrap gap-1">
                                                                {mv.items.map((it, idx) => <Badge key={idx} variant="outline" className="text-[10px]">{it}</Badge>)}
                                                            </div>
                                                        </div>
                                                    ))
                                                ) : <p className="text-sm text-muted-foreground text-center py-4 italic">No movements recorded yet. Generate a Waybill to track movement.</p>}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-semibold flex items-center gap-2">
                                                    Associated Requests
                                                    <Badge variant="secondary" className="font-mono text-xs">
                                                        {jobOrderRequests.length}
                                                    </Badge>
                                                </h3>
                                                {jobOrderRequests.length > 0 && canViewFinancials && (
                                                    <span className="text-xs text-muted-foreground">
                                                        Total Cost: <span className="text-foreground font-mono font-bold">{currency}{associatedCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                    </span>
                                                )}
                                            </div>
                                            <div className="space-y-2">
                                                {jobOrderRequests.length > 0 ? (
                                                    jobOrderRequests.map(req => (
                                                        <button key={req.id} onClick={() => handleOpenRequestDetails(req)} className="w-full text-left p-3 border rounded-lg text-sm hover:bg-accent/50 transition-colors bg-card shadow-sm space-y-1.5">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <div className="flex items-center gap-2 font-medium">
                                                                    <FileText className="h-4 w-4 text-primary shrink-0" />
                                                                    <span className="font-mono text-xs text-primary font-semibold">
                                                                        {req.purchaseOrderNumber ? `#${req.purchaseOrderNumber}` : `#${req.id.substring(0, 7)}`}
                                                                    </span>
                                                                    <span className="text-muted-foreground text-xs">•</span>
                                                                    <span className="text-xs truncate max-w-[130px]">{req.requesterName}</span>
                                                                </div>
                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                    {canViewFinancials && (
                                                                        <span className="font-mono font-bold text-xs text-foreground mr-1">
                                                                            {currency}{(req.usedCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                        </span>
                                                                    )}
                                                                    <Badge variant="outline" className={cn("text-[10px] px-1.5 py-0 capitalize", 
                                                                        req.status === 'Approved' ? 'border-green-500 text-green-700 bg-green-50 dark:bg-green-950/40' :
                                                                        req.status === 'Completed' ? 'border-blue-500 text-blue-700 bg-blue-50 dark:bg-blue-950/40' :
                                                                        'border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40'
                                                                    )}>
                                                                        {req.status}
                                                                    </Badge>
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center justify-between text-xs text-muted-foreground pl-6">
                                                                <span className="truncate max-w-[240px]">{req.description || (req.items?.length ? `${req.items.length} item(s)` : "Requisition")}</span>
                                                                <span className="text-[11px] whitespace-nowrap">{format(new Date(req.date), 'MMM d, yyyy')}</span>
                                                            </div>
                                                        </button>
                                                    ))
                                                ) : (
                                                    <p className="text-sm text-muted-foreground text-center pt-4 italic">No requests linked to this job.</p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {jobComplaints.length > 0 && (
                                        <>
                                            <Separator className="my-6" />
                                            <div>
                                                <h3 className="text-lg font-semibold mb-4 text-destructive">Callback & Complaint History</h3>
                                                <div className="space-y-4">
                                                    {jobComplaints.map(complaint => (
                                                        <Card key={complaint.id} className={complaint.status === 'Resolved' ? 'bg-muted/50' : 'bg-destructive/10 border-destructive'}>
                                                            <CardHeader className="pb-2 flex-row justify-between items-start">
                                                                <div>
                                                                    <CardTitle className="text-base flex justify-between">
                                                                        <span>{complaint.subject}</span>
                                                                    </CardTitle>
                                                                    <CardDescription>{format(new Date(complaint.date), 'MMM d, yyyy')}</CardDescription>
                                                                </div>
                                                                <div className="flex items-center space-x-2 pt-1">
                                                                    <Checkbox 
                                                                        id={`complaint-ws-${complaint.id}`}
                                                                        checked={complaint.status === 'Resolved'}
                                                                        onCheckedChange={() => handleToggleComplaintStatus(complaint.id, complaint.status)}
                                                                    />
                                                                    <Label htmlFor={`complaint-ws-${complaint.id}`} className="text-sm">Mark as Resolved</Label>
                                                                </div>
                                                            </CardHeader>
                                                            <CardContent>
                                                                <p className="text-sm">{complaint.complaint}</p>
                                                                <Badge variant={complaint.status === 'Resolved' ? 'default' : 'destructive'} className="mt-2">{complaint.status}</Badge>
                                                            </CardContent>
                                                        </Card>
                                                    ))}
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    <Separator className="my-6" />

                                    {/* Customer Request, Customer PO & Signed Delivery Waybill Section (Three-Column Layout) */}
                                    <div className="border rounded-lg p-4 bg-muted/20 space-y-4">
                                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-border">
                                            {/* LEFT SIDE: Customer Request (RFQ / Mail Evidence) */}
                                            {(() => {
                                                const customerReqs = (selectedJobOrder.customerRequestDocuments && selectedJobOrder.customerRequestDocuments.length > 0)
                                                    ? selectedJobOrder.customerRequestDocuments
                                                    : (selectedJobOrder.requestDocuments || []);
                                                return (
                                                    <div className="space-y-3 pr-0 lg:pr-4">
                                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <Mail className="h-5 w-5 text-indigo-600" />
                                                                <div>
                                                                    <h3 className="text-base font-semibold">Customer Request (RFQ / Mail)</h3>
                                                                    <p className="text-[11px] text-muted-foreground">Pre-quote audit evidence (saved email, RFQ, inquiry)</p>
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-1.5">
                                                                <input 
                                                                    type="file" 
                                                                    ref={customerRequestFileInputRef} 
                                                                    className="hidden" 
                                                                    accept=".pdf,image/*,.doc,.docx,.msg,.eml,.txt" 
                                                                    onChange={(e) => handleUploadCustomerRequestDocument(e)} 
                                                                    multiple 
                                                                />
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 text-xs gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
                                                                    disabled={isUploadingCustomerRequest}
                                                                    onClick={() => customerRequestFileInputRef.current?.click()}
                                                                    title="Upload Customer Request (Saved Mail, RFQ, or Inquiry) to document client requested quote"
                                                                >
                                                                    {isUploadingCustomerRequest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-indigo-600" />}
                                                                    <span>{isUploadingCustomerRequest ? "Uploading..." : "Upload Request / Mail"}</span>
                                                                </Button>
                                                                {customerReqs.length > 1 && (
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-8 text-xs gap-1"
                                                                        onClick={() => handlePreviewMultipleDocuments(customerReqs, 0)}
                                                                        title={`Preview all ${customerReqs.length} request files together`}
                                                                    >
                                                                        <Eye className="h-3.5 w-3.5" />
                                                                        <span>Preview All ({customerReqs.length})</span>
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Status Badge */}
                                                        <div className="flex items-center gap-2">
                                                            {customerReqs.length > 0 ? (
                                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold flex items-center gap-1 text-xs">
                                                                    <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                                                                    <span>{customerReqs.length} Request Document(s) on File • Audit Trail Verified</span>
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-300 dark:bg-slate-900/40 dark:text-slate-400 font-normal flex items-center gap-1 text-xs">
                                                                    <AlertCircle className="h-3.5 w-3.5 text-muted-foreground" />
                                                                    <span>No Request Attached (Upload evidence before quote)</span>
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        {customerReqs.length > 0 ? (
                                                            <div className="grid grid-cols-1 gap-2 pt-1 max-h-[260px] overflow-y-auto">
                                                                {customerReqs.map((doc, idx) => {
                                                                    const docPath = typeof doc === 'string' ? doc : doc.path;
                                                                    const fileName = (typeof doc === 'object' && doc.name) || docPath.split('/').pop() || `Customer Request ${idx + 1}`;
                                                                    return (
                                                                        <div key={docPath} className="flex items-center justify-between p-2.5 border rounded-md bg-background shadow-xs">
                                                                            <div className="flex items-center gap-2 text-sm overflow-hidden min-w-0">
                                                                                <Mail className="h-4 w-4 text-indigo-600 shrink-0" />
                                                                                <div className="flex flex-col truncate">
                                                                                    <span className="truncate font-medium text-xs" title={fileName}>{fileName}</span>
                                                                                    <span className="text-[10px] text-muted-foreground">Pre-Quote Mail / RFQ Evidence</span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="flex items-center gap-1 shrink-0">
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    className="h-7 px-2 text-xs gap-1"
                                                                                    onClick={() => handlePreviewDocument(doc)}
                                                                                    title="Preview Customer Request Document"
                                                                                >
                                                                                    <Eye className="h-3.5 w-3.5" />
                                                                                    <span>Preview</span>
                                                                                </Button>
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="icon"
                                                                                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                                                                    onClick={() => handleDeleteCustomerRequestDocument(docPath)}
                                                                                    title="Delete Customer Request Document"
                                                                                >
                                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                                </Button>
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ) : (
                                                            <div className="border border-dashed rounded-md p-4 text-center bg-background/50">
                                                                <p className="text-xs text-muted-foreground">
                                                                    No customer request evidence uploaded yet. Attach the customer's email request, RFQ, or message so you have evidence the customer asked for quotation before issuance.
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}

                                            {/* MIDDLE: Customer Purchase Order (PO) */}
                                            <div className="space-y-3 pt-4 lg:pt-0 px-0 lg:px-4">
                                                <div className="flex items-center justify-between flex-wrap gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <FileCheck className="h-5 w-5 text-sky-600" />
                                                        <div>
                                                            <h3 className="text-base font-semibold">Customer Purchase Order (PO)</h3>
                                                            <p className="text-[11px] text-muted-foreground">Client authorization & delivery waybill lock</p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <input 
                                                            type="file" 
                                                            ref={poFileInputRef} 
                                                            className="hidden" 
                                                            accept=".pdf,image/*,.doc,.docx" 
                                                            onChange={(e) => handleUploadPoDocument(e)} 
                                                            multiple 
                                                        />
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 text-xs gap-1.5"
                                                            disabled={isUploadingPo}
                                                            onClick={() => poFileInputRef.current?.click()}
                                                            title="Upload Customer Purchase Order (PO) document"
                                                        >
                                                            {isUploadingPo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-sky-600" />}
                                                            <span>{isUploadingPo ? "Uploading PO..." : "Upload Customer PO"}</span>
                                                        </Button>
                                                        {(selectedJobOrder.poDocuments || []).length > 1 && (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-8 text-xs gap-1"
                                                                onClick={() => handlePreviewMultipleDocuments(selectedJobOrder.poDocuments || [], 0)}
                                                                title="Preview all uploaded PO documents together"
                                                            >
                                                                <Eye className="h-3.5 w-3.5" />
                                                                <span>Preview All ({(selectedJobOrder.poDocuments || []).length})</span>
                                                            </Button>
                                                        )}
                                                        {selectedJobOrder.poBypass?.bypassed ? (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-8 text-xs gap-1.5 border-blue-300 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                                                onClick={() => handleRevokePoBypass(selectedJobOrder)}
                                                                title="Revoke Admin PO Bypass"
                                                            >
                                                                <ShieldAlert className="h-3.5 w-3.5 text-blue-600" />
                                                                <span>Revoke Bypass</span>
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-8 text-xs gap-1.5 border-amber-500 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                                                onClick={() => handleOpenPoBypassDialog(selectedJobOrder)}
                                                                title="Authorize Customer PO Bypass by an Admin"
                                                            >
                                                                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                                                                <span>Bypass PO</span>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    {(selectedJobOrder.poDocuments || []).length > 0 ? (
                                                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold flex items-center gap-1 text-xs">
                                                            <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                                                            <span>{(selectedJobOrder.poDocuments || []).length} PO Attached • Customer Waybill Unlocked</span>
                                                        </Badge>
                                                    ) : selectedJobOrder.poBypass?.bypassed ? (
                                                        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 font-semibold flex items-center gap-1 text-xs">
                                                            <ShieldAlert className="h-3.5 w-3.5 text-blue-600" />
                                                            <span>PO Bypassed by {selectedJobOrder.poBypass.authorizedByName} • Customer Waybill Unlocked</span>
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-semibold flex items-center gap-1 text-xs">
                                                            <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                                                            <span>PO Required for Customer Waybill</span>
                                                        </Badge>
                                                    )}
                                                </div>

                                                {/* Active PO Bypass Banner */}
                                                {selectedJobOrder.poBypass?.bypassed && (
                                                    <div className="flex items-start gap-2.5 p-3 bg-blue-50 border border-blue-300 dark:bg-blue-950/40 dark:border-blue-800 rounded-md text-xs text-blue-900 dark:text-blue-200">
                                                        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                                                        <div className="flex-1">
                                                            <div className="font-semibold flex items-center justify-between">
                                                                <span>Customer PO Requirement Bypassed by Management</span>
                                                                <span className="text-[11px] font-normal text-blue-700 dark:text-blue-300">
                                                                    {format(new Date(selectedJobOrder.poBypass.bypassedAt), 'PPp')}
                                                                </span>
                                                            </div>
                                                            <div className="text-[11px] text-blue-800 dark:text-blue-300 mt-1">
                                                                Authorized by <span className="font-semibold">{selectedJobOrder.poBypass.authorizedByName}</span>.
                                                                {selectedJobOrder.poBypass.reason && ` Reason: "${selectedJobOrder.poBypass.reason}".`}
                                                                {' '}Customer delivery waybill generation is unlocked for this Job Order.
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {selectedJobOrder.poNumber && (
                                                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                                                        <span>Customer PO Number Reference:</span>
                                                        <span className="font-semibold text-foreground font-mono">{selectedJobOrder.poNumber}</span>
                                                    </div>
                                                )}

                                                {(selectedJobOrder.poDocuments || []).length > 0 ? (
                                                    <div className="grid grid-cols-1 gap-2 pt-1 max-h-[260px] overflow-y-auto">
                                                        {(selectedJobOrder.poDocuments || []).map((doc, idx) => {
                                                            const docPath = typeof doc === 'string' ? doc : doc.path;
                                                            const fileName = (typeof doc === 'object' && doc.name) || docPath.split('/').pop() || `PO Document ${idx + 1}`;
                                                            return (
                                                                <div key={docPath} className="flex items-center justify-between p-2.5 border rounded-md bg-background shadow-xs">
                                                                    <div className="flex items-center gap-2 text-sm overflow-hidden min-w-0">
                                                                        <FileCheck className="h-4 w-4 text-sky-600 shrink-0" />
                                                                        <div className="flex flex-col truncate">
                                                                            <span className="truncate font-medium text-xs" title={fileName}>{fileName}</span>
                                                                            <span className="text-[10px] text-muted-foreground">PO Document</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex items-center gap-1 shrink-0">
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-7 px-2 text-xs gap-1"
                                                                            onClick={() => handlePreviewDocument(doc)}
                                                                            title="Preview PO Document"
                                                                        >
                                                                            <Eye className="h-3.5 w-3.5" />
                                                                            <span>Preview</span>
                                                                        </Button>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                                                            onClick={() => handleDeletePoDocument(docPath)}
                                                                            title="Delete PO Document"
                                                                        >
                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <div className="border border-dashed rounded-md p-4 text-center bg-background/50">
                                                        <p className="text-xs text-muted-foreground">
                                                            {selectedJobOrder.poBypass?.bypassed ? (
                                                                <>No physical customer PO uploaded. Customer waybill is authorized via the Admin Bypass above.</>
                                                            ) : (
                                                                <>No customer PO document uploaded yet. Upload the customer's official Purchase Order or click <strong className="text-foreground">Bypass PO</strong> with Admin authorization to permit customer goods delivery.</>
                                                            )}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>

                                            {/* RIGHT: Signed Customer Delivery Waybill */}
                                            {(() => {
                                                const signedWbs = getSignedCustomerWaybills(selectedJobOrder).allDocs;
                                                const clientWbs = getClientDeliveryWaybills(selectedJobOrder);
                                                return (
                                                    <div className="space-y-3 pt-4 lg:pt-0 pl-0 lg:pl-4">
                                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <FileSignature className="h-5 w-5 text-emerald-600" />
                                                                <div>
                                                                    <h3 className="text-base font-semibold">Signed Delivery Waybill</h3>
                                                                    <p className="text-[11px] text-muted-foreground">Proof of client receipt (Direct Customer only)</p>
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-8 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                                                    onClick={() => handleOpenSignedWaybillUpload()}
                                                                    title="Upload customer-signed waybill copy (links to an existing customer waybill or creates one from selected items & quantities)"
                                                                >
                                                                    <Upload className="h-3.5 w-3.5 text-emerald-600" />
                                                                    <span>Upload Waybill</span>
                                                                </Button>
                                                                {signedWbs.length > 1 && (
                                                                    <Button
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-8 text-xs gap-1"
                                                                        onClick={() => handlePreviewMultipleDocuments(signedWbs, 0)}
                                                                        title={`Preview all ${signedWbs.length} signed waybill files together`}
                                                                    >
                                                                        <Eye className="h-3.5 w-3.5" />
                                                                        <span>Preview All ({signedWbs.length})</span>
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Status Badge */}
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            {signedWbs.length > 0 ? (
                                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold flex items-center gap-1 text-xs">
                                                                    <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                                                                    <span>{signedWbs.length} Signed Waybill{signedWbs.length === 1 ? '' : 's'} on File</span>
                                                                </Badge>
                                                            ) : clientWbs.length > 0 ? (
                                                                <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1 text-xs">
                                                                    <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                                                                    <span>{clientWbs.length} Waybill{clientWbs.length === 1 ? '' : 's'} Awaiting Signed Copy</span>
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-300 dark:bg-slate-900/40 dark:text-slate-400 font-normal flex items-center gap-1 text-xs">
                                                                    <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                                                                    <span>No Signed Waybill Uploaded</span>
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        {signedWbs.length > 0 ? (
                                                            <div className="grid grid-cols-1 gap-2 pt-1 max-h-[260px] overflow-y-auto">
                                                                {signedWbs.map((doc, idx) => {
                                                                    const docPath = typeof doc === 'string' ? doc : doc.path;
                                                                    const fileName = (typeof doc === 'object' && doc.name) || docPath.split('/').pop() || `Signed Waybill ${idx + 1}`;
                                                                    const wbNum = typeof doc === 'object' ? doc.waybillNumber : undefined;
                                                                    return (
                                                                        <div key={docPath} className="flex items-center justify-between p-2.5 border rounded-md bg-background shadow-xs">
                                                                            <div className="flex items-center gap-2 text-sm overflow-hidden min-w-0">
                                                                                <FileSignature className="h-4 w-4 text-emerald-600 shrink-0" />
                                                                                <div className="flex flex-col truncate">
                                                                                    <span className="truncate font-medium text-xs" title={fileName}>{fileName}</span>
                                                                                    <span className="text-[10px] text-muted-foreground truncate">
                                                                                        {wbNum ? `Waybill: ${wbNum}` : 'Signed Client Delivery Proof'}
                                                                                    </span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="flex items-center gap-1 shrink-0">
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="sm"
                                                                                    className="h-7 px-2 text-xs gap-1"
                                                                                    onClick={() => handlePreviewDocument(doc)}
                                                                                    title="Preview Signed Waybill"
                                                                                >
                                                                                    <Eye className="h-3.5 w-3.5" />
                                                                                    <span>Preview</span>
                                                                                </Button>
                                                                                <Button
                                                                                    variant="ghost"
                                                                                    size="icon"
                                                                                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                                                                                    onClick={() => handleDeleteSignedWaybillDocument(doc)}
                                                                                    title="Remove Signed Waybill"
                                                                                >
                                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                                </Button>
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ) : (
                                                            <div className="border border-dashed rounded-md p-4 text-center bg-background/50">
                                                                <p className="text-xs text-muted-foreground">
                                                                    Upload the customer-signed scan/photo of your delivery waybill. If no waybill exists yet, you can select the delivered items & quantities directly during upload.
                                                                </p>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    </div>

                                    <Separator className="my-6" />

                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        <div>
                                            <div className="flex items-center justify-between mb-2">
                                                <div className="flex items-center gap-2">
                                                    <h3 className="text-lg font-semibold">All Documents</h3>
                                                    {selectedJobOrder.isFiled ? (
                                                        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1">
                                                            <FolderCheck className="h-3 w-3 text-emerald-600" />
                                                            <span>Filed: {selectedJobOrder.filedFolderPath}</span>
                                                        </Badge>
                                                    ) : (allPublicDocuments.length > 0) ? (
                                                        <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1">
                                                            <FolderUp className="h-3 w-3 text-amber-600" />
                                                            <span>Unfiled Documents</span>
                                                        </Badge>
                                                    ) : null}
                                                </div>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => {
                                                        setJobForUpload(selectedJobOrder);
                                                        setIsUploadDialogOpen(true);
                                                    }}
                                                    className="h-7 text-xs gap-1.5"
                                                    title="Upload, link from File Manager, or file attached documents"
                                                >
                                                    <FolderUp className="h-3.5 w-3.5 text-primary" />
                                                    <span>Upload & File / Link</span>
                                                </Button>
                                            </div>
                                            {allPublicDocuments.length > 0 ? (
                                                <div className="space-y-2">
                                                    {allPublicDocuments.map(doc => {
                                                        const docPath = typeof doc === 'string' ? doc : doc.path;
                                                        const isPrivate = typeof doc === 'string' ? false : (doc.isPrivate || false);
                                                        return (
                                                            <div key={docPath} className="flex items-center justify-between p-2 border rounded-md">
                                                                <div className="flex items-center gap-2 text-sm overflow-hidden">
                                                                {isPrivate ? <EyeOff className="h-4 w-4 text-muted-foreground flex-shrink-0" /> : <Paperclip className="h-4 w-4 text-muted-foreground flex-shrink-0" />}
                                                                <div className="flex flex-col overflow-hidden">
                                                                    <span className="truncate flex-1 font-medium">{docPath.split('/').pop()}</span>
                                                                    <span className="text-xs text-muted-foreground">{doc.source}</span>
                                                                </div>
                                                                </div>
                                                                <div className="flex items-center flex-shrink-0 gap-0.5">
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        className="h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                                                        title="Unlink from Job Order (keeps file in File Manager)"
                                                                        onClick={() => handleUnlinkDocument(docPath)}
                                                                    >
                                                                        <Unlink className="h-4 w-4" />
                                                                    </Button>
                                                                    <Button variant="ghost" size="icon" className="h-7 w-7" title={isPrivate ? "Make document public" : "Make document private"} onClick={() => handleToggleDocumentPrivacy(docPath)}>
                                                                        {isPrivate ? <Eye className="h-4 w-4"/> : <EyeOff className="h-4 w-4" />}
                                                                    </Button>
                                                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" title="Delete file permanently" onClick={() => handleDeleteDocument(docPath)}>
                                                                        <Trash2 className="h-4 w-4" />
                                                                    </Button>
                                                                    <Button
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-7 px-2 text-xs gap-1"
                                                                        onClick={() => handlePreviewDocument(doc)}
                                                                        title="Preview document within web application"
                                                                    >
                                                                        <Eye className="h-3.5 w-3.5" />
                                                                        <span>Preview</span>
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            ) : <p className="text-sm text-muted-foreground">No documents uploaded for this job.</p> }
                                        </div>
                                        {canViewFinancials && (
                                            <div>
                                                <h3 className="text-lg font-semibold mb-2">Cost & Payment Summary</h3>
                                                <div className="p-4 border rounded-md space-y-3">
                                                    <div className="flex justify-between items-center text-sm text-muted-foreground">
                                                        <span>Total Associated Cost (Internal)</span>
                                                        <span>{currency}{associatedCost.toFixed(2)}</span>
                                                    </div>

                                                    <Separator/>

                                                    {selectedJobOrder.type === 'Rental' ? (
                                                        <>
                                                            <div className="flex justify-between items-center text-sm">
                                                                <span>Equipment Rental {(selectedJobOrder.rentalDays && selectedJobOrder.rentalDays > 0) ? `(${selectedJobOrder.rentalDays} day(s))` : '(Daily Rate)'}</span>
                                                                <span className="font-mono font-medium">{selectedJobSymbol}{selectedJobEquipmentSubtotal.toFixed(2)}</span>
                                                            </div>
                                                            {(selectedJobOrder.rentalCharges || []).map((ch, idx) => (
                                                                <div key={ch.id || idx} className="flex justify-between items-center text-xs text-muted-foreground pl-2">
                                                                    <span>• {ch.name || 'Additional Charge'}</span>
                                                                    <span className="font-mono">{selectedJobSymbol}{(ch.amount || 0).toFixed(2)}</span>
                                                                </div>
                                                            ))}
                                                            <div className="flex justify-between items-center text-sm font-semibold pt-1 border-t">
                                                                <span>Gross Rental Total</span>
                                                                <span className="font-mono">{selectedJobSymbol}{selectedJobGrossSubtotal.toFixed(2)}</span>
                                                            </div>
                                                        </>
                                                    ) : (
                                                        <div className="flex justify-between items-center text-sm">
                                                            <span>Gross Total</span>
                                                            <span className="font-mono font-medium">{selectedJobSymbol}{selectedJobGrossSubtotal.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {(selectedJobDiscountAmount > 0 || (selectedJobOrder.discountPercentage && selectedJobOrder.discountPercentage > 0)) && (
                                                        <div className="flex justify-between items-center text-sm text-emerald-600 dark:text-emerald-400">
                                                            <span>Less: Discount {selectedJobOrder.discountPercentage ? `(${selectedJobOrder.discountPercentage}%)` : ''}</span>
                                                            <span className="font-mono font-medium">- {selectedJobSymbol}{selectedJobDiscountAmount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {((selectedJobDiscountAmount > 0 || (selectedJobOrder.discountPercentage && selectedJobOrder.discountPercentage > 0)) && (selectedJobVatAmount > 0 || (selectedJobOrder.vatPercentage && selectedJobOrder.vatPercentage > 0))) && (
                                                        <div className="flex justify-between items-center text-xs text-muted-foreground pt-0.5">
                                                            <span>Subtotal (Excl. Tax)</span>
                                                            <span className="font-mono">{selectedJobSymbol}{selectedJobNetAfterDiscount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {(selectedJobVatAmount > 0 || (selectedJobOrder.vatPercentage && selectedJobOrder.vatPercentage > 0)) && (
                                                        <div className="flex justify-between items-center text-sm text-blue-600 dark:text-blue-400">
                                                            <span>Add: VAT {selectedJobOrder.vatPercentage ? `(${selectedJobOrder.vatPercentage}%)` : ''}</span>
                                                            <span className="font-mono font-medium">+ {selectedJobSymbol}{selectedJobVatAmount.toFixed(2)}</span>
                                                        </div>
                                                    )}

                                                    {(selectedJobOrder.otherTaxes || []).map(tax => {
                                                        const amt = tax.amount !== undefined && tax.amount !== null
                                                            ? tax.amount
                                                            : Math.round(((selectedJobNetAfterDiscount * (tax.rate || 0)) / 100) * 100) / 100;
                                                        return (
                                                            <div key={tax.id} className="flex justify-between items-center text-sm text-indigo-600 dark:text-indigo-400">
                                                                <span>Add: {tax.name} {tax.rate ? `(${tax.rate}%)` : ''}</span>
                                                                <span className="font-mono font-medium">+ {selectedJobSymbol}{amt.toFixed(2)}</span>
                                                            </div>
                                                        );
                                                    })}

                                                    {(selectedJobOrder.payments || []).length > 0 && (
                                                        <>
                                                        <Separator/>
                                                        <div className="space-y-1 text-sm">
                                                            {(selectedJobOrder.payments || []).map(p => (
                                                                <div key={p.id} className="flex justify-between text-muted-foreground">
                                                                    <span>Payment on {format(new Date(p.date), 'MMM d, yyyy')} ({p.method})</span>
                                                                    <span>({selectedJobSymbol}{formatNumber(p.amount)})</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        </>
                                                    )}

                                                    <Separator/>
                                                    <div className="flex justify-between items-center font-semibold">
                                                        <span>Total Paid</span>
                                                        <span>{selectedJobSymbol}{totalPaid.toFixed(2)}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center font-bold text-lg pt-1">
                                                        <span>Net Total</span>
                                                        <span>{selectedJobSymbol}{finalBilledCost.toFixed(2)}</span>
                                                    </div>
                                                    <div className={`flex justify-between items-center font-bold text-lg pt-1 ${balanceDue > 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                                                        <span>Balance Due</span>
                                                        <span>{selectedJobSymbol}{balanceDue.toFixed(2)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="flex h-full items-center justify-center text-muted-foreground p-8 text-center">
                                <p>Select a job order to view its details or create a new one.</p>
                            </div>
                        )}
        </div>
    );

    return (
        <div className="space-y-4">
            <div className="space-y-3">
                <PageHeader title="Job Orders" description="Create, manage, and track all customer job orders.">
                    {jobOrdersNotificationCount > 0 && (
                        <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 font-medium flex items-center gap-1.5 px-3 py-1 text-xs shadow-xs" title="Active and ongoing job orders">
                            <Wrench className="h-3.5 w-3.5 text-blue-600" />
                            <span>{jobOrdersNotificationCount} Active Jobs</span>
                        </Badge>
                    )}
                </PageHeader>
                <div className="w-full overflow-x-auto pb-1 scrollbar-none">
                    <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as JobOrderTabFilter)} className="w-full">
                        <TabsList className="inline-flex h-9 items-center justify-start rounded-lg bg-muted/80 p-1 text-muted-foreground gap-1">
                            <TabsTrigger value="all" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>All</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold">{tabCounts.all}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="job_order" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Job Order</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">{tabCounts.job_order}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="in_review" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>In Review</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200">{tabCounts.in_review}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="in_progress" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>In Progress</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">{tabCounts.in_progress}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="pending_request" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Pending Request Upload</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200">{tabCounts.pending_request}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="pending_po" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Pending PO &amp; Number</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200">{tabCounts.pending_po}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="completed" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Completed</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">{tabCounts.completed}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="rented" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Rented</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200">{tabCounts.rented}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="returned" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Returned</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200">{tabCounts.returned}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="unpaid" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Unpaid</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200">{tabCounts.unpaid}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="partially_paid" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Partially Paid</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200">{tabCounts.partially_paid}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="paid" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Paid</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200">{tabCounts.paid}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="finished" className="text-xs sm:text-sm px-3 py-1 gap-1.5 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-xs">
                                <span>Finished</span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-semibold bg-emerald-600 text-white dark:bg-emerald-700">{tabCounts.finished}</Badge>
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>
            </div>
            {isMobile ? (
                <div className="w-full min-h-[calc(100vh-theme(spacing.40))] rounded-lg border bg-card">
                    {selectedJobOrder ? detailPaneContent : listPaneContent}
                </div>
            ) : (
                <ResizablePanelGroup
                    direction="horizontal"
                    className="h-full max-h-[calc(100vh-theme(spacing.40))] w-full rounded-lg border"
                >
                    <ResizablePanel defaultSize={30} minSize={25}>
                        {listPaneContent}
                    </ResizablePanel>
                    <ResizableHandle withHandle />
                    <ResizablePanel defaultSize={70}>
                        {detailPaneContent}
                    </ResizablePanel>
                </ResizablePanelGroup>
            )}

            <Dialog open={isJobOrderDialogOpen} onOpenChange={setIsJobOrderDialogOpen}>
                <DialogContent className="w-[96vw] sm:w-[92vw] md:max-w-4xl lg:max-w-5xl max-h-[92vh] overflow-hidden flex flex-col">
                    <DialogHeader>
                        <DialogTitle>{editingJobOrder?.id ? "Edit Job Order" : "Create New Job Order"}</DialogTitle>
                    </DialogHeader>
                    {editingJobOrder && (
                        <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[70vh] overflow-y-auto pr-4">
                            <div className="space-y-4">
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="job-currency" className="text-right flex items-center justify-end gap-1 font-semibold">
                                        <DollarSign className="h-3.5 w-3.5 text-primary" /> Currency
                                    </Label>
                                    <Select
                                        value={editingJobOrder.currency || currency || 'NGN'}
                                        onValueChange={(value: string) =>
                                            setEditingJobOrder((prev) => ({
                                                ...prev,
                                                currency: value,
                                            }))
                                        }
                                    >
                                        <SelectTrigger id="job-currency" className="col-span-3">
                                            <SelectValue placeholder="Select Currency" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {SUPPORTED_CURRENCIES.map(c => (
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
                                        value={editingJobOrder.type === 'Rental' ? 'Rental' : 'Order'}
                                        onValueChange={(value: 'Order' | 'Rental') =>
                                            setEditingJobOrder((prev) => ({
                                                ...prev,
                                                type: value,
                                                rentalDays: value === 'Rental' ? (prev?.rentalDays || 1) : undefined
                                            }))
                                        }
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
                                {editingJobOrder.type === 'Rental' && (
                                    <RentalPeriodRatePicker
                                        startDate={editingJobOrder.rentalStartDate || undefined}
                                        endDate={editingJobOrder.rentalEndDate || undefined}
                                        rentalDays={editingJobOrder.rentalDays ?? undefined}
                                        ratePerDay={editingJobOrder.rentalRatePerDay ?? undefined}
                                        currency={activeJobCurrency}
                                        onRangeChange={(start, end, days) => {
                                            setEditingJobOrder(prev => prev ? ({
                                                ...prev,
                                                rentalStartDate: start,
                                                rentalEndDate: end,
                                                rentalDays: days,
                                                items: (prev.items || []).map(it => ({
                                                    ...it,
                                                    rentalDays: days > 0 ? days : undefined,
                                                }))
                                            }) : null);
                                        }}
                                        onRateChange={(rate) => {
                                            setEditingJobOrder(prev => {
                                                if (!prev) return null;
                                                const prevRate = prev.rentalRatePerDay || 0;
                                                return {
                                                    ...prev,
                                                    rentalRatePerDay: rate,
                                                    items: (prev.items || []).map(it => ({
                                                        ...it,
                                                        price: it.price === undefined || it.price === 0 || it.price === prevRate ? rate : it.price
                                                    }))
                                                };
                                            });
                                        }}
                                    />
                                )}
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="job-number" className="text-right">Job #</Label>
                                    <div className="col-span-3 flex items-center gap-2">
                                        <Input id="job-number" value={editingJobOrder?.jobOrderNumber || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, jobOrderNumber: e.target.value}))} />
                                        <Button type="button" variant="outline" size="icon" onClick={handleGenerateJobNumber}><RefreshCw className="h-4 w-4" /></Button>
                                    </div>
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <div className="text-right">
                                        <Label htmlFor="customer-name" className="text-right block">Customer</Label>
                                        <div className="flex items-center justify-end gap-1.5 mt-1">
                                            <Switch
                                                id="multi-client-toggle"
                                                checked={isMultiCustomer}
                                                onCheckedChange={setIsMultiCustomer}
                                                className="scale-75"
                                            />
                                            <Label htmlFor="multi-client-toggle" className="text-[10px] text-muted-foreground cursor-pointer whitespace-nowrap">
                                                Multi
                                            </Label>
                                        </div>
                                    </div>
                                    <div className="col-span-3 space-y-2">
                                        <Popover open={customerPopoverOpen} onOpenChange={setCustomerPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className="w-full justify-between"
                                                >
                                                    <span className="truncate">
                                                        {editingJobOrder.customerName || (isMultiCustomer ? "Select clients..." : "Select or create customer...")}
                                                    </span>
                                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                                <Command filter={(value, search) => value.toLowerCase().includes(search.toLowerCase()) ? 1 : 0}>
                                                    <CommandInput 
                                                        placeholder={isMultiCustomer ? "Search or select clients..." : "Search or type to create..."} 
                                                        onValueChange={setNewCustomerName}
                                                    />
                                                    <CommandList>
                                                        <CommandEmpty>
                                                            <Button variant="ghost" className="w-full" onClick={() => setIsNewCustomerDialogOpen(true)}>
                                                                Create "{newCustomerName}"
                                                            </Button>
                                                        </CommandEmpty>
                                                        <CommandGroup>
                                                            {customers.map(c => {
                                                                const currentIds = (editingJobOrder.customerId?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                                                const currentNames = (editingJobOrder.customerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                                                const isSelected = isMultiCustomer
                                                                    ? (currentIds.includes(c.id) || currentNames.some(n => n.toLowerCase() === c.name.toLowerCase()))
                                                                    : (editingJobOrder.customerId === c.id || editingJobOrder.customerName?.trim().toLowerCase() === c.name.trim().toLowerCase());
                                                                return (
                                                                <CommandItem
                                                                    key={c.id}
                                                                    value={c.name}
                                                                    onSelect={() => handleSelectCustomer(c.id)}
                                                                >
                                                                    <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")}/>
                                                                    {c.name}
                                                                </CommandItem>
                                                            )})}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                        {(() => {
                                            const clientList = (editingJobOrder.customerName?.split(',') || []).map(s => s.trim()).filter(Boolean);
                                            if (clientList.length > 1 || (isMultiCustomer && clientList.length > 0)) {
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
                                                                        handleRemoveCustomerByName(cName);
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
                                    <Textarea id="customer-address" value={editingJobOrder?.customerAddress || ''} onChange={(e) => setEditingJobOrder(prev => prev ? ({...prev, customerAddress: e.target.value}) : null)} className="col-span-3" placeholder="Customer address for billing/delivery..." />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="contact-person" className="text-right">Contact Person</Label>
                                    <Input
                                        id="contact-person"
                                        value={editingJobOrder?.contactPerson || ''}
                                        onChange={(e) => setEditingJobOrder(prev => prev ? ({...prev, contactPerson: e.target.value}) : null)}
                                        className="col-span-3"
                                        placeholder="e.g. Engr. Johnson / Mrs. Sarah"
                                    />
                                </div>
                                <div className="border rounded-lg p-3 bg-muted/20 space-y-3">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 divide-y md:divide-y-0 md:divide-x divide-border">
                                        {/* SIDE 1: Customer Request (Pre-Quote Evidence) */}
                                        <div className="space-y-2.5 pr-0 md:pr-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <Mail className="h-4 w-4 text-indigo-600" />
                                                    <div>
                                                        <Label className="text-xs font-semibold text-foreground">Customer Request</Label>
                                                        <p className="text-[10px] text-muted-foreground">Pre-quote inquiry / saved mail</p>
                                                    </div>
                                                </div>
                                                <div>
                                                    <input
                                                        type="file"
                                                        ref={modalRequestFileInputRef}
                                                        className="hidden"
                                                        accept=".pdf,image/*,.doc,.docx,.msg,.eml,.txt"
                                                        onChange={handleModalCustomerRequestUpload}
                                                        multiple
                                                    />
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 text-xs gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                                                        disabled={isUploadingModalRequest}
                                                        onClick={() => modalRequestFileInputRef.current?.click()}
                                                        title="Upload Customer Request (Saved Mail, RFQ, or Inquiry)"
                                                    >
                                                        {isUploadingModalRequest ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-indigo-600" />}
                                                        <span>Upload</span>
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Request file list in modal */}
                                            {(() => {
                                                const reqDocs = (editingJobOrder?.customerRequestDocuments && editingJobOrder.customerRequestDocuments.length > 0)
                                                    ? editingJobOrder.customerRequestDocuments
                                                    : (editingJobOrder?.requestDocuments || []);
                                                return reqDocs.length > 0 ? (
                                                    <div className="space-y-1.5 max-h-[140px] overflow-y-auto">
                                                        {reqDocs.map((doc, idx) => {
                                                            const docPath = typeof doc === 'string' ? doc : doc.path;
                                                            const fileName = (typeof doc === 'object' && doc.name) || docPath.split('/').pop() || `Request ${idx + 1}`;
                                                            return (
                                                                <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                                                                    <span className="truncate max-w-[150px] font-mono text-[11px]" title={fileName}>
                                                                        {fileName}
                                                                    </span>
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 shrink-0"
                                                                        onClick={() => handleRemoveModalCustomerRequest(idx)}
                                                                        title="Remove this request document"
                                                                    >
                                                                        <Trash2 className="h-3 w-3" />
                                                                    </Button>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <p className="text-[11px] text-muted-foreground p-2 border border-dashed rounded bg-background/50 text-center">
                                                        No request attached. Upload saved email, RFQ, or message to prove customer asked for quote.
                                                    </p>
                                                );
                                            })()}
                                        </div>

                                        {/* SIDE 2: Customer Purchase Order (PO) */}
                                        <div className="space-y-2.5 pt-3 md:pt-0 pl-0 md:pl-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <FileCheck className="h-4 w-4 text-sky-600" />
                                                    <div>
                                                        <Label className="text-xs font-semibold text-foreground">Customer PO</Label>
                                                        <p className="text-[10px] text-muted-foreground">PO No(s) & client PO file</p>
                                                    </div>
                                                </div>
                                                <div>
                                                    <input
                                                        type="file"
                                                        ref={modalPoFileInputRef}
                                                        className="hidden"
                                                        accept=".pdf,image/*,.doc,.docx"
                                                        onChange={handleModalPoUpload}
                                                        multiple
                                                    />
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 text-xs gap-1"
                                                        disabled={isUploadingModalPo}
                                                        onClick={() => modalPoFileInputRef.current?.click()}
                                                        title="Attach Client PO Document"
                                                    >
                                                        {isUploadingModalPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-sky-600" />}
                                                        <span>Upload</span>
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* PO numbers */}
                                            {(() => {
                                                const rawPOs = (editingJobOrder?.poNumbers && editingJobOrder.poNumbers.length > 0)
                                                    ? editingJobOrder.poNumbers
                                                    : (editingJobOrder?.poNumber 
                                                        ? [{ id: 'po_0', poNumber: editingJobOrder.poNumber, suffix: 'A', percentage: null }]
                                                        : [{ id: 'po_0', poNumber: '', suffix: 'A', percentage: null }]);
                                                
                                                return (
                                                    <div className="space-y-1.5">
                                                        {rawPOs.map((entry, idx) => {
                                                            const suffix = String.fromCharCode(65 + idx);
                                                            return (
                                                                <div key={entry.id || idx} className="flex items-center gap-1.5">
                                                                    <Badge variant="outline" className="h-7 px-1.5 text-[10px] font-mono font-bold bg-muted shrink-0 text-foreground">
                                                                        PO {idx + 1} (-{suffix})
                                                                    </Badge>
                                                                    <Input
                                                                        value={entry.poNumber || ''}
                                                                        onChange={(e) => {
                                                                            const newVal = e.target.value;
                                                                            const updated = rawPOs.map((p, i) => i === idx ? { ...p, poNumber: newVal, suffix } : p);
                                                                            setEditingJobOrder(prev => prev ? ({
                                                                                ...prev,
                                                                                poNumber: updated[0]?.poNumber || '',
                                                                                poNumbers: updated
                                                                            }) : null);
                                                                        }}
                                                                        placeholder={`e.g. ${idx === 0 ? 'PO-9824' : 'PO-' + (9824 + idx)}`}
                                                                        className="flex-1 font-mono text-xs h-7"
                                                                    />
                                                                    {rawPOs.length > 1 && (
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-7 w-7 text-destructive hover:bg-destructive/10 shrink-0"
                                                                            onClick={() => {
                                                                                const updated = rawPOs.filter((_, i) => i !== idx).map((p, i) => ({
                                                                                    ...p,
                                                                                    suffix: String.fromCharCode(65 + i)
                                                                                }));
                                                                                setEditingJobOrder(prev => prev ? ({
                                                                                    ...prev,
                                                                                    poNumber: updated[0]?.poNumber || '',
                                                                                    poNumbers: updated
                                                                                }) : null);
                                                                            }}
                                                                            title="Remove this PO"
                                                                        >
                                                                            <Trash2 className="h-3 w-3" />
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}

                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-6 text-[11px] gap-1 text-primary border-dashed hover:border-primary w-full"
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
                                                                setEditingJobOrder(prev => prev ? ({
                                                                    ...prev,
                                                                    poNumbers: updated
                                                                }) : null);
                                                            }}
                                                        >
                                                            <PlusCircle className="h-3 w-3" />
                                                            <span>Add PO (-{String.fromCharCode(65 + rawPOs.length)})</span>
                                                        </Button>

                                                        {/* Attached PO files in modal */}
                                                        {(editingJobOrder.poDocuments || []).length > 0 && (
                                                            <div className="space-y-1 pt-1 max-h-[100px] overflow-y-auto">
                                                                {(editingJobOrder.poDocuments || []).map((pDoc, pIdx) => {
                                                                    const pDocPath = typeof pDoc === 'string' ? pDoc : pDoc.path;
                                                                    const pFileName = (typeof pDoc === 'object' && pDoc.name) || pDocPath.split('/').pop() || `PO Doc ${pIdx + 1}`;
                                                                    return (
                                                                        <div key={pIdx} className="flex items-center justify-between text-xs p-1 bg-background rounded border">
                                                                            <span className="truncate max-w-[150px] font-mono text-[11px]" title={pFileName}>{pFileName}</span>
                                                                            <Button
                                                                                type="button"
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                className="h-5 px-1 text-xs text-destructive hover:bg-destructive/10"
                                                                                onClick={() => handleRemoveModalPoDocument(pIdx)}
                                                                                title="Remove this PO file"
                                                                            >
                                                                                <Trash2 className="h-3 w-3" />
                                                                            </Button>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                    <Label htmlFor="job-description" className="text-right pt-2">Description</Label>
                                    <Textarea id="job-description" value={editingJobOrder?.description || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, description: e.target.value}))} className="col-span-3" placeholder="Provide a detailed description of the job..." required />
                                </div>
                                <div className="grid grid-cols-4 items-start gap-4 pt-2">
                                    <Label htmlFor="job-remark" className="text-right pt-2">General Remark</Label>
                                    <Textarea id="job-remark" value={editingJobOrder?.generalRemark || ''} onChange={(e) => setEditingJobOrder(prev => ({...prev, generalRemark: e.target.value}))} className="col-span-3" placeholder="Add any general remarks for this job..." />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="date" className="text-right">Date</Label>
                                    <Input
                                        id="date"
                                        type="date"
                                        value={(() => {
                                            if (!editingJobOrder?.date) return '';
                                            const d = new Date(editingJobOrder.date);
                                            return isNaN(d.getTime()) ? '' : format(d, 'yyyy-MM-dd');
                                        })()}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (!val) return;
                                            const d = new Date(val);
                                            if (isNaN(d.getTime())) return;
                                            const newDateStr = d.toISOString();
                                            setEditingJobOrder(prev => {
                                                if (!prev) return null;
                                                const updatedJobNum = !prev.id ? generateNewJobNumber(prev.customerName, newDateStr) : prev.jobOrderNumber;
                                                return { ...prev, date: newDateStr, jobOrderNumber: updatedJobNum };
                                            });
                                        }}
                                        className="col-span-3"
                                    />
                                </div>
                                <div className="grid grid-cols-4 items-center gap-4">
                                    <Label htmlFor="deadline" className="text-right">Deadline</Label>
                                    <Input
                                        id="deadline"
                                        type="date"
                                        value={(() => {
                                            if (!editingJobOrder?.deadline) return '';
                                            const d = new Date(editingJobOrder.deadline);
                                            return isNaN(d.getTime()) ? '' : format(d, 'yyyy-MM-dd');
                                        })()}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (!val) {
                                                setEditingJobOrder(prev => prev ? ({ ...prev, deadline: undefined }) : null);
                                                return;
                                            }
                                            const d = new Date(val);
                                            if (isNaN(d.getTime())) return;
                                            setEditingJobOrder(prev => prev ? ({ ...prev, deadline: d.toISOString() }) : null);
                                        }}
                                        className="col-span-3"
                                    />
                                </div>
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <Label>Items</Label>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                size="sm"
                                                type="button"
                                                variant="outline"
                                                className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800"
                                                onClick={() => setIsInventoryPosOpen(true)}
                                            >
                                                <Store className="h-4 w-4 mr-0 lg:mr-1.5" />
                                                <span className="hidden sm:inline">Pick (POS)</span>
                                            </Button>
                                            <div className="flex items-center space-x-2">
                                                <Switch id="direct-amount-mode" checked={isDirectAmount} onCheckedChange={setIsDirectAmount} />
                                                <Label htmlFor="direct-amount-mode" className="text-sm">Direct Amount</Label>
                                            </div>
                                            {!isDirectAmount && (
                                                <Button size="sm" variant="outline" type="button" onClick={() => handleOpenItemDialog(null)}>
                                                    <PlusCircle className="mr-2 h-4 w-4" /> Add Item
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                    {isDirectAmount ? (
                                        <div className="space-y-2 pt-2">
                                            <Label htmlFor="direct-amount-job">Gross Job Cost ({activeJobSymbol})</Label>
                                            <Input
                                                id="direct-amount-job"
                                                type="number"
                                                step="0.01"
                                                placeholder="Enter gross job cost"
                                                value={calculateJobSubtotal(editingJobOrder) || ''}
                                                onChange={(e) => {
                                                    const gross = parseFloat(e.target.value) || 0;
                                                    let discountAmt = editingJobOrder.discount || 0;
                                                    const discPct = editingJobOrder.discountPercentage;
                                                    if (discPct && discPct > 0) {
                                                        discountAmt = Math.round(((gross * discPct) / 100) * 100) / 100;
                                                    }
                                                    const net = Math.max(0, gross - discountAmt);
                                                    let vatAmt = editingJobOrder.vat || 0;
                                                    const vatPct = editingJobOrder.vatPercentage;
                                                    if (vatPct && vatPct > 0) {
                                                        vatAmt = Math.round(((net * vatPct) / 100) * 100) / 100;
                                                    }
                                                    setEditingJobOrder(prev => prev ? ({
                                                        ...prev,
                                                        items: [{
                                                            id: prev.items?.[0]?.id || uid(),
                                                            serialNumber: '1',
                                                            description: prev.description || 'Direct Amount Entry',
                                                            quantity: 1,
                                                            price: gross,
                                                            remark: 'Direct Amount Entry',
                                                        }],
                                                        discount: discPct ? discountAmt : prev.discount,
                                                        vat: vatPct ? vatAmt : prev.vat,
                                                        finalCost: Math.round((net + vatAmt) * 100) / 100
                                                    }) : null);
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        <>
                                            <div className="rounded-md border min-h-[180px] max-h-[250px] overflow-auto">
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead className="w-12">S/N</TableHead>
                                                            {editingJobHasPartNumber && <TableHead className="w-24 text-xs">Part #</TableHead>}
                                                            <TableHead>Description</TableHead>
                                                            <TableHead className="w-14 text-center">Qty</TableHead>
                                                            {editingJobOrder.type === 'Rental' ? (
                                                                <>
                                                                    <TableHead className="w-28 text-right">Rate / Day ({activeJobSymbol})</TableHead>
                                                                    <TableHead className="w-16 text-center">Days</TableHead>
                                                                    <TableHead className="w-24 text-right">Total ({activeJobSymbol})</TableHead>
                                                                </>
                                                            ) : (
                                                                canViewFinancials && (
                                                                    <>
                                                                        <TableHead className="w-24 text-right">Price ({activeJobSymbol})</TableHead>
                                                                        <TableHead className="w-24 text-right">Total ({activeJobSymbol})</TableHead>
                                                                    </>
                                                                )
                                                            )}
                                                            <TableHead className="text-right w-16">Actions</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {(editingJobOrder.items || []).length > 0 ? (
                                                            (editingJobOrder.items || []).map(item => (
                                                                <TableRow key={item.id}>
                                                                    <TableCell className="text-xs">{item.serialNumber}</TableCell>
                                                                    {editingJobHasPartNumber && <TableCell className="text-xs font-mono text-muted-foreground">{item.partNumber || "—"}</TableCell>}
                                                                    <TableCell className="text-xs font-medium">{item.description}</TableCell>
                                                                    <TableCell className="text-xs text-center">{item.quantity}</TableCell>
                                                                    {editingJobOrder.type === 'Rental' ? (
                                                                        <>
                                                                            <TableCell className="text-right">
                                                                                <Input
                                                                                    type="number"
                                                                                    min="0"
                                                                                    step="0.01"
                                                                                    value={item.price || ''}
                                                                                    onChange={(e) => handleUpdateItemPrice(item.id, parseFloat(e.target.value) || 0)}
                                                                                    placeholder="0.00"
                                                                                    className="h-7 w-24 text-right text-xs ml-auto"
                                                                                />
                                                                            </TableCell>
                                                                            <TableCell className="text-center">
                                                                                <Input
                                                                                    type="number"
                                                                                    min="0"
                                                                                    placeholder="—"
                                                                                    value={item.rentalDays !== undefined && item.rentalDays !== null && item.rentalDays > 0 ? item.rentalDays : (editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0 ? editingJobOrder.rentalDays : '')}
                                                                                    onChange={(e) => handleUpdateItemRentalDays(item.id, e.target.value === '' ? 0 : (parseInt(e.target.value) || 0))}
                                                                                    className="h-7 w-14 text-center text-xs mx-auto"
                                                                                />
                                                                            </TableCell>
                                                                            <TableCell className="text-right text-xs font-semibold">
                                                                                {activeJobSymbol}{((item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? editingJobOrder.rentalDays : 1))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                            </TableCell>
                                                                        </>
                                                                    ) : (
                                                                        canViewFinancials && (
                                                                            <>
                                                                                <TableCell className="text-right text-xs">{activeJobSymbol}{(item.price || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                                                <TableCell className="text-right text-xs font-semibold">{activeJobSymbol}{((item.price || 0) * item.quantity).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</TableCell>
                                                                            </>
                                                                        )
                                                                    )}
                                                                    <TableCell className="text-right">
                                                                        <Button variant="ghost" size="icon" type="button" onClick={() => handleOpenItemDialog(item)}><Edit className="h-4 w-4" /></Button>
                                                                        <Button variant="ghost" size="icon" type="button" onClick={() => handleDeleteItem(item.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                                    </TableCell>
                                                                </TableRow>
                                                            ))
                                                        ) : (
                                                            <TableRow>
                                                                <TableCell colSpan={editingJobOrder.type === 'Rental' ? 7 : (canViewFinancials ? 6 : 4)} className="h-24 text-center text-muted-foreground">No items added yet.</TableCell>
                                                            </TableRow>
                                                        )}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                            {canViewFinancials && (
                                                <div className="space-y-1 text-right text-xs text-muted-foreground pr-2 pt-1">
                                                    {editingJobOrder.type === 'Rental' ? (
                                                        <div>Equipment Rental {(editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? `(${editingJobOrder.rentalDays} day(s))` : '(Daily Rate)'}: {activeJobSymbol}{((editingJobOrder.items || []).length > 0 ? (editingJobOrder.items || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity * ((item.rentalDays && item.rentalDays > 0) ? item.rentalDays : ((editingJobOrder.rentalDays && editingJobOrder.rentalDays > 0) ? editingJobOrder.rentalDays : 1)), 0) : (editingJobOrder.rentalRatePerDay || 0)).toFixed(2)}</div>
                                                    ) : (
                                                        <div>Items Subtotal: {activeJobSymbol}{(editingJobOrder.items || []).reduce((acc, item) => acc + (item.price || 0) * item.quantity, 0).toFixed(2)}</div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>

                                {editingJobOrder.type === 'Rental' && (
                                    <div className="space-y-2 pt-2 border-t">
                                        <div className="flex justify-between items-center">
                                            <Label className="font-semibold text-sm">Other Charges (e.g. LIH, Redress, Mob/Demob)</Label>
                                            <Button size="sm" variant="outline" type="button" onClick={handleAddRentalCharge}>
                                                <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Add Charge
                                            </Button>
                                        </div>
                                        <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[180px] overflow-y-auto bg-muted/10">
                                            {(editingJobOrder.rentalCharges || []).length > 0 ? (
                                                (editingJobOrder.rentalCharges || []).map(charge => (
                                                    <div key={charge.id} className="flex items-center gap-2">
                                                        <Input
                                                            placeholder="Charge Name (e.g. LIH / Replacement Cost)"
                                                            value={charge.name}
                                                            onChange={(e) => handleRentalChargeChange(charge.id, 'name', e.target.value)}
                                                            className="h-8 flex-1 text-xs"
                                                        />
                                                        <Input
                                                            type="number"
                                                            step="0.01"
                                                            placeholder="Amount"
                                                            value={charge.amount || ''}
                                                            onChange={(e) => handleRentalChargeChange(charge.id, 'amount', parseFloat(e.target.value) || 0)}
                                                            className="h-8 w-28 text-xs font-mono"
                                                        />
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-destructive"
                                                            onClick={() => handleRemoveRentalCharge(charge.id)}
                                                            title="Remove Charge"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-xs text-center text-muted-foreground p-2">
                                                    No other charges added. Click &ldquo;Add Charge&rdquo; to input charge name and amount.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {canViewFinancials && (
                                    <>
                                        <div className="bg-muted/30 border rounded-lg p-3 space-y-3">
                                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                                                <span>Gross Subtotal:</span>
                                                <span className="font-semibold text-foreground text-sm font-mono">
                                                    {activeJobSymbol}{calculateJobSubtotal(editingJobOrder).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                                                <div className="space-y-1">
                                                    <div className="flex items-center justify-between">
                                                        <Label className="text-xs flex items-center gap-1">
                                                            <Percent className="h-3 w-3 text-muted-foreground" /> Discount Given (%)
                                                        </Label>
                                                        {editingJobOrder.discountPercentage !== undefined && editingJobOrder.discountPercentage !== null && editingJobOrder.discountPercentage > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={handleRemoveJobDiscountPercentage}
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
                                                        value={editingJobOrder.discountPercentage !== undefined && editingJobOrder.discountPercentage !== null ? editingJobOrder.discountPercentage : ''}
                                                        onChange={(e) => handleJobDiscountPercentageChange(e.target.value)}
                                                        className="h-8 text-xs font-mono"
                                                    />
                                                </div>
                                                <div className="space-y-1">
                                                    <Label className="text-xs">Discount Amount ({activeJobSymbol})</Label>
                                                    <Input
                                                        type="number"
                                                        min="0"
                                                        step="0.01"
                                                        placeholder="0.00"
                                                        value={editingJobOrder.discount !== undefined && editingJobOrder.discount !== null ? editingJobOrder.discount : ''}
                                                        onChange={(e) => handleJobDiscountAmountChange(e.target.value)}
                                                        className="h-8 text-xs font-mono"
                                                    />
                                                </div>
                                            </div>
                                            <div className="space-y-2 pt-1 border-t">
                                                {taxes.length > 0 && (
                                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                                                        <span className="text-[11px] font-medium text-muted-foreground">Apply Tax from Settings:</span>
                                                        <div className="flex flex-wrap items-center gap-3">
                                                            {taxes.map(defTax => {
                                                                const isVatType = defTax.name.toLowerCase().includes('vat');
                                                                const isApplied = isVatType
                                                                    ? (editingJobOrder.vatPercentage !== undefined &&
                                                                       editingJobOrder.vatPercentage !== null &&
                                                                       Math.abs(editingJobOrder.vatPercentage - defTax.rate) < 0.01)
                                                                    : (editingJobOrder.otherTaxes || []).some(
                                                                       t => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase()
                                                                    );
                                                                const taxLabel = defTax.name.includes(`${defTax.rate}%`) ? defTax.name : `${defTax.name} (${defTax.rate}%)`;
                                                                return (
                                                                    <div key={defTax.id} className="flex items-center space-x-1.5">
                                                                        <Checkbox
                                                                            id={`job-form-tax-${defTax.id}`}
                                                                            checked={isApplied}
                                                                            onCheckedChange={(checked) => {
                                                                                if (isVatType) {
                                                                                    handleJobVatPercentageChange(checked ? String(defTax.rate) : '');
                                                                                } else {
                                                                                    if (checked) {
                                                                                        handleAddOtherTax(defTax);
                                                                                    } else {
                                                                                        const existing = (editingJobOrder.otherTaxes || []).find(
                                                                                            t => t.id === defTax.id || t.name.toLowerCase() === defTax.name.toLowerCase()
                                                                                        );
                                                                                        if (existing) handleRemoveOtherTax(existing.id);
                                                                                    }
                                                                                }
                                                                            }}
                                                                        />
                                                                        <Label
                                                                            htmlFor={`job-form-tax-${defTax.id}`}
                                                                            className="text-xs font-medium text-primary cursor-pointer"
                                                                        >
                                                                            {taxLabel}
                                                                        </Label>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="grid grid-cols-2 gap-3">
                                                    <div className="space-y-1">
                                                        <div className="flex items-center justify-between">
                                                            <Label className="text-xs flex items-center gap-1">
                                                                <Percent className="h-3 w-3 text-muted-foreground" /> VAT Rate (%)
                                                            </Label>
                                                            {(editingJobOrder.vatPercentage || editingJobOrder.vat) ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleJobVatPercentageChange('')}
                                                                    className="text-[10px] text-destructive hover:underline"
                                                                >
                                                                    Clear VAT
                                                                </button>
                                                            ) : null}
                                                        </div>
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            max="100"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                            value={editingJobOrder.vatPercentage !== undefined && editingJobOrder.vatPercentage !== null ? editingJobOrder.vatPercentage : ''}
                                                            onChange={(e) => handleJobVatPercentageChange(e.target.value)}
                                                            className="h-8 text-xs font-mono"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <Label className="text-xs">VAT Amount ({activeJobSymbol})</Label>
                                                        <Input
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                            value={editingJobOrder.vat !== undefined && editingJobOrder.vat !== null ? editingJobOrder.vat : ''}
                                                            onChange={(e) => handleJobVatAmountChange(e.target.value)}
                                                            className="h-8 text-xs font-mono"
                                                        />
                                                    </div>
                                                </div>

                                                {/* Other Taxes (e.g. WHT, NCD, etc.) */}
                                                {(editingJobOrder.otherTaxes || []).map((tax) => (
                                                    <div key={tax.id} className="p-2 rounded-md border bg-muted/20 space-y-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex items-center gap-1.5 flex-1 max-w-[200px]">
                                                                <Label className="text-[11px] text-muted-foreground shrink-0 font-medium">Tax Name:</Label>
                                                                <Input
                                                                    value={tax.name}
                                                                    onChange={(e) => handleOtherTaxChange(tax.id, 'name', e.target.value)}
                                                                    placeholder="e.g. WHT, NCD"
                                                                    className="h-6 text-xs px-2 py-0 font-medium bg-background"
                                                                />
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveOtherTax(tax.id)}
                                                                className="text-[10px] text-destructive hover:underline flex items-center gap-1"
                                                            >
                                                                <Trash2 className="h-3 w-3" /> Remove Tax
                                                            </button>
                                                        </div>
                                                        <div className="grid grid-cols-2 gap-3">
                                                            <div className="space-y-1">
                                                                <Label className="text-xs flex items-center gap-1">
                                                                    <Percent className="h-3 w-3 text-muted-foreground" /> {tax.name || 'Tax'} Rate (%)
                                                                </Label>
                                                                <Input
                                                                    type="number"
                                                                    min="0"
                                                                    max="100"
                                                                    step="0.01"
                                                                    placeholder="0.00"
                                                                    value={tax.rate !== undefined && tax.rate !== null ? tax.rate : ''}
                                                                    onChange={(e) => handleOtherTaxChange(tax.id, 'rate', e.target.value)}
                                                                    className="h-8 text-xs font-mono bg-background"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <Label className="text-xs">{tax.name || 'Tax'} Amount ({activeJobSymbol})</Label>
                                                                <Input
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    placeholder="0.00"
                                                                    value={tax.amount !== undefined && tax.amount !== null ? tax.amount : ''}
                                                                    onChange={(e) => handleOtherTaxChange(tax.id, 'amount', e.target.value)}
                                                                    className="h-8 text-xs font-mono bg-background"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}

                                                <div className="flex items-center justify-between pt-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAddOtherTax()}
                                                        className="text-xs text-primary hover:underline font-medium flex items-center gap-1"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" /> Add Other Tax (WHT, NCD, etc.)
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                                                <span>Net Job Total:</span>
                                                <span className="text-base text-primary font-mono">
                                                    {activeJobSymbol}{(editingJobOrder.finalCost !== undefined && editingJobOrder.finalCost !== null 
                                                        ? editingJobOrder.finalCost 
                                                        : Math.max(0, calculateJobSubtotal(editingJobOrder) - (editingJobOrder.discount || 0) + (editingJobOrder.vat || 0) + ((editingJobOrder.otherTaxes || []).reduce((acc, t) => acc + (t.amount || 0), 0)))
                                                    ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>

                                        <Separator />

                                        <div className="space-y-2">
                                            <Label htmlFor="payment-status">Payment Status</Label>
                                    <Select
                                        value={editingJobOrder.paymentStatus}
                                        onValueChange={(value: PaymentStatus) => handleJobPaymentStatusChange(value)}
                                    >
                                        <SelectTrigger id="payment-status">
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
                                        <Label>Payment History</Label>
                                        <Button size="sm" variant="outline" type="button" onClick={handleAddPayment}>
                                            <PlusCircle className="mr-2 h-4 w-4"/> Add Payment
                                        </Button>
                                    </div>
                                    <div className="space-y-2 rounded-md border p-2 min-h-[60px] max-h-[160px] overflow-y-auto">
                                        {(editingJobOrder.payments || []).length > 0 ? (
                                            (editingJobOrder.payments || []).map(p => (
                                                <div key={p.id} className="flex items-center gap-2">
                                                    <Input
                                                        type="date"
                                                        value={(() => {
                                                            if (!p.date) return '';
                                                            const d = new Date(p.date);
                                                            return isNaN(d.getTime()) ? '' : format(d, 'yyyy-MM-dd');
                                                        })()}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            if (!val) return;
                                                            const d = new Date(val);
                                                            if (isNaN(d.getTime())) return;
                                                            handlePaymentChange(p.id, 'date', d.toISOString());
                                                        }}
                                                        className="h-8"
                                                    />
                                                    <Input type="number" placeholder="Enter partial amount..." value={p.amount === 0 ? '' : p.amount} onChange={(e) => handlePaymentChange(p.id, 'amount', parseFloat(e.target.value) || 0)} className="h-8" />
                                                    <Select value={p.method} onValueChange={(value) => handlePaymentChange(p.id, 'method', value)}>
                                                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                                                        <SelectContent>
                                                            {paymentTypes.map(pt => <SelectItem key={pt.id} value={pt.name}>{pt.name}</SelectItem>)}
                                                        </SelectContent>
                                                    </Select>
                                                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemovePayment(p.id)}><XCircle className="h-4 w-4 text-destructive" /></Button>
                                                </div>
                                            ))
                                        ) : <p className="text-xs text-center text-muted-foreground p-2">No payments recorded.</p>}
                                    </div>
                                </div>
                            </>
                        )}

                                <Separator />

                                {/* Attached Documents / Files */}
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center">
                                        <Label className="font-semibold text-sm flex items-center gap-1.5">
                                            <Paperclip className="h-4 w-4 text-primary" /> Attached Documents / Files
                                        </Label>
                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                type="button"
                                                onClick={() => {
                                                    setJobForUpload(editingJobOrder as JobOrder);
                                                    setIsUploadDialogOpen(true);
                                                }}
                                                className="gap-1 text-xs h-8"
                                                title="Link from File Manager or Upload & File"
                                            >
                                                <FolderUp className="h-3.5 w-3.5 text-primary" />
                                                <span className="hidden sm:inline">File Manager / Link</span>
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                type="button"
                                                onClick={() => jobOrderFileInputRef.current?.click()}
                                                disabled={isUploadingJobOrderDoc}
                                                className="gap-1 text-xs h-8"
                                                title="Attach Local File"
                                            >
                                                {isUploadingJobOrderDoc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                                                <span className="hidden sm:inline">{isUploadingJobOrderDoc ? "Uploading..." : "Attach File"}</span>
                                            </Button>
                                        </div>
                                        <input
                                            type="file"
                                            ref={jobOrderFileInputRef}
                                            onChange={handleJobOrderFileUpload}
                                            multiple
                                            className="hidden"
                                        />
                                    </div>
                                    <div className="space-y-1.5 rounded-md border p-2 min-h-[50px] max-h-[140px] overflow-y-auto bg-muted/20">
                                        {(editingJobOrder.requestDocuments || []).length > 0 ? (
                                            (editingJobOrder.requestDocuments || []).map((doc, idx) => (
                                                <div key={idx} className="flex items-center justify-between text-xs p-1.5 bg-background rounded border">
                                                    <span className="truncate max-w-[280px] font-mono">
                                                        {typeof doc === 'string' ? (doc as string).split("/").pop() : doc.path.split("/").pop()}
                                                    </span>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 gap-1 shrink-0"
                                                        onClick={() => handleRemoveJobOrderDocument(idx)}
                                                        title="Unlink this document from job order"
                                                    >
                                                        <Unlink className="h-3 w-3" />
                                                        <span className="hidden sm:inline">Unlink</span>
                                                    </Button>
                                                </div>
                                            ))
                                        ) : (
                                            <p className="text-[11px] text-center text-muted-foreground p-2">
                                                No documents attached. You can attach drawings, customer PO, delivery notes, or job photos.
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsJobOrderDialogOpen(false)}>Cancel</Button>
                            <Button onClick={handleSaveJobOrder}>Save Job Order</Button>
                        </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

             <Dialog open={isItemDialogOpen} onOpenChange={setIsItemDialogOpen}>
                <DialogContent className="w-[95vw] sm:max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden shadow-2xl">
                    <DialogHeader className="p-4 sm:p-5 pb-3 border-b shrink-0 bg-muted/10 pr-24">
                        <div className="flex justify-between items-center gap-2">
                            <DialogTitle className="text-base font-semibold">{editingItem && editingJobOrder?.items?.some(i => i.id === editingItem.id) ? "Edit Item" : "Add New Item"}</DialogTitle>
                             <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    type="button"
                                    onClick={() => {
                                        setIsItemDialogOpen(false);
                                        setIsSheetModalOpen(true);
                                    }}
                                    className="bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 text-xs gap-1.5 h-8 px-2.5"
                                    title="Open Spreadsheet Sheet to paste multiple items"
                                >
                                    <FileSpreadsheet className="h-3.5 w-3.5" /> Sheet (Paste)
                                </Button>
                                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={handleExportTemplate}><Download className="mr-1.5 h-3.5 w-3.5" /> Template</Button>
                                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => fileInputRef.current?.click()}><Import className="mr-1.5 h-3.5 w-3.5" /> Import</Button>
                                <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleImportItems} />
                            </div>
                        </div>
                    </DialogHeader>
                    {editingItem && (
                    <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                        <div className="flex items-center space-x-4 bg-muted/20 p-2.5 rounded-md border text-sm">
                          <label className="flex items-center gap-2 cursor-pointer font-medium">
                              <input type="radio" id="from-inventory-job" name="item-source-job" checked={!isManualItem} onChange={() => handleSetManualItem(false)} />
                              <span>Select from Inventory</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer font-medium">
                              <input type="radio" id="manual-job" name="item-source-job" checked={isManualItem} onChange={() => handleSetManualItem(true)} />
                              <span>Add Manually</span>
                          </label>
                       </div>

                      {!isManualItem ? (
                          <div className="space-y-2">
                              <Label>Inventory Item</Label>
                               <Popover open={inventoryPopoverOpen} onOpenChange={setInventoryPopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={inventoryPopoverOpen}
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
                                                                            onClick={() => handleInventoryItemSelect(item)}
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
                                <div className="space-y-2 pt-1">
                                    <Label htmlFor="item-part-no-inv" className="flex items-center gap-1.5 text-xs">
                                        Part Number <span className="text-[11px] text-muted-foreground font-normal">(Optional)</span>
                                    </Label>
                                    <Input
                                        id="item-part-no-inv"
                                        placeholder="e.g. PN-45920 or OEM-012"
                                        value={editingItem?.partNumber || ''}
                                        onChange={(e) => setEditingItem(prev => prev ? { ...prev, partNumber: e.target.value } : null)}
                                        className="h-8 text-xs"
                                    />
                                </div>
                          </div>
                      ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="item-sn">S/N</Label>
                                    <Input id="item-sn" value={editingItem?.serialNumber || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, serialNumber: e.target.value} : null)} />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="item-part-no" className="flex items-center gap-1.5">
                                        Part Number <span className="text-[11px] text-muted-foreground font-normal">(Optional)</span>
                                    </Label>
                                    <Input
                                        id="item-part-no"
                                        placeholder="e.g. PN-45920 or OEM-012"
                                        value={editingItem?.partNumber || ''}
                                        onChange={(e) => setEditingItem(prev => prev ? { ...prev, partNumber: e.target.value } : null)}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="item-desc">Equipment Description</Label>
                                <Textarea id="item-desc" rows={2} value={editingItem?.description || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, description: e.target.value} : null)} required />
                                {matchingCatalogSuggestions.length > 0 && (
                                    <div className="p-2 border rounded-md bg-muted/30 space-y-1 mt-1 max-h-32 overflow-y-auto">
                                        <span className="text-[10px] text-muted-foreground uppercase font-semibold flex items-center gap-1">
                                            <Database className="h-3 w-3 text-indigo-600" />
                                            Data Center Suggestions (Click to fill description):
                                        </span>
                                        <div className="flex flex-wrap gap-1">
                                            {matchingCatalogSuggestions.map((sug) => (
                                                <button
                                                    key={sug.id}
                                                    type="button"
                                                    onClick={() => setEditingItem(prev => prev ? { ...prev, description: sug.displayName } : null)}
                                                    className="text-xs px-2 py-0.5 rounded border bg-card hover:bg-indigo-50 hover:border-indigo-400 dark:hover:bg-indigo-950 text-left transition-colors font-medium truncate max-w-full"
                                                >
                                                    {sug.displayName}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                      )}
                        <div className={cn("grid gap-4", 
                            editingJobOrder?.type === 'Rental' 
                                ? (canViewFinancials || isManualItem ? "grid-cols-3" : "grid-cols-2")
                                : (canViewFinancials || isManualItem ? "grid-cols-2" : "grid-cols-1")
                        )}>
                            <div className="space-y-2">
                                <Label htmlFor="item-qty">Quantity</Label>
                                <Input id="item-qty" type="number" min="1" value={editingItem?.quantity || 1} onChange={(e) => setEditingItem(prev => prev ? {...prev, quantity: parseInt(e.target.value) || 1} : null)} />
                            </div>
                            {editingJobOrder?.type === 'Rental' && (
                                <div className="space-y-2">
                                    <Label htmlFor="item-days">Rental Days</Label>
                                    <Input
                                        id="item-days"
                                        type="number"
                                        min="0"
                                        placeholder="Blank / Open"
                                        value={editingItem?.rentalDays !== undefined && editingItem?.rentalDays !== null && editingItem.rentalDays > 0 ? editingItem.rentalDays : ''}
                                        onChange={(e) => setEditingItem(prev => prev ? {...prev, rentalDays: e.target.value === '' ? undefined : (parseInt(e.target.value) || undefined)} : null)}
                                    />
                                </div>
                            )}
                            {(canViewFinancials || isManualItem || editingJobOrder?.type === 'Rental') && (
                                <div className="space-y-2">
                                    <Label htmlFor="item-price">{editingJobOrder?.type === 'Rental' ? `Rate / Day (${activeJobSymbol})` : `Price (${activeJobSymbol})`}</Label>
                                    <Input
                                        id="item-price"
                                        type="number"
                                        step="0.01"
                                        value={editingItem?.price || 0}
                                        onChange={(e) => setEditingItem(prev => prev ? {...prev, price: parseFloat(e.target.value) || 0} : null)}
                                        disabled={!isManualItem && editingJobOrder?.type !== 'Rental'}
                                    />

                                </div>
                            )}
                        </div>

                        {/* Data Center Multi-Price Suggestions */}
                        {itemPriceSuggestions && itemPriceSuggestions.allClientPrices.length > 0 && (
                            <div className="p-3 rounded-lg border border-indigo-200/80 bg-indigo-50/40 dark:bg-indigo-950/20 dark:border-indigo-900/60 space-y-2 mt-1">
                                <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-semibold text-indigo-900 dark:text-indigo-300 flex items-center gap-1.5">
                                        <Database className="h-3.5 w-3.5 text-indigo-600" />
                                        Data Center Pricing Intelligence
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">Click a rate to apply</span>
                                </div>

                                {/* Specific price charged to currently selected client */}
                                {itemPriceSuggestions.clientSpecificPrice && (
                                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-md flex items-center justify-between text-xs">
                                        <div className="space-y-0.5">
                                            <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-semibold block">
                                                Last rate for this client ({itemPriceSuggestions.clientSpecificPrice.clientName}):
                                            </span>
                                            <span className="font-mono font-bold text-xs text-emerald-900 dark:text-emerald-200">
                                                {itemPriceSuggestions.clientSpecificPrice.currency} {itemPriceSuggestions.clientSpecificPrice.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                                            onClick={() => setEditingItem(prev => prev ? { ...prev, price: itemPriceSuggestions.clientSpecificPrice!.price } : null)}
                                        >
                                            Apply Rate
                                        </Button>
                                    </div>
                                )}

                                {/* Breakdown across all other clients */}
                                {itemPriceSuggestions.allClientPrices.length > 0 && (
                                    <div className="space-y-1">
                                        <span className="text-[10px] text-muted-foreground uppercase font-semibold block">
                                            Rates Charged to Other Clients:
                                        </span>
                                        <div className="flex flex-wrap gap-1.5">
                                            {itemPriceSuggestions.allClientPrices.slice(0, 4).map((cp, idx) => {
                                                const isCurrentPrice = editingItem?.price === cp.price;
                                                return (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        onClick={() => setEditingItem(prev => prev ? { ...prev, price: cp.price } : null)}
                                                        className={cn(
                                                            "text-[11px] font-mono px-2.5 py-1 rounded border text-left transition-colors flex items-center gap-1.5",
                                                            isCurrentPrice
                                                                ? "bg-emerald-100/80 border-emerald-400 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-400 font-bold"
                                                                : "bg-card hover:bg-indigo-50 hover:border-indigo-400 dark:hover:bg-indigo-950"
                                                        )}
                                                        title={`Click to set unit price to ${cp.currency} ${cp.price.toLocaleString()}`}
                                                    >
                                                        <span className="font-semibold text-foreground truncate max-w-[150px]">{cp.clientName}:</span>
                                                        <span className="font-bold text-emerald-700 dark:text-emerald-400">{cp.currency} {cp.price.toLocaleString()}</span>
                                                        {isCurrentPrice && <span className="text-[9px] bg-emerald-600 text-white px-1 rounded font-sans font-medium">Applied</span>}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label htmlFor="item-remark">Remark</Label>
                            <Textarea id="item-remark" rows={2} value={editingItem?.remark || ''} onChange={(e) => setEditingItem(prev => prev ? {...prev, remark: e.target.value} : null)} />
                        </div>
                    </div>
                    )}
                    <DialogFooter className="p-4 border-t bg-muted/20 shrink-0 flex items-center justify-end gap-2">
                        <Button variant="outline" onClick={() => setIsItemDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveItem}>Save Item</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Modal for Job Order */}
            <AlertDialog open={!!jobOrderToDelete} onOpenChange={(open) => { if (!open) setJobOrderToDelete(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <div className="flex items-center gap-2 text-destructive">
                            <AlertTriangle className="h-5 w-5" />
                            <AlertDialogTitle>Move Job Order to Deleted Log?</AlertDialogTitle>
                        </div>
                        <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
                            <p>
                                Are you sure you want to delete Job Order <span className="font-semibold text-foreground">#{jobOrderToDelete?.jobOrderNumber}</span> for <span className="font-semibold text-foreground">{jobOrderToDelete?.customerName}</span>?
                            </p>
                            <p className="text-xs bg-muted/60 p-2.5 rounded border border-border">
                                <strong>Safety Notice:</strong> This job order will be moved to the <strong>Deleted Log</strong>. You can review, audit, or restore it at any time from the Deleted Log history.
                            </p>
                        </div>
          </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setJobOrderToDelete(null)}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-destructive hover:bg-destructive/90 text-white font-medium"
                            onClick={async () => {
                                if (jobOrderToDelete) {
                                    const job = jobOrderToDelete;
                                    setJobOrderToDelete(null);
                                    await handleDeleteJobOrder(job);
                                }
                            }}
                        >
                            Confirm Delete (Move to Deleted Log)
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <DocumentUploadDialog
                isOpen={isUploadDialogOpen}
                onOpenChange={setIsUploadDialogOpen}
                jobOrder={jobForUpload}
                onUploadComplete={handleUploadComplete}
                onUnlinkComplete={handleUnlinkComplete}
            />

            <SignedWaybillUploadDialog
                isOpen={isSignedWaybillDialogOpen}
                onClose={() => {
                    setIsSignedWaybillDialogOpen(false);
                    setSignedWaybillTargetRec(null);
                }}
                jobOrder={(isPrintDialogOpen && documentToPrint?.jobOrder?.id
                    ? jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || documentToPrint.jobOrder
                    : selectedJobOrder) || selectedJobOrder}
                initialTargetWaybill={signedWaybillTargetRec}
                businessId={loggedInUser?.businessId}
                loggedInUserName={loggedInUser?.name}
                onJobOrderUpdated={(updated) => {
                    setJobOrders(prev => prev.map(j => j.id === updated.id ? updated : j));
                    setSelectedJobOrder(prev => prev && prev.id === updated.id ? updated : prev);
                    setWaybillJobOrder(prev => prev && prev.id === updated.id ? updated : prev);
                    setDocumentToPrint(prev => prev && prev.jobOrder.id === updated.id ? {
                        ...prev,
                        jobOrder: {
                            ...prev.jobOrder,
                            signedWaybillDocuments: updated.signedWaybillDocuments,
                            generatedHistory: updated.generatedHistory,
                            movements: updated.movements,
                            status: updated.status,
                        },
                    } : prev);
                }}
                onPreviewDocument={handlePreviewDocument}
                onPreviewDocuments={handlePreviewMultipleDocuments}
            />

            {/* In-App Multi-File Document Preview Modal */}
            <MultiDocumentPreviewModal
                isOpen={isDocPreviewOpen}
                onOpenChange={setIsDocPreviewOpen}
                files={previewFiles}
                initialIndex={previewFileIndex}
                zIndexClassName="z-[90]"
            />
            
             <Dialog open={requestDetailsOpen} onOpenChange={setRequestDetailsOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between pr-4">
                            <span>Request Details</span>
                            {selectedRequest && (
                                <Badge variant="outline" className={cn("text-xs font-medium",
                                    selectedRequest.status === 'Approved' ? 'border-green-500 text-green-700 bg-green-50 dark:bg-green-950/40' :
                                    selectedRequest.status === 'Completed' ? 'border-blue-500 text-blue-700 bg-blue-50 dark:bg-blue-950/40' :
                                    'border-amber-500 text-amber-700 bg-amber-50 dark:bg-amber-950/40'
                                )}>
                                    {selectedRequest.status}
                                </Badge>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            PO: {selectedRequest?.purchaseOrderNumber ? `#${selectedRequest.purchaseOrderNumber}` : (selectedRequest?.id ? `#${selectedRequest.id.substring(0, 7)}` : 'N/A')} • Requested by {selectedRequest?.requesterName} on {selectedRequest ? format(new Date(selectedRequest.date), 'MMM d, yyyy') : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-2 space-y-4">
                        {selectedRequest?.description && (
                            <p className="text-sm text-muted-foreground p-2.5 bg-muted/40 rounded-md border">{selectedRequest.description}</p>
                        )}
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Item / Description</TableHead>
                                    <TableHead className="text-right">Qty</TableHead>
                                    <TableHead className="text-center">Utilized / Returned</TableHead>
                                    {canViewFinancials && <TableHead className="text-right">Unit Price</TableHead>}
                                    {canViewFinancials && <TableHead className="text-right">Total Cost</TableHead>}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {selectedRequest?.items.map(item => {
                                    let unitPrice = (typeof item.price === 'number' && item.price > 0) ? item.price : 0;
                                    if (unitPrice <= 0 && inventory && inventory.length > 0) {
                                        const matchedInv = inventory.find(i =>
                                            (item.inventoryItemId && i.id === item.inventoryItemId) ||
                                            (item.name && i.name?.trim().toLowerCase() === item.name?.trim().toLowerCase())
                                        );
                                        if (matchedInv && typeof matchedInv.price === 'number') {
                                            unitPrice = matchedInv.price;
                                        }
                                    }
                                    const qty = (typeof item.utilizedQuantity === 'number' && item.utilizedQuantity >= 0)
                                        ? item.utilizedQuantity
                                        : (item.quantity || 1);
                                    const lineTotal = unitPrice * qty;

                                    return (
                                        <TableRow key={item.id}>
                                            <TableCell className="font-medium">{item.name}</TableCell>
                                            <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                                            <TableCell className="text-center">
                                                {item.utilizedQuantity !== undefined ? (
                                                    <span className="font-mono text-xs font-medium text-blue-600 dark:text-blue-400">
                                                        {item.utilizedQuantity} used {item.quantity > item.utilizedQuantity ? `(${item.quantity - item.utilizedQuantity} returned)` : ''}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground italic">
                                                        Full ({item.quantity})
                                                    </span>
                                                )}
                                            </TableCell>
                                            {canViewFinancials && (
                                                <TableCell className="text-right font-mono text-xs">
                                                    {currency}{unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </TableCell>
                                            )}
                                            {canViewFinancials && (
                                                <TableCell className="text-right font-mono font-medium text-xs">
                                                    {currency}{lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>

                        {canViewFinancials && selectedRequest && (
                            <div className="flex justify-between items-center pt-2 border-t text-sm font-semibold">
                                <span>Request Cost / Valuation:</span>
                                <span className="font-mono text-base text-primary">
                                    {currency}{(selectedRequest.usedCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                        )}

                        <div className="flex items-center justify-between p-2.5 bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-md text-xs text-blue-800 dark:text-blue-300">
                            <span>Usage auditing and unused stock returns are tracked in the Usage Inspection module.</span>
                            <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-700 hover:text-blue-900 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40" onClick={() => { setRequestDetailsOpen(false); router.push('/usage-inspection'); }}>
                                Open Usage Inspection
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {selectedJobOrder && (
                <JobOrderFulfillmentCompanion
                    isOpen={isFulfillmentCompanionOpen}
                    onClose={() => setIsFulfillmentCompanionOpen(false)}
                    jobOrder={selectedJobOrder}
                    loggedInUser={loggedInUser}
                    isAdmin={isAdmin}
                    onOpenUploadDialog={(category) => {
                        setJobForUpload(selectedJobOrder);
                        setIsUploadDialogOpen(true);
                    }}
                    onOpenPrintDialog={(type) => {
                        handleOpenPrintDialog(type);
                    }}
                    onOpenWaybillDialog={() => {
                        handleOpenWaybillDialog(selectedJobOrder);
                    }}
                    onMoveToWorkshop={() => {
                        setJobReviewModal({ jobOrder: selectedJobOrder, mode: 'authorize_to_workshop' });
                    }}
                    onOpenPoBypassDialog={() => {
                        handleOpenPoBypassDialog(selectedJobOrder);
                    }}
                    onNavigateToJobFolder={navigateToJobOrderFolder}
                />
            )}

            <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                <DialogContent className="w-[96vw] sm:w-[94vw] md:max-w-5xl lg:max-w-6xl xl:max-w-7xl h-[92vh] max-h-[96vh] flex flex-col p-3 sm:p-5 md:p-6 overflow-hidden">
                    <DialogHeader className="shrink-0 pb-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <DialogTitle className="flex items-center gap-2 flex-wrap text-base">
                                <span>Print Preview: {documentToPrint?.type}</span>
                                {activeHistoryRecord && (
                                    <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300 text-xs font-medium">
                                        Historical Snapshot • {format(new Date(activeHistoryRecord.date), "MMM d, yyyy h:mm a")}
                                    </Badge>
                                )}
                            </DialogTitle>

                            {!activeHistoryRecord && documentToPrint?.jobOrder && (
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
                        <DialogDescription className="text-xs">
                            {activeHistoryRecord
                                ? `Viewing saved ${activeHistoryRecord.type} snapshot generated on ${format(new Date(activeHistoryRecord.date), "MMMM d, yyyy 'at' h:mm a")} (${activeHistoryRecord.items.length} of ${activeHistoryRecord.totalItemsInJob || (documentToPrint?.jobOrder?.items || []).length} items). You can re-download it as PDF or Excel.`
                                : "Review the document before saving to Generated History, printing, or downloading."}
                        </DialogDescription>
                    </DialogHeader>
                    
                    <div className="flex-1 min-h-0 flex flex-col gap-3">
                        {/* Top 50%: Scrollable Configuration Options (Document Currency down through Select Items) */}
                        <div className="h-1/2 min-h-0 overflow-y-auto pr-2 border rounded-md p-3.5 bg-muted/10 space-y-3.5">
                            {/* Document Preview Companion Walkthrough */}
                            {isCompanionOpen && documentToPrint?.jobOrder && (
                                <DocumentPreviewCompanion
                                    isOpen={isCompanionOpen}
                                    onClose={() => setIsCompanionOpen(false)}
                                    documentType={documentToPrint.type}
                                    jobOrder={documentToPrint.jobOrder}
                                    selectedPrintCurrency={selectedPrintCurrency || documentToPrint.jobOrder.currency || currency || 'NGN'}
                                    onCurrencyChange={handleCompanionUpdateCurrency}
                                    customInvoiceNumber={customInvoiceNumber}
                                    onCustomInvoiceNumberChange={setCustomInvoiceNumber}
                                    customContactPerson={customContactPerson}
                                    onContactPersonChange={handleCompanionUpdateContactPerson}
                                    hidePrices={hidePricesInQuote}
                                    onHidePricesChange={setHidePricesInQuote}
                                    headerStyle={printHeaderStyle}
                                    hasHeaderBanner={Boolean(businessProfile?.headerBannerUrl)}
                                    onHeaderStyleChange={setPrintHeaderStyle}
                                    users={users}
                                    loggedInUser={loggedInUser}
                                    initiatorName={initiatorName}
                                    onInitiatorChange={(name, email, portfolio) => {
                                        setInitiatorName(name);
                                        setInitiatorEmail(email);
                                        setInitiatorPortfolio(portfolio);
                                    }}
                                    authorizedSignatory={authorizedSignatory}
                                    authorizedSignatoryTitle={authorizedSignatoryTitle}
                                    onAuthorizedSignatoryChange={(name, title) => {
                                        setAuthorizedSignatory(name);
                                        setAuthorizedSignatoryTitle(title);
                                    }}
                                    signerName={signerName}
                                    signerSignatureUrl={signerSignatureUrl}
                                    onSignerChange={(name, signatureUrl) => {
                                        setSignerName(name);
                                        setSignerSignatureUrl(signatureUrl);
                                    }}
                                    customerSignatory={customerSignatory}
                                    onCustomerSignatoryChange={setCustomerSignatory}
                                    items={documentToPrint.jobOrder.items || []}
                                    selectedItems={documentToPrint.items || []}
                                    selectedItemIds={selectedPrintItemIds}
                                    onToggleItem={handleTogglePrintItem}
                                    onSelectAllItems={handleSelectAllPrintItems}
                                    onDeselectAllItems={handleDeselectAllPrintItems}
                                    onItemChange={handleSnapshotItemChange}
                                    onItemDescriptionChange={(itemId, val) => handleSnapshotItemTextChange(itemId, 'description', val)}
                                    currencySymbol={activeJobSymbol}
                                    canViewFinancials={canViewFinancials}
                                    splitPercentage={splitPercentage}
                                    onSplitPercentageChange={setSplitPercentage}
                                    availableTaxes={availablePrintTaxes}
                                    selectedTaxIds={selectedTaxIds}
                                    onToggleTax={handleTogglePrintTax}
                                    onAddCustomTax={(name, rate) => {
                                        const customTax: Tax = {
                                            id: `cpt_${Date.now()}`,
                                            name,
                                            rate,
                                            type: 'Added',
                                            is_default: false,
                                            businessId: loggedInUser?.businessId || '',
                                        };
                                        setCustomPrintTaxes(prev => [...prev, customTax]);
                                        setSelectedTaxIds(prev => new Set([...prev, customTax.id]));
                                    }}
                                    bankAccounts={businessProfile?.bankAccounts || []}
                                    selectedBankIds={selectedBankIds}
                                    onToggleBank={(id, selected) => {
                                        const newSet = new Set(selectedBankIds);
                                        if (selected) newSet.add(id);
                                        else newSet.delete(id);
                                        setSelectedBankIds(newSet);
                                    }}
                                    showSortCode={showSortCode}
                                    onShowSortCodeChange={setShowSortCode}
                                    showSwiftCode={showSwiftCode}
                                    onShowSwiftCodeChange={setShowSwiftCode}
                                    showCorrespondingBank={showCorrespondingBank}
                                    onShowCorrespondingBankChange={setShowCorrespondingBank}
                                    paymentTerms={paymentTerms}
                                    onPaymentTermsChange={setPaymentTerms}
                                    hideInvoicePaymentStatus={hideInvoicePaymentStatus}
                                    onHideInvoicePaymentStatusChange={setHideInvoicePaymentStatus}
                                    isRental={documentToPrint.jobOrder.type === 'Rental'}
                                    hideRentalTotal={hideRentalTotal}
                                    onHideRentalTotalChange={setHideRentalTotal}
                                    invoiceMergeOptions={invoiceMergeOptions}
                                    onInvoiceMergeOptionsChange={setInvoiceMergeOptions}
                                    signedWaybillCount={(() => {
                                        const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                        return getSignedCustomerWaybills(liveJob, selectedWaybillTrancheIds).docs.length;
                                    })()}
                                    selectedWaybillTrancheId={selectedWaybillTrancheIds.length > 0 ? selectedWaybillTrancheIds.join(',') : null}
                                    poDocumentsCount={((jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder).poDocuments || []).length}
                                    requestDocumentsCount={(() => {
                                        const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                        const reqs = (liveJob.customerRequestDocuments && liveJob.customerRequestDocuments.length > 0)
                                            ? liveJob.customerRequestDocuments
                                            : (liveJob.requestDocuments || []);
                                        return reqs.length;
                                    })()}
                                    activePoNumber={activePoNumber}
                                    onPoNumberChange={handleUpdateInvoicePoNumber}
                                    onUploadSignedWaybill={handleOpenSignedWaybillFromPrintPreview}
                                    onUploadPoDocuments={async (files) => {
                                        const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                        await handleUploadPoFromFiles(files, liveJob);
                                    }}
                                    onUploadCustomerRequestDocuments={async (files) => {
                                        const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                        await handleUploadCustomerRequestFromFiles(files, liveJob);
                                    }}
                                    isUploadingPo={isUploadingPo}
                                    isUploadingCustomerRequest={isUploadingCustomerRequest}
                                    onSaveToJobOrder={handleCompanionSaveToJobOrder}
                                    onSaveToHistory={() => handleSaveToHistoryOnly(Boolean(activeHistoryRecord))}
                                    onDownloadPdf={handleGeneratePdf}
                                    onDownloadExcel={handleGenerateExcel}
                                    onPrint={handlePrintDocument}
                                />
                            )}

                            {activeHistoryRecord && (
                                <div className="flex items-center justify-between p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs">
                                    <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                                        <History className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-sm">Editing Historical Snapshot: {activeHistoryRecord.type} #{activeHistoryRecord.documentNumber || activeHistoryRecord.id}</span>
                                                <Badge variant="outline" className="bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border-amber-400 text-[10px]">
                                                    Saved {format(new Date(activeHistoryRecord.date), 'MMM d, yyyy h:mm a')}
                                                </Badge>
                                            </div>
                                            <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                                                Modifying items, rates, quantities, VAT, or discounts here will strictly update this historical snapshot in Generated History without altering your live Job Order.
                                            </p>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={handleUpdateHistoryRecord}
                                        disabled={isSavingHistory}
                                        className="h-7 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shrink-0 shadow-xs"
                                    >
                                        {isSavingHistory ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                        <span>Save Updates to Snapshot</span>
                                    </Button>
                                </div>
                            )}

                            {!isCompanionOpen && !activeHistoryRecord && (
                                <div className="flex items-center justify-between p-2 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/40 text-xs">
                                    <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                                        <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                        <span>Need guidance? The Document Companion walks you through currency, doc #, contact, signatories & items step-by-step.</span>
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
                            {(documentToPrint?.type as string) !== 'Waybill' && (
                                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border bg-muted/40">
                                    <div className="flex items-center gap-2">
                                        <DollarSign className="h-4 w-4 text-primary" />
                                        <Label htmlFor="print-currency-switcher" className="font-semibold text-xs whitespace-nowrap">
                                            Document Currency:
                                        </Label>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <Select 
                                            value={selectedPrintCurrency || documentToPrint?.jobOrder?.currency || currency || 'NGN'} 
                                            onValueChange={(val) => setSelectedPrintCurrency(val)}
                                        >
                                            <SelectTrigger id="print-currency-switcher" className="h-8 text-xs w-[220px] bg-background">
                                                <SelectValue placeholder="Select display currency" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {SUPPORTED_CURRENCIES.map(c => (
                                                    <SelectItem key={c.code} value={c.code}>
                                                        {c.code} ({c.symbol}) - {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {printConversionRate !== 1 && (
                                            <Badge variant="secondary" className="text-[11px] font-normal">
                                                Exchange: 1 {documentToPrint?.jobOrder?.currency || currency} = {printConversionRate < 1 ? printConversionRate.toFixed(4) : printConversionRate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {selectedPrintCurrency}
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            )}

                            {documentToPrint?.type === 'Invoice' && (() => {
                                const jobOrderPOs = getJobOrderPOs(documentToPrint?.jobOrder);
                                if (jobOrderPOs.length === 0) return null;
                                return (
                                    <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg border bg-blue-50/50 dark:bg-blue-950/20 border-blue-200">
                                        <div className="flex items-center gap-2">
                                            <Badge variant="outline" className="bg-blue-100 text-blue-900 border-blue-300 font-bold text-xs">
                                                Client PO
                                            </Badge>
                                            <Label className="font-semibold text-xs whitespace-nowrap">
                                                Select Client PO to Generate / Print:
                                            </Label>
                                        </div>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            {jobOrderPOs.map((po, idx) => {
                                                const isSelected = selectedPoIndex === idx;
                                                const suffix = po.suffix || String.fromCharCode(65 + idx);
                                                return (
                                                    <Button
                                                        key={po.id || idx}
                                                        type="button"
                                                        size="sm"
                                                        variant={isSelected ? "default" : "outline"}
                                                        className={`h-7 px-2.5 text-xs font-mono ${isSelected ? 'bg-blue-700 hover:bg-blue-800 text-white font-bold' : ''}`}
                                                        onClick={() => {
                                                            setSelectedPoIndex(idx);
                                                            setSelectedPoSuffix(suffix);
                                                            setActivePoNumber(po.poNumber);
                                                            const base = documentToPrint?.jobOrder.jobOrderNumber;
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

                            {documentToPrint?.type === 'Invoice' && (() => {
                                const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                const clientDeliveryWbs = getClientDeliveryWaybills(liveJob);
                                if (clientDeliveryWbs.length === 0) return null;
                                return (
                                    <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg border bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <Badge variant="outline" className="bg-emerald-100 text-emerald-900 border-emerald-300 font-bold text-xs">
                                                Delivery Waybills
                                            </Badge>
                                            <Label className="font-semibold text-xs whitespace-nowrap">
                                                Invoice by Client Delivery Tranche:
                                            </Label>
                                            {clientDeliveryWbs.length > 1 && (
                                                <span className="text-[11px] text-muted-foreground">
                                                    (Select 1 or more to combine delivered items)
                                                </span>
                                            )}
                                            {selectedWaybillTrancheIds.length > 1 && (
                                                <Badge className="bg-emerald-700 text-white text-[10px]">
                                                    {selectedWaybillTrancheIds.length} Waybills Selected
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={selectedWaybillTrancheIds.length === 0 ? "default" : "outline"}
                                                className={`h-7 px-2.5 text-xs ${selectedWaybillTrancheIds.length === 0 ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold' : ''}`}
                                                onClick={() => {
                                                    setSelectedWaybillTrancheIds([]);
                                                    setSelectedWaybillTrancheSuffix('');
                                                    setActiveWaybillNumber('');
                                                    setActiveWaybillDate('');
                                                    const origItems = liveJob.items || [];
                                                    const allIds = new Set(origItems.map(it => it.id));
                                                    setSelectedPrintItemIds(allIds);
                                                    setDocumentToPrint(prev => {
                                                        if (!prev) return null;
                                                        return {
                                                            ...prev,
                                                            items: [...origItems],
                                                            jobOrder: {
                                                                ...prev.jobOrder,
                                                                items: [...origItems],
                                                            }
                                                        };
                                                    });
                                                    const base = liveJob.jobOrderNumber || documentToPrint?.jobOrder.jobOrderNumber;
                                                    if (base) {
                                                        if (selectedPoSuffix) {
                                                            setCustomInvoiceNumber(`${base}-${selectedPoSuffix}`);
                                                        } else {
                                                            setCustomInvoiceNumber(base);
                                                        }
                                                    }
                                                }}
                                            >
                                                All Job Items
                                            </Button>
                                            {clientDeliveryWbs.map((wb, idx) => {
                                                const isSelected = selectedWaybillTrancheIds.includes(wb.id);
                                                const suffix = wb.waybillTrancheSuffix || `WB${idx + 1}`;
                                                const wbNum = wb.documentNumber || `WB-${idx + 1}`;
                                                const wbItemsCount = (wb.items || []).length;
                                                const wbDateLabel = (() => {
                                                    try { return format(new Date(wb.date), 'MMM d'); } catch { return ''; }
                                                })();
                                                return (
                                                    <Button
                                                        key={wb.id || idx}
                                                        type="button"
                                                        size="sm"
                                                        variant={isSelected ? "default" : "outline"}
                                                        className={`h-7 px-2.5 text-xs font-mono ${isSelected ? 'bg-emerald-700 hover:bg-emerald-800 text-white font-bold' : ''}`}
                                                        onClick={() => {
                                                            const nextIdsRaw = isSelected
                                                                ? selectedWaybillTrancheIds.filter(id => id !== wb.id)
                                                                : [...selectedWaybillTrancheIds, wb.id];
                                                            const selectedWbs = clientDeliveryWbs.filter(w => nextIdsRaw.includes(w.id));
                                                            const base = liveJob.jobOrderNumber || documentToPrint?.jobOrder.jobOrderNumber;

                                                            if (selectedWbs.length === 0) {
                                                                setSelectedWaybillTrancheIds([]);
                                                                setSelectedWaybillTrancheSuffix('');
                                                                setActiveWaybillNumber('');
                                                                setActiveWaybillDate('');
                                                                const origItems = liveJob.items || [];
                                                                setSelectedPrintItemIds(new Set(origItems.map(it => it.id)));
                                                                setDocumentToPrint(prev => {
                                                                    if (!prev) return null;
                                                                    return {
                                                                        ...prev,
                                                                        items: [...origItems],
                                                                        jobOrder: { ...prev.jobOrder, items: [...origItems] },
                                                                    };
                                                                });
                                                                if (base) {
                                                                    setCustomInvoiceNumber(selectedPoSuffix ? `${base}-${selectedPoSuffix}` : base);
                                                                }
                                                                return;
                                                            }

                                                            const nextIdsOrdered = selectedWbs.map(w => w.id);
                                                            const suffixes = selectedWbs.map((w) => {
                                                                const cIdx = clientDeliveryWbs.findIndex(cw => cw.id === w.id);
                                                                return w.waybillTrancheSuffix || `WB${cIdx >= 0 ? cIdx + 1 : 1}`;
                                                            });
                                                            const wbNums = selectedWbs.map((w) => {
                                                                const cIdx = clientDeliveryWbs.findIndex(cw => cw.id === w.id);
                                                                return w.documentNumber || `WB-${cIdx >= 0 ? cIdx + 1 : 1}`;
                                                            });
                                                            const combinedSuffix = suffixes.join('+');
                                                            const combinedItems = buildAggregatedItemsForWaybills(liveJob, selectedWbs);

                                                            setSelectedWaybillTrancheIds(nextIdsOrdered);
                                                            setSelectedWaybillTrancheSuffix(combinedSuffix);
                                                            setActiveWaybillNumber(wbNums.join(', '));
                                                            setActiveWaybillDate(selectedWbs[selectedWbs.length - 1].date);

                                                            const wbItemIds = new Set(combinedItems.map(it => it.id));
                                                            setSelectedPrintItemIds(wbItemIds);
                                                            setDocumentToPrint(prev => {
                                                                if (!prev) return null;
                                                                return {
                                                                    ...prev,
                                                                    items: combinedItems,
                                                                    jobOrder: {
                                                                        ...prev.jobOrder,
                                                                        items: combinedItems,
                                                                    }
                                                                };
                                                            });

                                                            if (base) {
                                                                setCustomInvoiceNumber(`${base}-${combinedSuffix}`);
                                                            }
                                                        }}
                                                    >
                                                        {isSelected ? '✓ ' : ''}Waybill #{idx + 1}{wbDateLabel ? ` (${wbDateLabel})` : ''} • {wbItemsCount} item{wbItemsCount === 1 ? '' : 's'}
                                                    </Button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })()}

                            {documentToPrint?.type === 'Invoice' && (() => {
                                const liveJob = jobOrders.find(j => j.id === documentToPrint.jobOrder.id) || selectedJobOrder || documentToPrint.jobOrder;
                                const wbLookup = getSignedCustomerWaybills(liveJob, selectedWaybillTrancheIds);
                                const wbCount = wbLookup.docs.length;
                                const poCount = (liveJob.poDocuments || []).length;
                                const reqDocs = (liveJob.customerRequestDocuments && liveJob.customerRequestDocuments.length > 0)
                                    ? liveJob.customerRequestDocuments
                                    : (liveJob.requestDocuments || []);
                                const reqCount = reqDocs.length;
                                const isNoneSelected = !invoiceMergeOptions.waybill && !invoiceMergeOptions.po && !invoiceMergeOptions.request;
                                const activeOrderLabels = [
                                    'Invoice',
                                    ...(invoiceMergeOptions.waybill ? [`Signed Waybill${wbCount > 0 ? ` (${wbCount})` : ''}`] : []),
                                    ...(invoiceMergeOptions.po ? [`Customer PO${poCount > 0 ? ` (${poCount})` : ''}`] : []),
                                    ...(invoiceMergeOptions.request ? [`Customer Request${reqCount > 0 ? ` (${reqCount})` : ''}`] : []),
                                ];

                                const isPoSavedToJob = (activePoNumber || '').trim() === (liveJob.poNumber || '').trim();

                                return (
                                    <div className="p-2.5 rounded-lg border bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900 space-y-2.5">
                                        <input
                                            ref={printPreviewPoFileInputRef}
                                            type="file"
                                            multiple
                                            accept=".pdf,image/*,.doc,.docx"
                                            className="hidden"
                                            onChange={(e) => handleUploadPoDocument(e, liveJob)}
                                        />
                                        <input
                                            ref={printPreviewRequestFileInputRef}
                                            type="file"
                                            multiple
                                            accept=".pdf,image/*,.doc,.docx,.msg,.eml,.txt"
                                            className="hidden"
                                            onChange={(e) => handleUploadCustomerRequestDocument(e, liveJob)}
                                        />

                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="outline" className="bg-indigo-100 text-indigo-900 border-indigo-300 font-bold text-xs dark:bg-indigo-900/60 dark:text-indigo-200">
                                                    Merge Documents
                                                </Badge>
                                                <div className="flex flex-col">
                                                    <Label className="font-semibold text-xs whitespace-nowrap">
                                                        Attach Supporting Documents (Print / PDF / Save):
                                                    </Label>
                                                    <span className="text-[11px] text-muted-foreground">
                                                        Order: {activeOrderLabels.join(' → ')}
                                                    </span>
                                                </div>
                                            </div>

                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-8 text-xs gap-2 bg-background min-w-[230px] justify-between border-indigo-300 dark:border-indigo-700"
                                                    >
                                                        <span className="truncate font-medium">
                                                            {isNoneSelected ? 'None (Only Invoice)' : activeOrderLabels.join(' + ')}
                                                        </span>
                                                        <ChevronsUpDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-80 p-3 space-y-2.5" align="end">
                                                    <div className="space-y-0.5">
                                                        <p className="text-xs font-semibold">Include with Invoice Packet</p>
                                                        <p className="text-[11px] text-muted-foreground">
                                                            Tick or upload documents to merge behind the Invoice across Print, PDF &amp; Save.
                                                        </p>
                                                    </div>
                                                    <Separator />
                                                    <div
                                                        onClick={() => setInvoiceMergeOptions({ waybill: false, po: false, request: false })}
                                                        className="flex items-center space-x-2 p-1.5 rounded hover:bg-muted/60 cursor-pointer"
                                                    >
                                                        <Checkbox
                                                            id="merge-opt-none"
                                                            checked={isNoneSelected}
                                                            onCheckedChange={() => setInvoiceMergeOptions({ waybill: false, po: false, request: false })}
                                                        />
                                                        <Label htmlFor="merge-opt-none" className="text-xs font-medium cursor-pointer flex-1">
                                                            None (Invoice Only)
                                                        </Label>
                                                    </div>
                                                    <Separator />
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-muted/60">
                                                            <div className="flex items-center space-x-2 min-w-0">
                                                                <Checkbox
                                                                    id="merge-opt-waybill"
                                                                    checked={invoiceMergeOptions.waybill}
                                                                    onCheckedChange={(checked) =>
                                                                        setInvoiceMergeOptions(prev => ({ ...prev, waybill: Boolean(checked) }))
                                                                    }
                                                                />
                                                                <Label htmlFor="merge-opt-waybill" className="text-xs cursor-pointer truncate">
                                                                    1. Signed Waybill
                                                                </Label>
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <Badge variant="outline" className={`text-[10px] ${wbCount > 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'text-muted-foreground'}`}>
                                                                    {selectedWaybillTrancheId
                                                                        ? (wbCount > 0 ? `${wbCount} tranche` : '0 tranche')
                                                                        : `${wbCount}`}
                                                                </Badge>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    className="h-6 px-1.5 text-[10px] text-emerald-700 hover:bg-emerald-50"
                                                                    onClick={handleOpenSignedWaybillFromPrintPreview}
                                                                    title="Upload Signed Waybill"
                                                                >
                                                                    <Upload className="h-3 w-3 mr-0.5" /> Upload
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-muted/60">
                                                            <div className="flex items-center space-x-2 min-w-0">
                                                                <Checkbox
                                                                    id="merge-opt-po"
                                                                    checked={invoiceMergeOptions.po}
                                                                    onCheckedChange={(checked) =>
                                                                        setInvoiceMergeOptions(prev => ({ ...prev, po: Boolean(checked) }))
                                                                    }
                                                                />
                                                                <Label htmlFor="merge-opt-po" className="text-xs cursor-pointer truncate">
                                                                    2. Customer PO
                                                                </Label>
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <Badge variant="outline" className={`text-[10px] ${poCount > 0 ? 'bg-sky-50 text-sky-700 border-sky-300' : 'text-muted-foreground'}`}>
                                                                    {poCount}
                                                                </Badge>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    disabled={isUploadingPo}
                                                                    className="h-6 px-1.5 text-[10px] text-sky-700 hover:bg-sky-50"
                                                                    onClick={() => printPreviewPoFileInputRef.current?.click()}
                                                                    title="Upload Customer PO"
                                                                >
                                                                    {isUploadingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 mr-0.5" />} Upload
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-muted/60">
                                                            <div className="flex items-center space-x-2 min-w-0">
                                                                <Checkbox
                                                                    id="merge-opt-request"
                                                                    checked={invoiceMergeOptions.request}
                                                                    onCheckedChange={(checked) =>
                                                                        setInvoiceMergeOptions(prev => ({ ...prev, request: Boolean(checked) }))
                                                                    }
                                                                />
                                                                <Label htmlFor="merge-opt-request" className="text-xs cursor-pointer truncate">
                                                                    3. Customer Request
                                                                </Label>
                                                            </div>
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <Badge variant="outline" className={`text-[10px] ${reqCount > 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-300' : 'text-muted-foreground'}`}>
                                                                    {reqCount}
                                                                </Badge>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    disabled={isUploadingCustomerRequest}
                                                                    className="h-6 px-1.5 text-[10px] text-indigo-700 hover:bg-indigo-50"
                                                                    onClick={() => printPreviewRequestFileInputRef.current?.click()}
                                                                    title="Upload Customer Request"
                                                                >
                                                                    {isUploadingCustomerRequest ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 mr-0.5" />} Upload
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Separator />
                                                    <p className="text-[10px] text-muted-foreground leading-snug">
                                                        Merge order: <strong className="text-foreground">Invoice → Signed Waybill → Customer PO → Customer Request</strong>
                                                    </p>
                                                </PopoverContent>
                                            </Popover>
                                        </div>

                                        {/* Quick PO # Input + Direct Document Upload Bar */}
                                        <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <Label htmlFor="print-preview-po-number" className="text-[11px] font-semibold whitespace-nowrap">
                                                    Customer PO #:
                                                </Label>
                                                <Input
                                                    id="print-preview-po-number"
                                                    value={activePoNumber}
                                                    onChange={(e) => handleUpdateInvoicePoNumber(e.target.value, false)}
                                                    placeholder={liveJob.poNumber || "Enter PO Number..."}
                                                    className="h-7 text-xs font-mono w-40 sm:w-48 bg-background"
                                                />
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={isSavingPoNumber || !activePoNumber.trim() || isPoSavedToJob}
                                                    className="h-7 px-2 text-[11px] gap-1 bg-background border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                                                    onClick={() => handleUpdateInvoicePoNumber(activePoNumber, true)}
                                                    title="Save Customer PO Number directly to this Job Order"
                                                >
                                                    {isSavingPoNumber ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3 text-sky-600" />}
                                                    <span>{isPoSavedToJob && activePoNumber.trim() ? 'PO # Saved' : 'Save PO #'}</span>
                                                </Button>
                                            </div>

                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 px-2 text-[11px] gap-1 bg-background border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
                                                    onClick={handleOpenSignedWaybillFromPrintPreview}
                                                >
                                                    <Upload className="h-3 w-3 text-emerald-600" />
                                                    <span>Upload Waybill ({wbCount})</span>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={isUploadingPo}
                                                    className="h-7 px-2 text-[11px] gap-1 bg-background border-sky-300 text-sky-800 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300"
                                                    onClick={() => printPreviewPoFileInputRef.current?.click()}
                                                >
                                                    {isUploadingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-sky-600" />}
                                                    <span>Upload PO ({poCount})</span>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={isUploadingCustomerRequest}
                                                    className="h-7 px-2 text-[11px] gap-1 bg-background border-indigo-300 text-indigo-800 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                                                    onClick={() => printPreviewRequestFileInputRef.current?.click()}
                                                >
                                                    {isUploadingCustomerRequest ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3 text-indigo-600" />}
                                                    <span>Upload Request ({reqCount})</span>
                                                </Button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}

                            {documentToPrint?.type !== 'Waybill' && documentToPrint?.type !== 'Quote' && documentToPrint?.type !== 'List' && documentToPrint?.type !== 'Full Report' && (
                                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg border bg-amber-50/50 dark:bg-amber-950/20 border-amber-200">
                                    <div className="flex items-center gap-1.5">
                                        <Percent className="h-4 w-4 text-amber-600" />
                                        <Label htmlFor="split-percentage-input" className="font-semibold text-xs whitespace-nowrap">
                                            Split Rate & Total (%):
                                        </Label>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <div className="flex items-center gap-1">
                                            <Input
                                                id="split-percentage-input"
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
                                </div>
                            )}

                            {(documentToPrint?.type === 'Invoice' || documentToPrint?.type === 'Proforma Invoice' || documentToPrint?.type === 'Quote' || documentToPrint?.type === 'List' || documentToPrint?.type === 'Waybill') && (
                                <div className="flex flex-wrap items-center gap-4 p-2.5 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40">
                                    <div className="flex items-center gap-2">
                                        <Label htmlFor="edit-invoice-number" className="whitespace-nowrap font-semibold text-xs">
                                            {documentToPrint?.type === 'List' ? 'List Number:' : documentToPrint?.type === 'Quote' ? 'Quote Number:' : documentToPrint?.type === 'Proforma Invoice' ? 'Proforma Invoice No:' : documentToPrint?.type === 'Waybill' ? 'Waybill Number:' : 'Invoice Number:'}
                                        </Label>
                                        <Input 
                                            id="edit-invoice-number"
                                            value={customInvoiceNumber}
                                            onChange={(e) => setCustomInvoiceNumber(e.target.value)}
                                            className="w-48 font-mono h-8 text-xs bg-background"
                                        />
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Label htmlFor="edit-contact-person" className="whitespace-nowrap font-semibold text-xs">
                                            Contact Person:
                                        </Label>
                                        <Input 
                                            id="edit-contact-person"
                                            value={customContactPerson}
                                            onChange={(e) => setCustomContactPerson(e.target.value)}
                                            placeholder="e.g. EDITI IKOH"
                                            className="w-48 h-8 text-xs bg-background"
                                        />
                                    </div>
                                </div>
                            )}

                            {(documentToPrint?.type === 'Quote' || documentToPrint?.type === 'List') && (
                                <div className="flex items-center space-x-2">
                                    <Switch 
                                        id="hide-prices-toggle" 
                                        checked={hidePricesInQuote} 
                                        onCheckedChange={setHidePricesInQuote} 
                                    />
                                    <Label htmlFor="hide-prices-toggle" className="font-semibold text-xs">Hide Unit and Total Prices (Show only Quantity)</Label>
                                </div>
                            )}

                            {documentToPrint?.type !== 'Waybill' && documentToPrint?.type !== 'Quote' && documentToPrint?.type !== 'List' && documentToPrint?.type !== 'Full Report' && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="font-semibold text-xs">
                                            Select Tax(es) to apply:
                                        </Label>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-6 px-2 text-[11px] text-primary hover:text-primary gap-1"
                                            onClick={() => setIsAddPrintTaxOpen(prev => !prev)}
                                        >
                                            <Plus className="h-3 w-3" /> Add Custom Tax
                                        </Button>
                                    </div>

                                    {isAddPrintTaxOpen && (
                                        <div className="flex flex-wrap items-center gap-2 p-2 rounded-md bg-muted/40 border">
                                            <Input
                                                placeholder="Tax Name (e.g. WHT, NCD)"
                                                value={newPrintTaxName}
                                                onChange={(e) => setNewPrintTaxName(e.target.value)}
                                                className="h-7 text-xs w-44 bg-background"
                                            />
                                            <div className="flex items-center gap-1">
                                                <Input
                                                    type="number"
                                                    placeholder="Rate %"
                                                    value={newPrintTaxRate}
                                                    onChange={(e) => setNewPrintTaxRate(e.target.value)}
                                                    className="h-7 text-xs w-20 font-mono bg-background"
                                                    step="0.01"
                                                    min="0"
                                                />
                                                <span className="text-xs text-muted-foreground">%</span>
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="h-7 px-2.5 text-xs"
                                                onClick={handleAddCustomPrintTax}
                                            >
                                                Add Tax
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 px-2 text-xs text-muted-foreground"
                                                onClick={() => {
                                                    setIsAddPrintTaxOpen(false);
                                                    setNewPrintTaxName('');
                                                    setNewPrintTaxRate('');
                                                }}
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    )}

                                    {availablePrintTaxes.length > 0 && (
                                        <div className="flex flex-wrap gap-4">
                                            {availablePrintTaxes.map(tax => {
                                                const taxLabel = tax.name.includes(`${tax.rate}%`) ? tax.name : `${tax.name} (${tax.rate}%)`;
                                                return (
                                                    <div key={tax.id} className="flex items-center space-x-2">
                                                        <Checkbox 
                                                            id={`tax-${tax.id}`}
                                                            checked={selectedTaxIds.has(tax.id)}
                                                            onCheckedChange={(checked) => handleTogglePrintTax(tax.id, Boolean(checked))}
                                                        />
                                                        <Label htmlFor={`tax-${tax.id}`} className="text-xs font-normal cursor-pointer">
                                                            {taxLabel}
                                                        </Label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {(documentToPrint?.type === 'Invoice' || documentToPrint?.type === 'Proforma Invoice' || documentToPrint?.type === 'Full Report') && businessProfile?.bankAccounts && businessProfile.bankAccounts.length > 0 && (
                                <div className="space-y-3 p-3 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40">
                                    <div className="space-y-2">
                                        <Label className="font-semibold text-xs">
                                            {documentToPrint?.type === 'Proforma Invoice' ? 'Select Bank Account(s) to display on proforma invoice:' : documentToPrint?.type === 'Full Report' ? 'Select Bank Account(s) to display on full report:' : 'Select Bank Account(s) to display on invoice:'}
                                        </Label>
                                        <div className="flex flex-wrap gap-4">
                                            {businessProfile.bankAccounts.map(acc => (
                                                <div key={acc.id} className="flex items-center space-x-2">
                                                    <Checkbox 
                                                        id={`bank-${acc.id}`}
                                                        checked={selectedBankIds.has(acc.id)}
                                                        onCheckedChange={(checked) => {
                                                            const newSet = new Set(selectedBankIds);
                                                            if (checked) newSet.add(acc.id);
                                                            else newSet.delete(acc.id);
                                                            setSelectedBankIds(newSet);
                                                        }}
                                                    />
                                                    <Label htmlFor={`bank-${acc.id}`} className="text-xs font-normal cursor-pointer">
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
                                                id="toggle-sort-code"
                                                checked={showSortCode}
                                                onCheckedChange={(checked) => setShowSortCode(Boolean(checked))}
                                            />
                                            <Label htmlFor="toggle-sort-code" className="text-xs font-normal cursor-pointer">
                                                Sort Code
                                            </Label>
                                        </div>
                                        <div className="flex items-center space-x-1.5">
                                            <Checkbox
                                                id="toggle-swift-code"
                                                checked={showSwiftCode}
                                                onCheckedChange={(checked) => setShowSwiftCode(Boolean(checked))}
                                            />
                                            <Label htmlFor="toggle-swift-code" className="text-xs font-normal cursor-pointer">
                                                Swift Code
                                            </Label>
                                        </div>
                                        <div className="flex items-center space-x-1.5">
                                            <Checkbox
                                                id="toggle-corresponding-bank"
                                                checked={showCorrespondingBank}
                                                onCheckedChange={(checked) => setShowCorrespondingBank(Boolean(checked))}
                                            />
                                            <Label htmlFor="toggle-corresponding-bank" className="text-xs font-normal cursor-pointer">
                                                Corresponding Bank
                                            </Label>
                                        </div>
                                    </div>

                                    {/* Snapshot Discount Controls */}
                            {(documentToPrint?.type as string) !== 'Waybill' && (
                                <div className="p-2.5 rounded-lg border bg-muted/30 flex items-center justify-between flex-wrap gap-2 text-xs">
                                    <div className="flex items-center gap-2">
                                        <Percent className="h-4 w-4 text-emerald-600" />
                                        <Label className="font-semibold text-xs">
                                            {activeHistoryRecord ? "Snapshot Discount:" : "Document Discount:"}
                                        </Label>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-muted-foreground text-[11px]">Percentage:</span>
                                            <Input
                                                type="number"
                                                min="0"
                                                max="100"
                                                step="0.01"
                                                placeholder="0.00"
                                                value={printDiscountPercentage !== null && printDiscountPercentage !== undefined ? printDiscountPercentage : ''}
                                                onChange={(e) => handleSnapshotDiscountPctChange(e.target.value)}
                                                className="h-7 w-16 text-xs font-mono text-center bg-background"
                                            />
                                            <span className="text-muted-foreground text-[11px]">%</span>
                                            {printDiscountPercentage !== null && printDiscountPercentage !== undefined && printDiscountPercentage > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={handleRemoveSnapshotDiscountPercentage}
                                                    className="text-[10px] text-muted-foreground hover:text-red-600 underline font-medium ml-0.5"
                                                    title="Remove percentage from document and keep exact amount"
                                                >
                                                    Remove %
                                                </button>
                                            )}
                                        </div>
                                        <span className="text-muted-foreground text-xs">•</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-muted-foreground text-[11px]">Flat Amount ({activeJobSymbol}):</span>
                                            <Input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                placeholder="0.00"
                                                value={printDiscountAmount !== null && printDiscountAmount !== undefined ? printDiscountAmount : ''}
                                                onChange={(e) => handleSnapshotDiscountAmtChange(e.target.value)}
                                                className="h-7 w-28 text-xs font-mono text-right bg-background"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Terms of Payment input */}
                                    <div className="pt-2.5 border-t border-border/60 space-y-1.5">
                                        <Label htmlFor="input-payment-terms" className="text-xs font-medium">
                                            Terms of Payment (Optional):
                                        </Label>
                                        <Input
                                            id="input-payment-terms"
                                            placeholder="e.g., 50% advance payment in NGN upon confirmation, 50% balance in USD upon delivery"
                                            value={paymentTerms}
                                            onChange={(e) => setPaymentTerms(e.target.value)}
                                            className="h-8 text-xs bg-background"
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Client Clean Copy Toggle for Invoice */}
                            {documentToPrint?.type === 'Invoice' && (
                                <div className="p-2.5 rounded-lg border bg-amber-50/60 dark:bg-amber-950/20 border-amber-200/80 flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center space-x-2">
                                        <Checkbox
                                            id="toggle-hide-payment-status"
                                            checked={hideInvoicePaymentStatus}
                                            onCheckedChange={(checked) => setHideInvoicePaymentStatus(Boolean(checked))}
                                        />
                                        <Label htmlFor="toggle-hide-payment-status" className="text-xs font-semibold cursor-pointer text-slate-800 dark:text-slate-200">
                                            Client Copy: Strip Paid/Unpaid watermark, status badge, and Balance Due
                                        </Label>
                                    </div>
                                    <span className="text-[11px] text-muted-foreground italic">(Default for single invoice to client; uncheck for internal company copy)</span>
                                </div>
                            )}

                            {/* Rate Schedule / Hide Total Toggle for Rental Orders / Quotes */}
                            {(documentToPrint?.jobOrder?.type === 'Rental' || documentToPrint?.type === 'Quote' || documentToPrint?.type === 'List') && (
                                <div className="p-2.5 rounded-lg border bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center space-x-2">
                                        <Checkbox
                                            id="toggle-hide-rental-total"
                                            checked={hideRentalTotal}
                                            onCheckedChange={(checked) => setHideRentalTotal(Boolean(checked))}
                                        />
                                        <Label htmlFor="toggle-hide-rental-total" className="text-xs font-semibold cursor-pointer text-emerald-950 dark:text-emerald-200">
                                            Rate Schedule Mode: Hide Lump-Sum Total & Amount in Words (Display TOTAL: TBD)
                                        </Label>
                                    </div>
                                    <span className="text-[11px] text-muted-foreground italic">(Recommended for Rental Quotes with daily rates & conditional replacement charges)</span>
                                </div>
                            )}

                            {/* Header Design Selector (Option 1 vs Option 2) */}
                            {businessProfile?.headerBannerUrl && (
                                <div className="p-2.5 rounded-lg border bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between flex-wrap gap-2">
                                    <div className="flex items-center gap-2">
                                        <Building className="h-4 w-4 text-emerald-600" />
                                        <Label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                            Header Design:
                                        </Label>
                                    </div>
                                    <div className="flex items-center gap-4 text-xs">
                                        <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                                            <input
                                                type="radio"
                                                name="printHeaderStyleChoice"
                                                checked={printHeaderStyle === 'standard'}
                                                onChange={() => setPrintHeaderStyle('standard')}
                                                className="accent-emerald-600"
                                            />
                                            Option 1: Standard
                                        </label>
                                        <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                                            <input
                                                type="radio"
                                                name="printHeaderStyleChoice"
                                                checked={printHeaderStyle === 'banner'}
                                                onChange={() => setPrintHeaderStyle('banner')}
                                                className="accent-emerald-600"
                                            />
                                            Option 2: Letterhead Banner
                                        </label>
                                    </div>
                                </div>
                            )}

                            {/* Document Signatories Configuration (Quote, Waybill, Proforma Invoice, Invoice, Full Report) */}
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
                                            <Label htmlFor="initiator-select" className="text-xs font-medium">
                                                Document Initiator:
                                            </Label>
                                            {initiatorName && initiatorName !== loggedInUser?.name && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setInitiatorName(loggedInUser?.name || '');
                                                        setInitiatorEmail(loggedInUser?.email || '');
                                                        setInitiatorPortfolio(loggedInUser?.portfolio || '');
                                                    }}
                                                    className="text-[10px] text-muted-foreground hover:text-primary hover:underline"
                                                    title="Reset to logged-in user"
                                                >
                                                    Reset (Self)
                                                </button>
                                            )}
                                        </div>
                                        <Select
                                            value={initiatorName || loggedInUser?.name || ''}
                                            onValueChange={(val) => {
                                                const matchedUser = users.find(u => u.name === val || u.id === val);
                                                if (matchedUser) {
                                                    setInitiatorName(matchedUser.name);
                                                    setInitiatorEmail(matchedUser.email || '');
                                                    setInitiatorPortfolio(matchedUser.portfolio || '');
                                                } else {
                                                    setInitiatorName(val);
                                                }
                                            }}
                                        >
                                            <SelectTrigger id="initiator-select" className="h-8 text-xs bg-background">
                                                <SelectValue placeholder="Select Initiator..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {users.map(u => (
                                                    <SelectItem key={u.id} value={u.name} className="text-xs">
                                                        {u.name} {u.portfolio ? `— ${u.portfolio}` : (u.department ? `(${u.department})` : '')}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {initiatorName && (
                                            <p className="text-[10.5px] text-muted-foreground truncate">
                                                Initiator: <strong className="text-foreground">{initiatorName}</strong> {initiatorPortfolio ? `(${initiatorPortfolio})` : ''}
                                            </p>
                                        )}
                                    </div>

                                    {/* Authorized Signatory (Staff Dropdown) */}
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label htmlFor="auth-signatory-select" className="text-xs font-medium">
                                                Authorized Signatory:
                                            </Label>
                                            {authorizedSignatory && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setAuthorizedSignatory('');
                                                        setAuthorizedSignatoryTitle('');
                                                        if (!signerName || signerName === authorizedSignatory) {
                                                            setSignerName('');
                                                            setSignerSignatureUrl('');
                                                        }
                                                    }}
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
                                                    setAuthorizedSignatory('');
                                                    setAuthorizedSignatoryTitle('');
                                                    if (!signerName || signerName === authorizedSignatory) {
                                                        setSignerName('');
                                                        setSignerSignatureUrl('');
                                                    }
                                                } else {
                                                    const matchedUser = users.find(u => u.name === val || u.id === val);
                                                    if (matchedUser) {
                                                        const prevAuth = authorizedSignatory;
                                                        setAuthorizedSignatory(matchedUser.name);
                                                        setAuthorizedSignatoryTitle(matchedUser.portfolio || matchedUser.department || 'Authorized Signatory');
                                                        if (!signerName || signerName === prevAuth) {
                                                            setSignerName(matchedUser.name);
                                                            setSignerSignatureUrl(matchedUser.signatureUrl || '');
                                                        }
                                                    } else {
                                                        setAuthorizedSignatory(val);
                                                    }
                                                }
                                            }}
                                        >
                                            <SelectTrigger id="auth-signatory-select" className="h-8 text-xs bg-background">
                                                <SelectValue placeholder="Select Staff Member..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                                                    — None (Blank Signature Line) —
                                                </SelectItem>
                                                {users.map(u => (
                                                    <SelectItem key={u.id} value={u.name} className="text-xs">
                                                        {u.name} {u.portfolio ? `— ${u.portfolio}` : (u.department ? `(${u.department})` : '')}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {authorizedSignatory && (
                                            <p className="text-[10.5px] text-muted-foreground truncate">
                                                Signed by: <strong className="text-foreground">{authorizedSignatory}</strong> {authorizedSignatoryTitle ? `(${authorizedSignatoryTitle})` : ''}
                                            </p>
                                        )}
                                    </div>

                                    {/* Signed By / Signature Affixed (Staff Dropdown) */}
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                            <Label htmlFor="signed-by-select" className="text-xs font-medium">
                                                Signed By (Signature):
                                            </Label>
                                            {signerName && signerName !== authorizedSignatory && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSignerName(authorizedSignatory);
                                                        const authU = users.find(u => u.name === authorizedSignatory);
                                                        setSignerSignatureUrl(authU?.signatureUrl || '');
                                                    }}
                                                    className="text-[10px] text-muted-foreground hover:text-primary hover:underline"
                                                    title="Set same as Authorized Signatory"
                                                >
                                                    Same as Auth
                                                </button>
                                            )}
                                        </div>
                                        <Select
                                            value={signerName || authorizedSignatory || 'NONE'}
                                            onValueChange={(val) => {
                                                if (val === 'NONE') {
                                                    setSignerName('');
                                                    setSignerSignatureUrl('');
                                                } else {
                                                    const matchedUser = users.find(u => u.name === val || u.id === val);
                                                    if (matchedUser) {
                                                        setSignerName(matchedUser.name);
                                                        setSignerSignatureUrl(matchedUser.signatureUrl || '');
                                                    } else {
                                                        setSignerName(val);
                                                        setSignerSignatureUrl('');
                                                    }
                                                }
                                            }}
                                        >
                                            <SelectTrigger id="signed-by-select" className="h-8 text-xs bg-background">
                                                <SelectValue placeholder="Select Signer..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="NONE" className="text-xs text-muted-foreground">
                                                    — None (Blank Signature) —
                                                </SelectItem>
                                                {users.map(u => (
                                                    <SelectItem key={u.id} value={u.name} className="text-xs">
                                                        {u.name} {u.signatureUrl ? '✓ (Signature on file)' : '(No signature)'}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {signerName && (
                                            <p className="text-[10.5px] truncate">
                                                {authorizedSignatory && signerName.trim().toLowerCase() !== authorizedSignatory.trim().toLowerCase() ? (
                                                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                                        Signing <span className="underline">For:</span> {authorizedSignatory}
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
                                            <Label htmlFor="customer-signatory-input" className="text-xs font-medium">
                                                Customer Signatory:
                                            </Label>
                                            {customerSignatory && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomerSignatory('')}
                                                    className="text-[10px] text-muted-foreground hover:text-destructive hover:underline"
                                                >
                                                    Clear (Blank)
                                                </button>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {(customContactPerson || documentToPrint?.jobOrder?.contactPerson) && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomerSignatory(customContactPerson || documentToPrint?.jobOrder?.contactPerson || '')}
                                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                                                        customerSignatory === (customContactPerson || documentToPrint?.jobOrder?.contactPerson)
                                                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                                                    }`}
                                                >
                                                    Contact: {customContactPerson || documentToPrint?.jobOrder?.contactPerson}
                                                </button>
                                            )}
                                            {(documentToPrint?.recipientName || documentToPrint?.jobOrder?.customerName) && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCustomerSignatory(documentToPrint?.recipientName || documentToPrint?.jobOrder?.customerName || '')}
                                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${
                                                        customerSignatory === (documentToPrint?.recipientName || documentToPrint?.jobOrder?.customerName)
                                                            ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                                            : 'bg-background hover:bg-muted text-slate-700 dark:text-slate-300'
                                                    }`}
                                                >
                                                    Client: {documentToPrint?.recipientName || documentToPrint?.jobOrder?.customerName}
                                                </button>
                                            )}
                                        </div>
                                        <Input
                                            id="customer-signatory-input"
                                            value={customerSignatory}
                                            onChange={(e) => setCustomerSignatory(e.target.value)}
                                            placeholder="Enter signatory or company name..."
                                            className="h-8 text-xs bg-background"
                                        />
                                        <p className="text-[10px] text-muted-foreground">
                                            Printed under line. Signature space remains blank for physical signing.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {(documentToPrint?.jobOrder?.items || []).length > 0 && (
                                <div className="space-y-2 border rounded-md p-3 bg-muted/20">
                                    <div className="flex items-center justify-between">
                                        <Label className="font-semibold text-xs flex items-center gap-1.5">
                                            <CheckSquare className="h-3.5 w-3.5 text-primary" />
                                            Select Items to include in {documentToPrint?.type} ({selectedPrintItemIds.size}/{(documentToPrint?.jobOrder?.items || []).length} selected):
                                        </Label>
                                        <div className="flex items-center gap-2">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-2 text-[11px]"
                                                onClick={handleSelectAllPrintItems}
                                            >
                                                Select All
                                            </Button>
                                            <span className="text-muted-foreground text-xs">•</span>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-2 text-[11px]"
                                                onClick={handleDeselectAllPrintItems}
                                            >
                                                Deselect All
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                        {(documentToPrint?.jobOrder?.items || []).map((item) => {
                                            const isChecked = selectedPrintItemIds.has(item.id);
                                            const lineItem = (documentToPrint?.items || []).find(it => it.id === item.id) || item;
                                            return (
                                                <div
                                                    key={item.id}
                                                    className={cn(
                                                        "flex items-center gap-2 text-xs p-2 rounded-md border transition-colors",
                                                        isChecked ? "bg-background border-border" : "bg-muted/40 border-dashed opacity-60"
                                                    )}
                                                >
                                                    <Checkbox
                                                        id={`print-item-${item.id}`}
                                                        checked={isChecked}
                                                        onCheckedChange={() => handleTogglePrintItem(item.id)}
                                                    />
                                                    {isChecked ? (
                                                        <Input
                                                            type="text"
                                                            value={lineItem.description || ''}
                                                            onChange={(e) => handleSnapshotItemTextChange(item.id, 'description', e.target.value)}
                                                            placeholder="Item description..."
                                                            className="flex-1 min-w-0 h-7 text-xs font-medium px-2 bg-background"
                                                        />
                                                    ) : (
                                                        <label
                                                            htmlFor={`print-item-${item.id}`}
                                                            className="flex-1 truncate cursor-pointer text-xs font-medium"
                                                            title={lineItem.description}
                                                        >
                                                            {lineItem.description}
                                                        </label>
                                                    )}
                                                    {isChecked && (
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-[10px] text-muted-foreground font-mono">Part #:</span>
                                                                <Input
                                                                    type="text"
                                                                    placeholder="Optional"
                                                                    value={lineItem.partNumber || ''}
                                                                    onChange={(e) => handleSnapshotItemTextChange(item.id, 'partNumber', e.target.value)}
                                                                    className="h-6 w-24 text-[11px] font-mono px-1.5 bg-background"
                                                                />
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                <span className="text-[10px] text-muted-foreground font-mono">Qty:</span>
                                                                <Input
                                                                    type="number"
                                                                    min="1"
                                                                    value={lineItem.quantity}
                                                                    onChange={(e) => handleSnapshotItemChange(item.id, 'quantity', parseInt(e.target.value) || 1)}
                                                                    className="h-6 w-14 text-xs font-mono px-1 text-center bg-background"
                                                                />
                                                            </div>
                                                            {(documentToPrint?.type as string) !== 'Waybill' && (
                                                                <>
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="text-[10px] text-muted-foreground font-mono">Rate:</span>
                                                                        <Input
                                                                            type="number"
                                                                            step="0.01"
                                                                            min="0"
                                                                            value={lineItem.price || 0}
                                                                            onChange={(e) => handleSnapshotItemChange(item.id, 'price', parseFloat(e.target.value) || 0)}
                                                                            className="h-6 w-24 text-xs font-mono px-1.5 text-right bg-background"
                                                                        />
                                                                    </div>
                                                                    <span className="text-[11px] font-mono font-bold text-foreground w-24 text-right">
                                                                        {activeJobSymbol}{((lineItem.quantity || 1) * (lineItem.price || 0)).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Bottom 50%: Scrollable Document Preview */}
                        <div className="h-1/2 min-h-0 rounded-md border overflow-hidden bg-secondary">
                            <ScrollArea className="h-full p-4">
                                <div className="flex flex-col items-center gap-6">
                                    {documentToPrint && (
                                        <PrintableDocument 
                                            ref={printRef} 
                                            data={documentToPrint.jobOrder} 
                                            type={documentToPrint.type} 
                                            items={documentToPrint.items} 
                                            customInvoiceNumber={customInvoiceNumber}
                                            selectedBankAccounts={selectedBankAccounts}
                                            selectedTaxes={selectedTaxesList}
                                            hidePrices={!canViewFinancials || hidePricesInQuote}
                                            recipientName={documentToPrint.recipientName}
                                            recipientAddress={documentToPrint.recipientAddress}
                                            recipientType={documentToPrint.recipientType}
                                            waybillRemark={documentToPrint.remark}
                                            generatedDate={documentToPrint.generatedDate}
                                            displayCurrency={selectedPrintCurrency || documentToPrint.jobOrder.currency || currency}
                                            conversionRate={printConversionRate}
                                            originalCurrency={documentToPrint.jobOrder.currency || currency}
                                            splitPercentage={splitPercentage}
                                            selectedPoIndex={selectedPoIndex}
                                            selectedPoSuffix={selectedPoSuffix}
                                            activePoNumber={activePoNumber}
                                            activeWaybillNumber={activeWaybillNumber}
                                            activeWaybillDate={activeWaybillDate}
                                            authorizedSignatory={authorizedSignatory}
                                            authorizedSignatoryTitle={authorizedSignatoryTitle}
                                            signerName={activeHistoryRecord?.signerName || signerName}
                                            signerSignatureUrl={activeHistoryRecord?.signerSignatureUrl || signerSignatureUrl}
                                            customerSignatory={customerSignatory || undefined}
                                            contactPerson={customContactPerson || activeHistoryRecord?.jobOrderSnapshot?.contactPerson || documentToPrint.jobOrder.contactPerson}
                                            headerStyle={printHeaderStyle}
                                            showSortCode={showSortCode}
                                            showSwiftCode={showSwiftCode}
                                            showCorrespondingBank={showCorrespondingBank}
                                            paymentTerms={paymentTerms}
                                            hideInvoicePaymentStatus={documentToPrint.type === 'Invoice' ? hideInvoicePaymentStatus : false}
                                            hideRentalTotal={hideRentalTotal}
                                            initiatorName={initiatorName}
                                            initiatorEmail={initiatorEmail}
                                            initiatorPortfolio={initiatorPortfolio}
                                        />
                                    )}

                                    {documentToPrint?.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request) && (
                                        <div className="w-full max-w-[210mm] space-y-5 pb-4">
                                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-indigo-300 bg-indigo-50/90 dark:bg-indigo-950/50 dark:border-indigo-800 text-xs">
                                                <span className="font-semibold text-indigo-900 dark:text-indigo-200">
                                                    Merged Supporting Documents Below Invoice ({isLoadingMergedPreview ? '...' : mergedPreviewSheets.length})
                                                </span>
                                                <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
                                                    Scroll up/down to inspect all merged pages
                                                </span>
                                            </div>

                                            {isLoadingMergedPreview ? (
                                                <div className="p-8 rounded-md border bg-background flex items-center justify-center gap-2 text-xs text-muted-foreground">
                                                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                                                    <span>Loading merged supporting documents...</span>
                                                </div>
                                            ) : mergedPreviewSheets.length > 0 ? (
                                                mergedPreviewSheets.map((sheet, idx) => (
                                                    <div
                                                        key={`${sheet.url}-${idx}`}
                                                        className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 shadow-sm rounded-sm overflow-hidden"
                                                    >
                                                        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b text-xs">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <Badge variant="outline" className="text-[10px] font-bold bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950 dark:text-indigo-200 shrink-0">
                                                                    Attachment #{idx + 1} • {sheet.category}
                                                                </Badge>
                                                                <span className="font-medium truncate text-slate-800 dark:text-slate-200" title={sheet.name}>
                                                                    {sheet.name}
                                                                </span>
                                                            </div>
                                                            <a
                                                                href={sheet.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-[11px] text-primary hover:underline flex items-center gap-1 shrink-0"
                                                            >
                                                                <ExternalLink className="h-3 w-3" /> Open
                                                            </a>
                                                        </div>
                                                        <div className="p-3 flex items-center justify-center bg-white dark:bg-slate-950 min-h-[420px]">
                                                            <SmartDocumentPreviewContent key={sheet.url} doc={sheet} />
                                                        </div>
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="p-4 rounded-md border border-dashed bg-background text-center text-xs text-muted-foreground">
                                                    No uploaded files found yet for the selected supporting document categories.
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>
                        </div>
                    </div>
                    <DialogFooter className="shrink-0 pt-2 flex-col sm:flex-row gap-2">
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => setIsPrintDialogOpen(false)}>Cancel</Button>
                            {activeHistoryRecord ? (
                                <>
                                    <Button
                                        variant="default"
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
                                        onClick={handleUpdateHistoryRecord}
                                        disabled={isSavingHistory}
                                        title="Update this exact historical snapshot without altering the live Job Order"
                                    >
                                        {isSavingHistory ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                        <span>Update This Snapshot</span>
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => handleSaveToHistoryOnly(true)}
                                        disabled={isSavingHistory}
                                        title="Save modified document as a separate new history entry"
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
                                    title="Save this document snapshot to the Job Order's Generated History"
                                >
                                    {isSavingHistory ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <History className="mr-2 h-4 w-4" />}
                                    Save to History
                                </Button>
                            )}
                            <Button variant="outline" onClick={handleGenerateExcel} disabled={isGeneratingExcel}>
                                {isGeneratingExcel ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileSpreadsheet className="mr-2 h-4 w-4"/>}
                                Download Excel
                            </Button>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                variant="secondary"
                                onClick={handlePrintDocument}
                                disabled={isPreparingInvoicePrint || isGeneratingPdf}
                            >
                                {isPreparingInvoicePrint ? (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
                                ) : (
                                    <Printer className="mr-2 h-4 w-4 text-emerald-600" />
                                )}
                                {isPreparingInvoicePrint
                                    ? 'Preparing Merged Print...'
                                    : documentToPrint?.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)
                                    ? 'Print Merged'
                                    : 'Print'}
                            </Button>
                            <Button onClick={handleGeneratePdf} disabled={isGeneratingPdf || isPreparingInvoicePrint}>
                                {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <FileDown className="mr-2 h-4 w-4"/>}
                                {isGeneratingPdf
                                    ? 'Generating...'
                                    : documentToPrint?.type === 'Invoice' && (invoiceMergeOptions.waybill || invoiceMergeOptions.po || invoiceMergeOptions.request)
                                    ? 'Download Merged PDF'
                                    : 'Download PDF'}
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isWaybillDialogOpen} onOpenChange={setIsWaybillDialogOpen}>
                <DialogContent className="w-[96vw] sm:w-[92vw] md:max-w-2xl lg:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col p-4 sm:p-6">
                    <DialogHeader>
                        <DialogTitle>Generate Waybill & Track Movement</DialogTitle>
                        <DialogDescription>Select items and specify where they are being sent.</DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-2">
                        <div className="space-y-4">
                            <h4 className="font-semibold text-sm border-b pb-1">1. Select Recipient</h4>
                            <RadioGroup value={waybillRecipientType} onValueChange={(v: any) => setWaybillRecipientType(v)} className="flex gap-4">
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="Customer" id="dest-customer" />
                                    <Label htmlFor="dest-customer" className="font-normal">Original Customer</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="Partner" id="dest-partner" />
                                    <Label htmlFor="dest-partner" className="font-normal">Third-Party Partner</Label>
                                </div>
                            </RadioGroup>

                            {waybillRecipientType === 'Partner' ? (
                                <div className="grid gap-4 p-4 border rounded-md bg-muted/30">
                                    <div className="flex items-start gap-2 p-2.5 bg-blue-50/80 border border-blue-200 dark:bg-blue-950/30 dark:border-blue-800 rounded text-xs text-blue-900 dark:text-blue-300">
                                        <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                                        <span>Third-party partner movement (e.g. outsourcing, partner calibration/machining). A customer PO is <strong>not required</strong> for partner movement.</span>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Partner Name</Label>
                                        <Input value={waybillPartnerName} onChange={e => setWaybillPartnerName(e.target.value)} placeholder="e.g., Specialized Machining Ltd" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Partner Address</Label>
                                        <Textarea value={waybillPartnerAddress} onChange={e => setWaybillPartnerAddress(e.target.value)} placeholder="Full delivery address..." rows={2} />
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 border rounded-md bg-muted/30 text-sm space-y-3">
                                    <div>
                                        <p><span className="font-semibold">Recipient:</span> {waybillJobOrder?.customerName}</p>
                                        <p className="text-muted-foreground mt-1"><MapPin className="h-3 w-3 inline mr-1" />{waybillJobOrder?.customerAddress || 'Address not set'}</p>
                                    </div>

                                    {/* PO verification banner */}
                                    {Boolean(waybillJobOrder?.poDocuments && waybillJobOrder.poDocuments.length > 0) ? (
                                        <div className="flex items-start gap-2.5 p-3 bg-emerald-50 border border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800 rounded-md text-xs text-emerald-900 dark:text-emerald-200">
                                            <CheckCircle className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                                            <div className="flex-1">
                                                <div className="font-semibold">Customer PO Verified • Ready to Waybill</div>
                                                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                                    {waybillJobOrder?.poDocuments?.length} Customer PO document(s) on file. Waybill generation is unlocked for goods delivery.
                                                </div>
                                            </div>
                                        </div>
                                    ) : Boolean(waybillJobOrder?.poBypass?.bypassed) ? (
                                        <div className="flex items-start gap-2.5 p-3 bg-blue-50 border border-blue-300 dark:bg-blue-950/40 dark:border-blue-800 rounded-md text-xs text-blue-900 dark:text-blue-200">
                                            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                                            <div className="flex-1">
                                                <div className="font-semibold flex items-center justify-between">
                                                    <span>PO Bypassed by Management • Ready to Waybill</span>
                                                    <Button 
                                                        type="button" 
                                                        variant="ghost" 
                                                        size="sm" 
                                                        className="h-5 px-1.5 text-[10px] text-blue-700 hover:text-blue-900 hover:bg-blue-100"
                                                        onClick={() => waybillJobOrder && handleRevokePoBypass(waybillJobOrder)}
                                                    >
                                                        Revoke
                                                    </Button>
                                                </div>
                                                <div className="text-[11px] text-blue-800 dark:text-blue-300 mt-0.5">
                                                    Authorized by <span className="font-semibold">{waybillJobOrder?.poBypass?.authorizedByName}</span>
                                                    {waybillJobOrder?.poBypass?.bypassedAt && ` on ${format(new Date(waybillJobOrder.poBypass.bypassedAt), 'PPp')}`}.
                                                    {waybillJobOrder?.poBypass?.reason && ` Reason: "${waybillJobOrder.poBypass.reason}".`}
                                                    {' '}Waybill generation is unlocked for goods delivery.
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-3 bg-amber-50/90 border border-amber-300 dark:bg-amber-950/40 dark:border-amber-800 rounded-md text-xs text-amber-900 dark:text-amber-200 space-y-2">
                                            <div className="flex items-start gap-2">
                                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                                                <div className="flex-1">
                                                    <div className="font-semibold">Customer Purchase Order (PO) Required</div>
                                                    <div className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                                                        To generate a delivery waybill for the original customer, an authorized Customer PO must be uploaded first, or approved via Admin Bypass. Waybill generation is blocked until a PO is uploaded or authorized.
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="pt-1 flex flex-wrap items-center gap-2">
                                                <input 
                                                    type="file" 
                                                    id="waybill-po-upload" 
                                                    className="hidden" 
                                                    accept=".pdf,image/*,.doc,.docx" 
                                                    onChange={(e) => handleUploadPoDocument(e, waybillJobOrder)} 
                                                    multiple 
                                                />
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="default"
                                                    className="h-7 text-xs gap-1.5 bg-amber-700 hover:bg-amber-800 text-white"
                                                    disabled={isUploadingPo}
                                                    onClick={() => document.getElementById('waybill-po-upload')?.click()}
                                                >
                                                    {isUploadingPo ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                                                    <span>{isUploadingPo ? "Uploading PO..." : "Upload Customer PO Now"}</span>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 text-xs gap-1.5 border-amber-600 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                                                    onClick={() => waybillJobOrder && handleOpenPoBypassDialog(waybillJobOrder)}
                                                >
                                                    <ShieldCheck className="h-3.5 w-3.5 text-amber-700" />
                                                    <span>Bypass PO</span>
                                                </Button>
                                                <span className="text-[11px] text-muted-foreground">Uploading or Admin Bypass unlocks Confirm Movement</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                            
                            <div className="space-y-2">
                                <Label>Movement Remark / Comment</Label>
                                <Textarea 
                                    value={waybillRemark} 
                                    onChange={e => setWaybillRemark(e.target.value)} 
                                    placeholder="e.g., Sent for specialized calibration services." 
                                    rows={2} 
                                />
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center justify-between border-b pb-1 flex-wrap gap-2">
                                <div>
                                    <h4 className="font-semibold text-sm">2. Select Items & Quantities to Move</h4>
                                    <span className="text-xs text-muted-foreground">Specify exact quantities being dispatched</span>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 text-xs text-amber-700 hover:text-amber-800 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/40 gap-1.5"
                                    onClick={handleResetAllItemDeliveries}
                                    title="Reset all item deliveries on this job order so you can generate a new waybill"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span>Reset All Deliveries</span>
                                </Button>
                            </div>
                            {waybillJobOrder?.type === 'Rental' && (
                                <div className="p-2.5 rounded-md border border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                                    <Wrench className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                    <span>
                                        <strong>Rental Inspection Standard:</strong> Rental items are inspected and prepared in the Workshop before being waybilled out to the customer.
                                    </span>
                                </div>
                            )}
                            <div className="space-y-2">
                                {waybillJobOrder?.items.map(item => {
                                    const delivered = item.waybilledQuantity ?? (item.waybilled ? item.quantity : 0);
                                    const remaining = Math.max(0, item.quantity - delivered);
                                    const isFullyDelivered = remaining === 0;
                                    const isSelected = selectedWaybillItems[item.id] || false;
                                    const currentQty = waybillItemQuantities[item.id] ?? (remaining > 0 ? remaining : item.quantity);

                                    return (
                                        <div key={item.id} className={cn("flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md border", isSelected ? "border-primary/50 bg-primary/5" : "bg-card")}>
                                            <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
                                                <Checkbox
                                                    id={`waybill-item-${item.id}`}
                                                    checked={isSelected}
                                                    onCheckedChange={() => handleWaybillItemToggle(item.id)}
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <label htmlFor={`waybill-item-${item.id}`} className="text-sm font-medium leading-none block cursor-pointer">
                                                        {item.description}
                                                    </label>
                                                    <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-muted-foreground">
                                                        <span>Total: <strong className="text-foreground">{item.quantity}</strong></span>
                                                        <span>•</span>
                                                        <span>Delivered: <strong className="text-foreground">{delivered}</strong></span>
                                                        <span>•</span>
                                                        <span>Remaining: <strong className={remaining > 0 ? "text-amber-600 font-semibold" : "text-foreground"}>{remaining}</strong></span>
                                                        {isFullyDelivered && (
                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-700 border-amber-300 bg-amber-50 font-normal">
                                                                Previously Delivered
                                                            </Badge>
                                                        )}
                                                        {waybillJobOrder?.type === 'Rental' && (
                                                            item.preRentalInspected || (item.completedQuantity ?? (item.isCompleted ? item.quantity : 0)) >= item.quantity ? (
                                                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-emerald-700 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 font-medium flex items-center gap-1">
                                                                    <CheckCircle className="h-3 w-3 text-emerald-600" />
                                                                    <span>Workshop Inspected</span>
                                                                </Badge>
                                                            ) : (
                                                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-700 border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300 font-medium flex items-center gap-1">
                                                                    <Wrench className="h-3 w-3 text-amber-600" />
                                                                    <span>Pre-Rental Inspection Pending</span>
                                                                </Badge>
                                                            )
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 self-end sm:self-center pl-7 sm:pl-0 flex-wrap">
                                                {delivered > 0 && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 text-[11px] text-muted-foreground hover:text-amber-700 hover:bg-amber-50 gap-1"
                                                        onClick={() => handleResetItemDelivery(item.id)}
                                                        title="Reset delivered quantity for this item to 0"
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                        Reset
                                                    </Button>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <Label htmlFor={`qty-input-${item.id}`} className="text-xs text-muted-foreground whitespace-nowrap">Qty to Move:</Label>
                                                    <Input
                                                        id={`qty-input-${item.id}`}
                                                        type="number"
                                                        min={1}
                                                        max={remaining > 0 ? remaining : item.quantity}
                                                        value={currentQty}
                                                        onChange={(e) => {
                                                            const val = parseInt(e.target.value) || 1;
                                                            const maxLimit = remaining > 0 ? remaining : item.quantity;
                                                            const clamped = Math.max(1, Math.min(val, maxLimit));
                                                            setWaybillItemQuantities(prev => ({ ...prev, [item.id]: clamped }));
                                                        }}
                                                        disabled={!isSelected}
                                                        className="h-8 w-20 text-center text-xs font-semibold"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsWaybillDialogOpen(false)}>Cancel</Button>
                        <Button 
                            onClick={handleConfirmWaybillGeneration}
                            disabled={waybillRecipientType === 'Customer' && (!waybillJobOrder?.poDocuments || waybillJobOrder.poDocuments.length === 0) && !waybillJobOrder?.poBypass?.bypassed}
                            title={waybillRecipientType === 'Customer' && (!waybillJobOrder?.poDocuments || waybillJobOrder.poDocuments.length === 0) && !waybillJobOrder?.poBypass?.bypassed ? "Upload Customer PO or authorize an Admin Bypass before confirming movement" : undefined}
                        >
                            Confirm Movement & Print
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Movement Log Dialog */}
            <Dialog open={isEditMovementDialogOpen} onOpenChange={setIsEditMovementDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <History className="h-5 w-5 text-primary" />
                            <span>Edit Movement Log Entry</span>
                        </DialogTitle>
                        <DialogDescription>
                            Update the destination recipient details or movement remarks.
                        </DialogDescription>
                    </DialogHeader>
                    {editingMovement && (
                        <div className="space-y-4 py-2">
                            <div className="space-y-2">
                                <Label>Recipient Type</Label>
                                <RadioGroup
                                    value={editingMovement.type}
                                    onValueChange={(val: 'Customer' | 'Partner') => setEditingMovement(prev => prev ? { ...prev, type: val } : null)}
                                    className="flex gap-4"
                                >
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="Customer" id="edit-dest-cust" />
                                        <Label htmlFor="edit-dest-cust" className="font-normal cursor-pointer">Customer</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="Partner" id="edit-dest-part" />
                                        <Label htmlFor="edit-dest-part" className="font-normal cursor-pointer">Third-Party Partner</Label>
                                    </div>
                                </RadioGroup>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="edit-mv-recipient">Recipient Name</Label>
                                <Input
                                    id="edit-mv-recipient"
                                    value={editingMovement.recipientName}
                                    onChange={(e) => setEditingMovement(prev => prev ? { ...prev, recipientName: e.target.value } : null)}
                                    placeholder="Company or Contact Name"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="edit-mv-address">Delivery / Destination Address</Label>
                                <Textarea
                                    id="edit-mv-address"
                                    value={editingMovement.recipientAddress}
                                    onChange={(e) => setEditingMovement(prev => prev ? { ...prev, recipientAddress: e.target.value } : null)}
                                    rows={2}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="edit-mv-details">Movement Remark / Details</Label>
                                <Textarea
                                    id="edit-mv-details"
                                    value={editingMovement.details}
                                    onChange={(e) => setEditingMovement(prev => prev ? { ...prev, details: e.target.value } : null)}
                                    rows={2}
                                />
                            </div>
                            {editingMovement.items && editingMovement.items.length > 0 && (
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Moved Items:</Label>
                                    <div className="flex flex-wrap gap-1 p-2 rounded bg-muted/40 text-xs">
                                        {editingMovement.items.map((it, idx) => (
                                            <Badge key={idx} variant="outline" className="text-[10px]">{it}</Badge>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditMovementDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveEditedMovement} disabled={!editingMovement?.recipientName}>
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Authorize PO Bypass Dialog */}
            <Dialog open={isPoBypassDialogOpen} onOpenChange={setIsPoBypassDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <ShieldAlert className="h-5 w-5 text-amber-600" />
                            <span>Authorize Customer PO Bypass</span>
                        </DialogTitle>
                        <DialogDescription>
                            A delivery waybill for an original customer normally requires an uploaded Customer PO. If management has authorized dispatch without a PO on file, select the authorizing Administrator or Management staff below.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="bypass-admin" className="text-xs font-semibold">
                                Authorizing Admin / Management Staff <span className="text-destructive">*</span>
                            </Label>
                            <Select value={poBypassAdminId} onValueChange={setPoBypassAdminId}>
                                <SelectTrigger id="bypass-admin">
                                    <SelectValue placeholder="Select authorizing Admin..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {adminUsers.length > 0 ? (
                                        adminUsers.map(admin => (
                                            <SelectItem key={admin.id} value={admin.id}>
                                                {admin.name} ({admin.department || 'Management'})
                                            </SelectItem>
                                        ))
                                    ) : (
                                        (users || []).map(u => (
                                            <SelectItem key={u.id} value={u.id}>
                                                {u.name} ({u.department || 'Staff'})
                                            </SelectItem>
                                        ))
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="bypass-reason" className="text-xs font-semibold">
                                Reason / Justification for Bypass
                            </Label>
                            <Textarea
                                id="bypass-reason"
                                value={poBypassReason}
                                onChange={e => setPoBypassReason(e.target.value)}
                                placeholder="e.g., Urgent delivery approved by MD; physical PO will be issued tomorrow."
                                rows={3}
                            />
                            <p className="text-[11px] text-muted-foreground">
                                This authorization will be recorded on the Job Order and movement history with the selected Admin's name.
                            </p>
                        </div>
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setIsPoBypassDialogOpen(false)} disabled={isSubmittingPoBypass}>
                            Cancel
                        </Button>
                        <Button 
                            onClick={handleConfirmPoBypass} 
                            disabled={isSubmittingPoBypass || !poBypassAdminId} 
                            className="bg-amber-700 hover:bg-amber-800 text-white"
                        >
                            {isSubmittingPoBypass ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                            Confirm Bypass & Unlock
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isCostingDialogOpen} onOpenChange={setIsCostingDialogOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Set Final Job Costs</DialogTitle>
                        <DialogDescription>
                            Enter the final price for each item and update payment status to calculate the invoice total.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 max-h-[50vh] overflow-y-auto space-y-4">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Item Description</TableHead>
                                    <TableHead className="w-20 text-center">Qty</TableHead>
                                    <TableHead className="w-40 text-right">Final Price</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {costingItems.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.description}</TableCell>
                                        <TableCell className="text-center">{item.quantity}</TableCell>
                                        <TableCell className="text-right">
                                            <Input
                                                type="number"
                                                step="0.01"
                                                value={item.price || ''}
                                                onChange={(e) => handleCostingItemChange(item.id, parseFloat(e.target.value) || 0)}
                                                className="text-right"
                                                placeholder="0.00"
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        <Separator />
                        <div className="bg-muted/30 border rounded-lg p-3 space-y-3">
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Gross Items Subtotal:</span>
                                <span className="font-semibold text-foreground text-sm font-mono">
                                    {currency}{costingItems.reduce((acc, it) => acc + (it.price || 0) * it.quantity, 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-1 border-t">
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs flex items-center gap-1">
                                            <Percent className="h-3 w-3 text-muted-foreground" /> Discount Given (%)
                                        </Label>
                                        {costingDiscountPercentage !== undefined && costingDiscountPercentage !== null && costingDiscountPercentage > 0 && (
                                            <button
                                                type="button"
                                                onClick={handleRemoveCostingDiscountPercentage}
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
                                        value={costingDiscountPercentage !== undefined && costingDiscountPercentage !== null ? costingDiscountPercentage : ''}
                                        onChange={(e) => handleCostingDiscountPercentageChange(e.target.value)}
                                        className="h-8 text-xs font-mono"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">Discount Amount ({currency})</Label>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={costingDiscount !== undefined && costingDiscount !== null ? costingDiscount : ''}
                                        onChange={(e) => handleCostingDiscountAmountChange(e.target.value)}
                                        className="h-8 text-xs font-mono"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2 pt-1 border-t">
                                {taxes.length > 0 && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                                        <span className="text-[11px] font-medium text-muted-foreground">Apply Tax from Settings (Invoice Only):</span>
                                        <div className="flex flex-wrap items-center gap-3">
                                            {taxes.map(defTax => {
                                                const isApplied = costingVatPercentage !== undefined &&
                                                    costingVatPercentage !== null &&
                                                    Math.abs(costingVatPercentage - defTax.rate) < 0.01;
                                                const taxLabel = defTax.name.includes(`${defTax.rate}%`) ? defTax.name : `${defTax.name} (${defTax.rate}%)`;
                                                return (
                                                    <div key={defTax.id} className="flex items-center space-x-1.5">
                                                        <Checkbox
                                                            id={`costing-tax-${defTax.id}`}
                                                            checked={isApplied}
                                                            onCheckedChange={(checked) => {
                                                                handleCostingVatPercentageChange(checked ? String(defTax.rate) : '');
                                                            }}
                                                        />
                                                        <Label
                                                            htmlFor={`costing-tax-${defTax.id}`}
                                                            className="text-xs font-medium text-primary cursor-pointer"
                                                        >
                                                            {taxLabel}
                                                        </Label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs flex items-center gap-1">
                                                <Percent className="h-3 w-3 text-muted-foreground" /> VAT Rate (%)
                                            </Label>
                                            {(costingVatPercentage || costingVat) ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleCostingVatPercentageChange('')}
                                                    className="text-[10px] text-destructive hover:underline"
                                                >
                                                    Clear VAT
                                                </button>
                                            ) : null}
                                        </div>
                                        <Input
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={costingVatPercentage !== undefined && costingVatPercentage !== null ? costingVatPercentage : ''}
                                            onChange={(e) => handleCostingVatPercentageChange(e.target.value)}
                                            className="h-8 text-xs font-mono"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">VAT Amount ({currency})</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            placeholder="0.00"
                                            value={costingVat !== undefined && costingVat !== null ? costingVat : ''}
                                            onChange={(e) => handleCostingVatAmountChange(e.target.value)}
                                            className="h-8 text-xs font-mono"
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t text-sm font-bold">
                                <span>Net Billed Cost:</span>
                                <span className="text-base text-primary font-mono">
                                    {currency}{totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 px-1 pt-2">
                             <div className="space-y-2">
                                <Label htmlFor="total-cost">Override Final Total Cost ({currency})</Label>
                                <Input
                                    id="total-cost"
                                    type="number"
                                    step="0.01"
                                    value={totalCost.toFixed(2)}
                                    onChange={(e) => handleTotalCostChange(parseFloat(e.target.value) || 0)}
                                    className="font-bold"
                                    placeholder="0.00"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="costing-payment-status">Payment Status</Label>
                                <Select value={costingPaymentStatus} onValueChange={(value: PaymentStatus) => setCostingPaymentStatus(value)}>
                                    <SelectTrigger id="costing-payment-status"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="Unpaid">Unpaid</SelectItem>
                                        <SelectItem value="Partially Paid">Partially Paid</SelectItem>
                                        <SelectItem value="Fully Paid">Fully Paid</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCostingDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveCosts}>Save Costs</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isCallbackDialogOpen} onOpenChange={setIsCallbackDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Call Back Job Order</DialogTitle>
                        <DialogDescription>
                            Record the reason for return. This will reset the workflow for this job.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        {lastMovement && (
                            <div className="p-3 border rounded-md bg-primary/5 text-sm">
                                <p className="font-semibold flex items-center gap-2"><History className="h-4 w-4" /> Last known location:</p>
                                <p className="mt-1">{lastMovement.recipientName} ({lastMovement.type})</p>
                                <p className="text-xs text-muted-foreground mt-1">Moved on {format(new Date(lastMovement.date), "PPP")}</p>
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label htmlFor="complaint-subject">Subject / Return Reason</Label>
                            <Input 
                                id="complaint-subject"
                                value={complaintSubject}
                                onChange={(e) => setComplaintSubject(e.target.value)}
                                placeholder={lastMovement?.type === 'Partner' ? "e.g., Returns from specialized work" : "e.g., Customer return for corrections"}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="complaint-text">Details</Label>
                            <Textarea
                                id="complaint-text"
                                value={complaintText}
                                onChange={(e) => setComplaintText(e.target.value)}
                                placeholder="Describe the findings or required fixes..."
                                rows={4}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCallbackDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleConfirmCallback} disabled={!complaintText || !complaintSubject}>Reset Workflow & Log Return</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
            <Dialog open={isReturnDialogOpen} onOpenChange={setIsReturnDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-purple-700 dark:text-purple-400">
                            <Undo2 className="h-5 w-5" />
                            <span>Process Rental Return</span>
                        </DialogTitle>
                        <DialogDescription>
                            Receive returned equipment "{itemToReturn?.description}" ({itemToReturn?.quantity} unit(s)) from {selectedJobOrder?.customerName}.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-3 space-y-4 text-sm">
                        <div className="space-y-2">
                            <Label className="text-xs font-semibold">Return Workflow Destination</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setReturnActionType('send_to_workshop')}
                                    className={cn(
                                        "p-2.5 rounded-md border text-left flex flex-col gap-1 transition-colors text-xs",
                                        returnActionType === 'send_to_workshop'
                                            ? "border-purple-600 bg-purple-50 text-purple-950 dark:bg-purple-950/40 dark:text-purple-200 ring-1 ring-purple-600"
                                            : "border-border hover:bg-muted/40"
                                    )}
                                >
                                    <div className="font-semibold flex items-center gap-1.5">
                                        <Wrench className="h-3.5 w-3.5 text-purple-600" />
                                        <span>Send to Workshop</span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground">Workshop inspects condition & tests before restocking.</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setReturnActionType('inspect_and_confirm')}
                                    className={cn(
                                        "p-2.5 rounded-md border text-left flex flex-col gap-1 transition-colors text-xs",
                                        returnActionType === 'inspect_and_confirm'
                                            ? "border-emerald-600 bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200 ring-1 ring-emerald-600"
                                            : "border-border hover:bg-muted/40"
                                    )}
                                >
                                    <div className="font-semibold flex items-center gap-1.5">
                                        <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                                        <span>Inspect & Confirm Now</span>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground">Inspect immediately and restock into inventory.</span>
                                </button>
                            </div>
                        </div>

                        {returnActionType === 'inspect_and_confirm' && (
                            <div className="space-y-1.5">
                                <Label htmlFor="return-condition">Equipment Condition</Label>
                                <select
                                    id="return-condition"
                                    value={returnCondition}
                                    onChange={(e) => setReturnCondition(e.target.value)}
                                    className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                                >
                                    <option value="Good (Ready for Stock / Re-Rent)">Good (Ready for Stock / Re-Rent)</option>
                                    <option value="Cleaned & Serviced (Pass)">Cleaned & Serviced (Pass)</option>
                                    <option value="Minor Wear / Acceptable">Minor Wear / Acceptable</option>
                                    <option value="Damaged / Requires Workshop Repair">Damaged / Requires Workshop Repair</option>
                                    <option value="Requires Recertification / Overhaul">Requires Recertification / Overhaul</option>
                                </select>
                            </div>
                        )}

                        <div className="space-y-1.5">
                            <Label htmlFor="return-notes">
                                {returnActionType === 'send_to_workshop' ? 'Return Remarks / Gate Notes' : 'Inspection Observations & Notes'}
                            </Label>
                            <Input
                                id="return-notes"
                                value={returnInspectionNotes}
                                onChange={(e) => setReturnInspectionNotes(e.target.value)}
                                placeholder={returnActionType === 'send_to_workshop' ? "e.g. Received at workshop gate, awaiting engineer inspection" : "e.g. Threads intact, cleaned, tested OK"}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="return-waybill">
                                {itemToReturn?.returnDocumentPath ? 'Update Customer Return Waybill (Optional)' : 'Customer Return Waybill Document *'}
                            </Label>
                            <Input 
                                id="return-waybill"
                                type="file"
                                multiple
                                onChange={async (e) => {
                                    const combined = await combineUploadedFiles(e.target.files, 'return_waybill');
                                    setReturnWaybillFile(combined);
                                }}
                            />
                            {returnWaybillFile && (
                                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground pt-1">
                                    <span className="truncate font-medium text-foreground">{returnWaybillFile.name}</span>
                                    <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-[11px] gap-1 shrink-0" onClick={() => openLocalFileInNewTab(returnWaybillFile)}>
                                        <Eye className="h-3 w-3" /> Preview
                                    </Button>
                                </div>
                            )}
                            {itemToReturn?.returnDocumentPath && (
                                <p className="text-[11px] text-muted-foreground">
                                    Document already attached: <button type="button" onClick={() => handleOpenReturnWaybill(itemToReturn.returnDocumentPath)} className="underline text-primary font-medium">View Current Waybill</button>
                                </p>
                            )}
                        </div>

                        {isProcessingReturn && <Progress value={uploadProgress} />}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsReturnDialogOpen(false)} disabled={isProcessingReturn}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleConfirmReturn}
                            disabled={(!returnWaybillFile && !itemToReturn?.returnDocumentPath) || isProcessingReturn}
                            className={returnActionType === 'send_to_workshop' ? "bg-purple-600 hover:bg-purple-700 text-white" : "bg-emerald-600 hover:bg-emerald-700 text-white"}
                        >
                            {isProcessingReturn ? (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : returnActionType === 'send_to_workshop' ? (
                                <Wrench className="mr-2 h-4 w-4" />
                            ) : (
                                <ClipboardCheck className="mr-2 h-4 w-4" />
                            )}
                            {returnActionType === 'send_to_workshop' ? 'Send to Workshop for Inspection' : 'Confirm Return & Restock Inventory'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            
            <Dialog open={isNewCustomerDialogOpen} onOpenChange={setIsNewCustomerDialogOpen}>
              <DialogContent>
                <form onSubmit={handleSaveNewCustomer}>
                  <DialogHeader>
                    <DialogTitle>Create New Customer</DialogTitle>
                    <DialogDescription>Add a new customer to your client base.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-name">Company / Client Name <span className="text-destructive">*</span></Label>
                        <Input id="new-customer-name" name="name" defaultValue={newCustomerName} required />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                          <Label htmlFor="new-customer-code" className="text-xs">Company Code (Short Name)</Label>
                          <Input id="new-customer-code" name="companyCode" placeholder="e.g. MEL, MIL" className="font-mono uppercase text-xs" />
                          <p className="text-[10px] text-muted-foreground">Used in Quote & Invoice numbers (replaces -CUST-)</p>
                      </div>
                      <div className="space-y-1.5">
                          <Label htmlFor="new-customer-contact" className="text-xs">Contact Person</Label>
                          <Input id="new-customer-contact" name="contactPerson" placeholder="e.g. Engr. David" className="text-xs" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                          <Label htmlFor="new-customer-email" className="text-xs">Email</Label>
                          <Input id="new-customer-email" name="email" type="email" className="text-xs" />
                      </div>
                      <div className="space-y-1.5">
                          <Label htmlFor="new-customer-phone" className="text-xs">Phone</Label>
                          <Input id="new-customer-phone" name="phone" className="text-xs" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Default Bank Account(s) for Invoices</Label>
                      <div className="rounded-md border p-2 space-y-1.5 max-h-36 overflow-y-auto bg-muted/20">
                        {(!businessProfile?.bankAccounts || businessProfile.bankAccounts.length === 0) ? (
                          <p className="text-xs text-muted-foreground p-1">No company bank accounts configured.</p>
                        ) : (
                          businessProfile.bankAccounts.map((b) => (
                            <label
                              key={b.id}
                              className="flex items-start gap-2 p-1.5 rounded-sm border cursor-pointer hover:bg-muted/50 border-transparent bg-background text-xs"
                            >
                              <input
                                type="checkbox"
                                name="defaultBankAccountIds"
                                value={b.id}
                                className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
                              />
                              <div className="leading-snug">
                                <span className="font-medium text-foreground">{b.bankName}</span>
                                <span className="text-muted-foreground font-mono text-[11px] ml-1">({b.accountNumber})</span>
                                {b.accountName && <p className="text-[10px] text-muted-foreground">{b.accountName}</p>}
                              </div>
                            </label>
                          ))
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
                        Select one or more accounts to be pre-selected on invoices by default.
                      </p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="new-customer-address">Address</Label>
                        <Textarea id="new-customer-address" name="address" placeholder="Customer physical address..." className="text-xs min-h-[60px]" />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" type="button" onClick={() => setIsNewCustomerDialogOpen(false)}>Cancel</Button>
                    <Button type="submit">Save Customer</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

             <Dialog open={isTaskDialogOpen} onOpenChange={setIsTaskDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Create Task for Job #{selectedJobForTask?.jobOrderNumber}</DialogTitle>
                    </DialogHeader>
                    {editingTask && (
                        <div className="space-y-4 py-4">
                             <div className="space-y-2">
                                <Label>Job Order</Label>
                                <Input value={`#${selectedJobForTask?.jobOrderNumber}`} disabled />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="task-description">Task Description</Label>
                                <Textarea
                                    id="task-description"
                                    placeholder="Describe the task to be performed..."
                                    value={editingTask.description || ''}
                                    onChange={(e) => setEditingTask(prev => prev ? ({...prev, description: e.target.value}) : null)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="task-assignee">Assign To</Label>
                                <Popover open={assigneePopoverOpen} onOpenChange={setAssigneePopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            className="w-full justify-between"
                                        >
                                            <span className="truncate">
                                                 {editingTask.assignedToIds && editingTask.assignedToIds.length > 0
                                                    ? editingTask.assignedToIds.map(id => users.find(u => u.id === id)?.name).filter(Boolean).join(', ')
                                                    : "Select employees..."}
                                            </span>
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                        <Command>
                                            <CommandInput placeholder="Search employees..." />
                                            <CommandList>
                                                <CommandEmpty>No employees found.</CommandEmpty>
                                                <CommandGroup>
                                                    {users.map(user => {
                                                        const isSelected = editingTask.assignedToIds?.includes(user.id);
                                                        return (
                                                            <CommandItem
                                                                key={user.id}
                                                                onSelect={() => {
                                                                    setEditingTask(prev => {
                                                                        if (!prev) return null;
                                                                        const newAssignedToIds = isSelected
                                                                            ? prev.assignedToIds?.filter(id => id !== user.id)
                                                                            : [...(prev.assignedToIds || []), user.id];
                                                                        return { ...prev, assignedToIds: newAssignedToIds };
                                                                    });
                                                                }}
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")} />
                                                                {user.name}
                                                            </CommandItem>
                                                        )
                                                    })}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="task-due-date">Due Date</Label>
                                    <Input
                                        id="task-due-date"
                                        type="date"
                                        value={editingTask.dueDate ? format(new Date(editingTask.dueDate), 'yyyy-MM-dd') : ''}
                                        onChange={(e) => setEditingTask(prev => prev ? { ...prev, dueDate: e.target.value } : null)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="task-due-time">Due Time</Label>
                                    <Input
                                        id="task-due-time"
                                        type="time"
                                        value={dueTime}
                                        onChange={(e) => setDueTime(e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsTaskDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleSaveTask}>Create Task</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <InventoryPosPickerModal
                isOpen={isInventoryPosOpen}
                onClose={() => setIsInventoryPosOpen(false)}
                onConfirm={handleConfirmPosPicks}
                hidePrice={!canViewFinancials}
                title={
                    editingJobOrder?.type === 'Rental'
                        ? "Select Rental Equipment from Inventory (POS)"
                        : "Select Order Items from Inventory (POS)"
                }
                description={
                    editingJobOrder?.type === 'Rental'
                        ? "Browse warehouse equipment and tools to add for rental."
                        : "Browse warehouse items, choose quantities and unit prices for this order."
                }
                initialItems={
                    editingJobOrder?.items?.map(it => ({
                        inventoryItemId: it.inventoryItemId || null,
                        name: it.description,
                        quantity: it.quantity,
                        price: it.price || 0,
                    })) || []
                }
            />

            <SheetPasteModal
                isOpen={isSheetModalOpen}
                onClose={() => setIsSheetModalOpen(false)}
                onSave={handleSaveSheetItems}
                existingItems={(editingJobOrder?.items || []).map((it, idx) => ({
                    sn: it.serialNumber || String(idx + 1),
                    description: it.description,
                    unitPrice: it.price || 0,
                    quantity: it.quantity || 1,
                }))}
                currency={activeJobCurrency}
                customerName={currentCustomerName}
                dataCenterCatalog={dataCenterCatalog}
                title="Job Order Sheet Items (Spreadsheet Option)"
                description="Paste multiple items from Excel or Google Sheets (SN, Item Description, Quantity, Unit Price), or enter them row by row."
            />

            <MergeJobOrdersDialog
                open={isMergeDialogOpen}
                onOpenChange={setIsMergeDialogOpen}
                selectedJobOrders={jobOrders.filter(j => selectedJobOrderIds.has(j.id))}
                onSuccess={(mergedJob) => {
                    setSelectedJobOrder(mergedJob);
                    setSelectedJobOrderIds(new Set());
                }}
            />

            <RequisitionReviewActionModal
                isOpen={Boolean(jobReviewModal)}
                onClose={() => setJobReviewModal(null)}
                request={jobReviewModal?.jobOrder || null}
                mode={jobReviewModal?.mode || "move_to_review"}
                users={users}
                loggedInUser={loggedInUser}
                onConfirm={handleConfirmJobReviewModal}
            />

            {/* Expired Job Order Gatekeeper Confirmation Modal */}
            <Dialog
                open={Boolean(expiredJobForConfirmation)}
                onOpenChange={(open) => {
                    // Prevent closing without an explicit decision
                    if (!open && expiredJobForConfirmation) {
                        // User must confirm Restore or Allow Delete
                    }
                }}
            >
                <DialogContent
                    className="w-[95vw] sm:max-w-md p-0 overflow-hidden shadow-2xl border-2 border-rose-400"
                    onPointerDownOutside={(e) => e.preventDefault()}
                    onEscapeKeyDown={(e) => e.preventDefault()}
                >
                    <DialogHeader className="p-5 pb-3 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-left">
                        <div className="flex items-center gap-2.5">
                            <div className="h-9 w-9 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                <Clock className="h-5 w-5" />
                            </div>
                            <div>
                                <DialogTitle className="text-base font-bold text-rose-900 dark:text-rose-100">
                                    Job Order Expiration Confirmation
                                </DialogTitle>
                                <DialogDescription className="text-xs text-rose-800/80 dark:text-rose-300">
                                    5-day workshop deadline has passed for this job order.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>

                    {expiredJobForConfirmation && (
                        <div className="p-5 space-y-4 text-xs">
                            <div className="p-3 bg-muted/40 rounded-lg border space-y-1.5 font-mono">
                                <div className="flex justify-between items-center text-foreground">
                                    <span className="text-muted-foreground font-sans">Job Order Number:</span>
                                    <span className="font-bold">#{expiredJobForConfirmation.jobOrderNumber}</span>
                                </div>
                                <div className="flex justify-between items-center text-foreground">
                                    <span className="text-muted-foreground font-sans">Customer:</span>
                                    <span className="font-semibold truncate max-w-[200px]">{expiredJobForConfirmation.customerName || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between items-center text-foreground">
                                    <span className="text-muted-foreground font-sans">Created Date:</span>
                                    <span>{expiredJobForConfirmation.date ? format(new Date(expiredJobForConfirmation.date), 'dd MMM yyyy') : 'N/A'}</span>
                                </div>
                                <div className="flex justify-between items-center text-foreground">
                                    <span className="text-muted-foreground font-sans">Items:</span>
                                    <span>{expiredJobForConfirmation.items?.length || 0} item(s)</span>
                                </div>
                            </div>

                            <p className="text-muted-foreground leading-relaxed">
                                This job order was created over 5 days ago and has not been moved to the Workshop. To protect your work, it has <strong>not</strong> been automatically deleted. You must choose how to proceed before taking any action on this order:
                            </p>

                            <div className="space-y-2 pt-1">
                                <Button
                                    type="button"
                                    disabled={isConfirmingExpiry}
                                    onClick={() => handleRestoreExpiredJob(expiredJobForConfirmation)}
                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10 text-xs shadow-xs gap-2"
                                >
                                    {isConfirmingExpiry ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                                    <span>Restore &amp; Reset 5-Day Timer (Keep Active)</span>
                                </Button>

                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={isConfirmingExpiry}
                                    onClick={() => handleAllowDeleteExpiredJob(expiredJobForConfirmation)}
                                    className="w-full border-rose-300 text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-900 h-9 text-xs gap-2"
                                >
                                    {isConfirmingExpiry ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                    <span>Allow Delete (Move to Deleted Log)</span>
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Master PDF Dossier Compilation Progress Dialog */}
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
                      : "Compiling executive summary table, printable order documents, and attached files with 90%+ JPEG compression."}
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
                      <span className="text-[11px] text-muted-foreground truncate">Please keep this window open</span>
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
                      Job Orders & Commercial Operations Master Schedule
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Executive summary table followed by official printable job orders and attached documentation.
                    </p>
                  </div>
                </div>

                {/* Financial KPI Summary Cards */}
                <div className="grid grid-cols-4 gap-2.5 mb-5">
                  <div className="border border-slate-200 rounded p-2.5 bg-slate-50">
                    <p className="text-[9.5px] font-semibold text-slate-500 uppercase">Total Job Orders</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">{activeDossierJobOrders.length}</p>
                  </div>
                  <div className="border border-slate-200 rounded p-2.5 bg-slate-50">
                    <p className="text-[9.5px] font-semibold text-slate-500 uppercase">Total Net Revenue ({currency})</p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {currency}{dossierTotals.net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="border border-emerald-200 rounded p-2.5 bg-emerald-50/50">
                    <p className="text-[9.5px] font-semibold text-emerald-700 uppercase">Total Paid / Received ({currency})</p>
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
                        <th className="px-1.5 py-2 whitespace-nowrap">Job Order #</th>
                        <th className="px-1.5 py-2 whitespace-nowrap">Date</th>
                        <th className="px-1.5 py-2">Customer / Client</th>
                        <th className="px-1.5 py-2 whitespace-nowrap">Type</th>
                        <th className="px-1.5 py-2">PO Ref</th>
                        <th className="px-1.5 py-2 text-right whitespace-nowrap">Net Total</th>
                        <th className="px-1.5 py-2 text-right whitespace-nowrap">Paid</th>
                        <th className="px-1.5 py-2 text-right whitespace-nowrap">Balance</th>
                        <th className="px-1.5 py-2 text-center whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {activeDossierJobOrders.map((jo, idx) => {
                        const f = getJobOrderFinancials(jo);
                        const joCurr = jo.currency || currency || 'NGN';
                        const isForeign = joCurr !== currency;
                        const convNet = convertToBaseCurrency(f.net, joCurr, currency, exchangeRates, jo.exchangeRate);
                        const convPaid = convertToBaseCurrency(f.paid, joCurr, currency, exchangeRates, jo.exchangeRate);
                        const convBalance = convertToBaseCurrency(f.balance, joCurr, currency, exchangeRates, jo.exchangeRate);
                        const poStr = jo.poNumber || (jo.poNumbers?.map(p => p.poNumber).filter(Boolean).join(', ')) || '—';

                        return (
                          <tr key={jo.id} className={idx % 2 === 1 ? "bg-slate-50/50" : "bg-white"}>
                            <td className="px-1.5 py-1.5 text-center font-mono text-slate-400 text-[9px]">{idx + 1}</td>
                            <td className="px-1.5 py-1.5 font-mono font-bold text-slate-900 whitespace-nowrap">{jo.jobOrderNumber}</td>
                            <td className="px-1.5 py-1.5 text-slate-600 whitespace-nowrap">{jo.date ? (() => { try { return format(new Date(jo.date), 'dd/MM/yyyy'); } catch { return jo.date; } })() : '—'}</td>
                            <td className="px-1.5 py-1.5 font-medium text-slate-800 max-w-[95px] truncate">{jo.customerName || '—'}</td>
                            <td className="px-1.5 py-1.5 text-slate-600 whitespace-nowrap">{jo.type}</td>
                            <td className="px-1.5 py-1.5 text-slate-600 max-w-[75px] truncate">{poStr}</td>
                            <td className="px-1.5 py-1.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                              <div>{joCurr}{f.net.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                              {isForeign && (
                                <div className="text-[8px] text-slate-500 font-normal">
                                  ≈ {currency}{convNet.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                            </td>
                            <td className="px-1.5 py-1.5 text-right font-mono text-emerald-700 whitespace-nowrap">
                              <div>{joCurr}{f.paid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                              {isForeign && f.paid > 0 && (
                                <div className="text-[8px] text-emerald-600 font-normal">
                                  ≈ {currency}{convPaid.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                            </td>
                            <td className="px-1.5 py-1.5 text-right font-mono text-amber-700 whitespace-nowrap">
                              <div>{joCurr}{f.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                              {isForeign && (
                                <div className="text-[8px] text-amber-600 font-normal">
                                  ≈ {currency}{convBalance.baseAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                              )}
                            </td>
                            <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                              <span className={`inline-block px-1.5 py-0.5 text-[9px] font-bold rounded whitespace-nowrap ${
                                jo.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' :
                                jo.status === 'In Progress' ? 'bg-blue-100 text-blue-800' :
                                jo.status === 'Billed' ? 'bg-purple-100 text-purple-800' :
                                'bg-slate-100 text-slate-700'
                              }`}>
                                {jo.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 text-slate-900 border-t-2 border-slate-300 font-bold text-[10px]">
                        <td colSpan={6} className="px-1.5 py-2 text-right uppercase tracking-wider text-[9.5px]">Grand Totals ({currency} Base):</td>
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

              {/* 2. Active Voucher for Job Order document currently being processed */}
              <div style={{ width: '210mm', backgroundColor: '#ffffff' }}>
                {dossierActiveDocument && (
                  <PrintableDocument
                    ref={dossierPrintRef}
                    data={dossierActiveDocument.jobOrder}
                    type={dossierActiveDocument.type}
                    items={dossierActiveDocument.items}
                    customInvoiceNumber={dossierActiveDocument.customInvoiceNumber}
                    selectedBankAccounts={dossierActiveDocument.selectedBankAccounts}
                    selectedTaxes={dossierActiveDocument.selectedTaxes}
                    hidePrices={!canViewFinancials || Boolean(dossierActiveDocument.hidePrices)}
                    recipientType={dossierActiveDocument.recipientType}
                    recipientName={dossierActiveDocument.recipientName}
                    recipientAddress={dossierActiveDocument.recipientAddress}
                    waybillRemark={dossierActiveDocument.waybillRemark}
                    generatedDate={dossierActiveDocument.generatedDate}
                    displayCurrency={dossierActiveDocument.displayCurrency}
                    conversionRate={dossierActiveDocument.conversionRate}
                    originalCurrency={dossierActiveDocument.jobOrder.currency || currency}
                    splitPercentage={dossierActiveDocument.splitPercentage}
                    activePoNumber={dossierActiveDocument.activePoNumber}
                    selectedPoSuffix={dossierActiveDocument.selectedPoSuffix}
                    activeWaybillNumber={dossierActiveDocument.activeWaybillNumber}
                    activeWaybillDate={dossierActiveDocument.activeWaybillDate}
                    authorizedSignatory={dossierActiveDocument.authorizedSignatory}
                    authorizedSignatoryTitle={dossierActiveDocument.authorizedSignatoryTitle}
                    signerName={dossierActiveDocument.signerName}
                    signerSignatureUrl={dossierActiveDocument.signerSignatureUrl}
                    customerSignatory={dossierActiveDocument.customerSignatory}
                    initiatorName={dossierActiveDocument.initiatorName}
                    initiatorEmail={dossierActiveDocument.initiatorEmail}
                    initiatorPortfolio={dossierActiveDocument.initiatorPortfolio}
                    contactPerson={dossierActiveDocument.contactPerson}
                  />
                )}
              </div>
            </div>
        </div>
    );
}

function formatNumber(num: number) {
    return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(num);
}
